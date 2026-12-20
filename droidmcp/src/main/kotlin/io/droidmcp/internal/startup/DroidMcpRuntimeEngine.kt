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
 *
 * Threading invariant: [stateLock] protects only in-memory desired state and is never held across
 * I/O; [ioLock] is acquired exclusively on [ioExecutor] to serialize socket/logcat lifecycle work.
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
    internal class BannerInfo(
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

    private val stateLock = Any()
    private val ioLock = Any()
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

    private var stateGeneration: Long = 0L

    val isRunning: Boolean
        get() = shouldBeRunning && serverHost.isAlive()

    val activePort: Int
        get() = if (shouldBeRunning) serverHost.boundPort else McpServerHost.UNBOUND_PORT

    internal val registry: McpToolRegistry
        get() = toolRegistry

    fun configure(config: DroidMcpConfig) {
        val dispatchReconcile =
            synchronized(stateLock) {
                currentConfig = config
                shouldBeRunning
            }
        if (dispatchReconcile) {
            ioExecutor.execute { SafeCatcher.runIsolated { reconcileRunningStateOnIo() } }
        }
    }

    fun scheduleAutoStart(
        environment: RuntimeEnvironment,
        postEndOfFrame: (() -> Unit) -> Unit,
    ): Boolean {
        synchronized(stateLock) {
            activeEnvironment = environment
        }
        return startupCoordinator.scheduleAutoStart(
            isMainProcess = true,
            postEndOfFrame = postEndOfFrame,
            onLaunchBackground = { dispatchStart(environment) },
        )
    }

    fun start(environment: RuntimeEnvironment) {
        startupCoordinator.recordManualStart()
        dispatchStart(environment)
    }

    fun onForegroundReturn() {
        val active = synchronized(stateLock) { shouldBeRunning }
        if (active) {
            ioExecutor.execute { SafeCatcher.runIsolated { reconcileRunningStateOnIo() } }
        }
    }

    /**
     * Marks the runtime stopped immediately without blocking the caller thread on socket or
     * subprocess teardown; actual resource cleanup executes asynchronously on [ioExecutor].
     */
    fun stop() {
        startupCoordinator.recordExplicitStop()
        val stopGeneration =
            synchronized(stateLock) {
                shouldBeRunning = false
                stateGeneration += 1L
                stateGeneration
            }
        ioExecutor.execute {
            SafeCatcher.runIsolated { teardownOnIo(stopGeneration) }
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
        synchronized(stateLock) {
            activeEnvironment = environment
            shouldBeRunning = true
            stateGeneration += 1L
        }
        ioExecutor.execute { SafeCatcher.runIsolated { reconcileRunningStateOnIo() } }
    }

    /**
     * Unified background reconciliation for initial start, live `configure()` rebind, and
     * foreground return self-healing. Always initializes crash snapshot, logcat reader, and
     * built-in tools before starting or restarting [serverHost].
     */
    private fun reconcileRunningStateOnIo() {
        synchronized(ioLock) {
            val env: RuntimeEnvironment
            val desired: McpServerConfig
            synchronized(stateLock) {
                val activeEnv = activeEnvironment
                if (!shouldBeRunning || activeEnv == null) {
                    return
                }
                env = activeEnv
                desired =
                    McpServerConfig(
                        port = currentConfig.port,
                        allowLanAccess = currentConfig.allowLanAccess,
                        maxMcpResponseBytes = currentConfig.maxMcpResponseBytes,
                        consoleAssetPath = ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH,
                    )
            }

            val crashStore = ensureCrashStoreLocked(env.cacheDir)
            ensureLogcatReaderLocked()
            ensureBuiltInToolsLocked(env, crashStore)

            val existingConfig = serverHost.currentConfig
            val configChanged =
                existingConfig != null &&
                    (
                        existingConfig.port != desired.port ||
                            existingConfig.allowLanAccess != desired.allowLanAccess ||
                            existingConfig.maxMcpResponseBytes != desired.maxMcpResponseBytes
                    )

            val boundPort =
                when {
                    !serverHost.isAlive() && existingConfig == null ->
                        serverHost.start(desired, env.assetSource, toolRegistry)
                    configChanged ->
                        serverHost.restart(desired, env.assetSource, toolRegistry)
                    !serverHost.isAlive() ->
                        // Self-heal without overriding existing config so McpServerHost preserves LAN token.
                        serverHost.restart(config = null, assetSource = env.assetSource, registry = toolRegistry)
                    else -> McpServerHost.UNBOUND_PORT
                }

            if (boundPort != McpServerHost.UNBOUND_PORT) {
                emitBanner(desired, boundPort)
            }
        }
    }

    private fun teardownOnIo(stopGeneration: Long) {
        synchronized(ioLock) {
            val supersededByStart =
                synchronized(stateLock) {
                    shouldBeRunning && stateGeneration > stopGeneration
                }
            if (supersededByStart) {
                return
            }
            serverHost.stop()
            logcatReader?.stop()
            logcatReader = null
            crashSnapshotStore?.uninstall()
            crashSnapshotStore = null
            logRingBuffer.clear()
        }
    }

    private fun ensureCrashStoreLocked(cacheDir: File): CrashSnapshotStore {
        val existing = crashSnapshotStore
        if (existing != null) {
            if (!existing.isInstalled()) {
                existing.install()
            }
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
                        activePort = activePort,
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
