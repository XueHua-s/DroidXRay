package io.droidmcp.internal.startup

import android.os.Process
import io.droidmcp.DroidMcpConfig
import io.droidmcp.internal.mcp.McpTool
import io.droidmcp.internal.mcp.McpToolRegistry
import io.droidmcp.internal.mcp.McpToolResult
import io.droidmcp.internal.probes.logcat.CrashSnapshotStore
import io.droidmcp.internal.probes.logcat.LogEntry
import io.droidmcp.internal.probes.logcat.LogRingBuffer
import io.droidmcp.internal.probes.logcat.LogcatLineSource
import io.droidmcp.internal.probes.logcat.LogcatReader
import io.droidmcp.internal.probes.logcat.LogsQueryRecentTool
import io.droidmcp.internal.probes.overview.AppOverviewSnapshot
import io.droidmcp.internal.probes.overview.AppOverviewTool
import io.droidmcp.internal.probes.overview.OverviewRuntimeState
import io.droidmcp.internal.server.ConsoleAssetSource
import io.droidmcp.internal.server.McpServerConfig
import io.droidmcp.internal.server.McpServerHost
import io.droidmcp.internal.util.DroidMcpDispatchers
import io.droidmcp.internal.util.SafeCatcher
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService

/**
 * Platform-independent runtime coordinator wiring public DroidMCP facades to [McpServerHost],
 * [McpToolRegistry], [LogRingBuffer], [CrashSnapshotStore], [LogcatReader], and built-in probes.
 */
internal class DroidMcpRuntimeEngine(
    private val serverHost: McpServerHost = McpServerHost(DroidMcpDispatchers.shared),
    private val toolRegistry: McpToolRegistry = McpToolRegistry(),
    private val ioExecutor: ExecutorService = DroidMcpDispatchers.io,
    private val logRingBuffer: LogRingBuffer = LogRingBuffer(),
    private val pidProvider: () -> Int = { Process.myPid() },
    private val processNameProvider: () -> String? = { ProcessDetector.resolveProcessName() },
    private val foregroundActivityNameProvider: () -> String? = { null },
    private val bannerLogger: (BannerInfo) -> Unit = { info ->
        StartupBanner.logStarted(
            host = info.host,
            requestedPort = info.requestedPort,
            boundPort = info.boundPort,
            pid = info.pid,
            allowLanAccess = info.allowLanAccess,
            lanToken = info.lanToken,
        )
    },
    private val logcatSourceFactory: ((Int) -> LogcatLineSource?)? = null,
) {
    internal data class BannerInfo(
        val host: String,
        val requestedPort: Int,
        val boundPort: Int,
        val pid: Int,
        val allowLanAccess: Boolean,
        val lanToken: String?,
    )

    internal interface RuntimeEnvironment {
        val cacheDir: File
        val assetSource: ConsoleAssetSource

        fun collectOverview(state: OverviewRuntimeState): AppOverviewSnapshot
    }

    private val lifecycleLock = Any()
    private val startupCoordinator = DeferredStartupCoordinator()
    private val dataStores = ConcurrentHashMap<String, Any>()
    private val sqliteDatabases = ConcurrentHashMap<String, Any>()

    @Volatile
    private var currentConfig: DroidMcpConfig = DroidMcpConfig.Builder().build()

    @Volatile
    private var activeEnvironment: RuntimeEnvironment? = null

    @Volatile
    private var crashSnapshotStore: CrashSnapshotStore? = null

    @Volatile
    private var logcatReader: LogcatReader? = null

    @Volatile
    private var okHttpInterceptorFactory: (() -> Any)? = null

    @Volatile
    private var shouldBeRunning: Boolean = false

    private var runGeneration: Long = 0L

    val isRunning: Boolean
        get() = serverHost.isAlive()

    val activePort: Int
        get() = serverHost.boundPort

    internal val registry: McpToolRegistry
        get() = toolRegistry

    fun configure(config: DroidMcpConfig) {
        val previous = currentConfig
        currentConfig = config
        val needsRebind =
            previous.port != config.port ||
                previous.allowLanAccess != config.allowLanAccess ||
                previous.maxMcpResponseBytes != config.maxMcpResponseBytes
        if (needsRebind && shouldBeRunning && serverHost.isAlive()) {
            ioExecutor.execute {
                SafeCatcher.runIsolated { restartIfNeeded(forceRestart = true, configOverride = config) }
            }
        }
    }

    fun scheduleAutoStart(
        environment: RuntimeEnvironment,
        postEndOfFrame: (() -> Unit) -> Unit,
    ): Boolean {
        activeEnvironment = environment
        return startupCoordinator.scheduleAutoStart(
            isMainProcess = true,
            postEndOfFrame = postEndOfFrame,
            onLaunchBackground = { dispatchStart(environment) },
        )
    }

    fun start(environment: RuntimeEnvironment) {
        activeEnvironment = environment
        startupCoordinator.recordManualStart()
        dispatchStart(environment)
    }

    fun onForegroundReturn() {
        if (!shouldBeRunning) {
            return
        }
        ioExecutor.execute {
            SafeCatcher.runIsolated { restartIfNeeded(forceRestart = false, configOverride = null) }
        }
    }

    fun stop() {
        startupCoordinator.recordExplicitStop()
        synchronized(lifecycleLock) {
            shouldBeRunning = false
            runGeneration += 1L
            serverHost.stop()
            logcatReader?.stop()
            logcatReader = null
            crashSnapshotStore?.uninstall()
            crashSnapshotStore = null
            logRingBuffer.clear()
        }
    }

    fun registerCustomTool(
        name: String,
        description: String,
        inputJsonSchema: String,
        handler: suspend (argumentsJson: String) -> String,
    ) {
        val tool =
            McpTool.fromSchemaJson(
                name = name,
                description = description,
                inputSchemaJson = inputJsonSchema,
                handler = { arguments ->
                    val outcome =
                        SafeCatcher.runSuspendIsolated {
                            handler(arguments.toString())
                        }
                    outcome.fold(
                        onSuccess = { output -> McpToolResult.success(output) },
                        onFailure = { err ->
                            McpToolResult.error(
                                code = "ERR_CUSTOM_TOOL_FAILED",
                                message = "Custom tool '$name' failed",
                                detail = err.message ?: err.javaClass.simpleName,
                            )
                        },
                    )
                },
            )
        toolRegistry.registerCustom(tool)
    }

    fun resolveOkHttpInterceptor(): Any? = okHttpInterceptorFactory?.invoke()

    fun registerDataStore(
        name: String,
        dataStore: Any,
    ) {
        require(name.isNotBlank()) { "DataStore name must not be blank" }
        dataStores[name] = dataStore
    }

    fun unregisterDataStore(name: String) {
        dataStores.remove(name)
    }

    fun registerSqliteDatabase(
        name: String,
        database: Any,
    ) {
        require(name.isNotBlank()) { "SQLite database name must not be blank" }
        sqliteDatabases[name] = database
    }

    fun unregisterSqliteDatabase(name: String) {
        sqliteDatabases.remove(name)
    }

    private fun dispatchStart(environment: RuntimeEnvironment) {
        val expectedGen =
            synchronized(lifecycleLock) {
                shouldBeRunning = true
                runGeneration += 1L
                runGeneration
            }
        ioExecutor.execute {
            SafeCatcher.runIsolated { startOnIo(environment, expectedGen) }
        }
    }

    private fun startOnIo(
        environment: RuntimeEnvironment,
        expectedGeneration: Long,
    ) {
        synchronized(lifecycleLock) {
            if (!shouldBeRunning || runGeneration != expectedGeneration || serverHost.isAlive()) {
                return
            }
            val crashStore = ensureCrashStoreLocked(environment.cacheDir)
            ensureLogcatReaderLocked()
            ensureBuiltInToolsLocked(environment, crashStore)

            val serverConfig =
                McpServerConfig(
                    port = currentConfig.port,
                    allowLanAccess = currentConfig.allowLanAccess,
                    maxMcpResponseBytes = currentConfig.maxMcpResponseBytes,
                    consoleAssetPath = ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH,
                )
            val boundPort = serverHost.start(serverConfig, environment.assetSource, toolRegistry)
            if (boundPort != McpServerHost.UNBOUND_PORT) {
                emitBanner(serverConfig, boundPort)
            }
        }
    }

    private fun restartIfNeeded(
        forceRestart: Boolean,
        configOverride: DroidMcpConfig?,
    ) {
        synchronized(lifecycleLock) {
            val env = activeEnvironment
            val shouldRestart = shouldBeRunning && env != null && (forceRestart || !serverHost.isAlive())
            if (!shouldRestart) {
                return
            }
            val cfg = configOverride ?: currentConfig
            val serverConfig =
                McpServerConfig(
                    port = cfg.port,
                    allowLanAccess = cfg.allowLanAccess,
                    maxMcpResponseBytes = cfg.maxMcpResponseBytes,
                    consoleAssetPath = ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH,
                )
            val boundPort = serverHost.restart(serverConfig, env!!.assetSource, toolRegistry)
            if (boundPort != McpServerHost.UNBOUND_PORT) {
                emitBanner(serverConfig, boundPort)
            }
        }
    }

    private fun ensureCrashStoreLocked(cacheDir: File): CrashSnapshotStore {
        val existing = crashSnapshotStore
        if (existing != null) {
            return existing
        }
        val store =
            CrashSnapshotStore(
                cacheDir = cacheDir,
                processNameProvider = processNameProvider,
                pidProvider = pidProvider,
            )
        store.install()
        crashSnapshotStore = store
        return store
    }

    private fun ensureLogcatReaderLocked() {
        val existing = logcatReader
        if (existing != null && existing.isRunning()) {
            return
        }
        val errorForwarder: (LogEntry) -> Unit = { entry ->
            serverHost.publishConsoleEvent("log_error", entry.toJson())
        }
        val reader =
            if (logcatSourceFactory != null) {
                LogcatReader(
                    targetPid = pidProvider(),
                    ringBuffer = logRingBuffer,
                    sourceFactory = logcatSourceFactory,
                    onErrorEntry = errorForwarder,
                )
            } else {
                LogcatReader(
                    targetPid = pidProvider(),
                    ringBuffer = logRingBuffer,
                    onErrorEntry = errorForwarder,
                )
            }
        reader.start()
        logcatReader = reader
    }

    private fun ensureBuiltInToolsLocked(
        environment: RuntimeEnvironment,
        crashStore: CrashSnapshotStore,
    ) {
        val overviewTool =
            AppOverviewTool {
                val cfg = currentConfig
                val state =
                    OverviewRuntimeState(
                        foregroundActivityName = foregroundActivityNameProvider(),
                        activePort = serverHost.boundPort,
                        allowLanAccess = cfg.allowLanAccess,
                        lastCrash = crashStore.readLastCrash(),
                        registeredToolNames = toolRegistry.listTools().mapTo(linkedSetOf()) { it.name },
                        registeredDataStoreNames = dataStores.keys.toList(),
                        registeredSqliteNames = sqliteDatabases.keys.toList(),
                        isOkHttpAttached = okHttpInterceptorFactory != null,
                    )
                environment.collectOverview(state)
            }.toMcpTool()

        val logsTool =
            LogsQueryRecentTool(
                ringBuffer = logRingBuffer,
                crashSnapshotStore = crashStore,
                pidProvider = pidProvider,
            ).toMcpTool()

        toolRegistry.registerBuiltIns(listOf(overviewTool, logsTool))
    }

    private fun emitBanner(
        config: McpServerConfig,
        boundPort: Int,
    ) {
        SafeCatcher.runIsolated {
            bannerLogger(
                BannerInfo(
                    host = serverHost.boundHost,
                    requestedPort = config.port,
                    boundPort = boundPort,
                    pid = pidProvider(),
                    allowLanAccess = config.allowLanAccess,
                    lanToken = serverHost.activeAuthToken,
                ),
            )
        }
    }
}
