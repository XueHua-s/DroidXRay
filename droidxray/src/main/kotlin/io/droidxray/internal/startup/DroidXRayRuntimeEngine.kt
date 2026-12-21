package io.droidxray.internal.startup

import android.os.Process
import io.droidxray.DroidXRayConfig
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolRegistry
import io.droidxray.internal.probes.files.SandboxRootsProvider
import io.droidxray.internal.probes.kv.KvProbeModule
import io.droidxray.internal.probes.logcat.CrashSnapshotStore
import io.droidxray.internal.probes.logcat.LogEntry
import io.droidxray.internal.probes.logcat.LogRingBuffer
import io.droidxray.internal.probes.logcat.LogcatLineSource
import io.droidxray.internal.probes.logcat.LogcatReader
import io.droidxray.internal.probes.network.NetworkProbeModule
import io.droidxray.internal.probes.overview.AppOverviewSnapshot
import io.droidxray.internal.probes.overview.OverviewRuntimeState
import io.droidxray.internal.probes.sqlite.SqliteProbeModule
import io.droidxray.internal.probes.ui.UiProbeModule
import io.droidxray.internal.probes.ui.UiScreenshotPayload
import io.droidxray.internal.server.ConsoleAssetSource
import io.droidxray.internal.server.ConsoleHttpHandlers
import io.droidxray.internal.server.McpServerConfig
import io.droidxray.internal.server.McpServerHost
import io.droidxray.internal.util.DroidXRayDispatchers
import io.droidxray.internal.util.SafeCatcher
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService

/**
 * Platform-independent runtime lifecycle engine coordinating [McpServerHost], [McpToolRegistry],
 * [LogRingBuffer], [CrashSnapshotStore], [LogcatReader], and [BuiltInProbeAssembler].
 *
 * Concurrency & lock-ordering invariants:
 * 1. [stateLock] guards ONLY in-memory desired state (`currentConfig`, `activeEnvironment`,
 *    `shouldBeRunning`, `stateGeneration`) and is NEVER held across socket, file, or subprocess I/O
 *    so caller threads (`Application.onCreate`, `stop()`) never block.
 * 2. [ioLock] is acquired exclusively on [ioExecutor] to serialize server/logcat/crash lifecycle work.
 * 3. Strict lock order: `ioLock -> stateLock` (never acquire `ioLock` while holding `stateLock`).
 * 4. Monotonic [stateGeneration] ensures a queued async `teardownOnIo(stopGen)` is ignored if a
 *    newer `start()` has already incremented `stateGeneration` before teardown executes.
 */
internal class DroidXRayRuntimeEngine(
    private val serverHost: McpServerHost = McpServerHost(DroidXRayDispatchers.shared),
    private val toolRegistry: McpToolRegistry = McpToolRegistry(),
    private val ioExecutor: ExecutorService = DroidXRayDispatchers.io,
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
        val sandboxRootsProvider: SandboxRootsProvider
            get() = SandboxRootsProvider.fromDirectories(filesDir = null, cacheDir = cacheDir)
        val databaseFileResolver: (String) -> File?
            get() = { null }
        val captureUiScreenshot: (maxWidth: Int, quality: Int) -> UiScreenshotPayload?
            get() = { _, _ -> null }

        fun createSqliteProbeModule(registeredDatabasesProvider: () -> Map<String, Any>): SqliteProbeModule =
            SqliteProbeModule(context = null, registeredDatabasesProvider = registeredDatabasesProvider)

        fun createKvProbeModule(registeredDataStoresProvider: () -> Map<String, Any>): KvProbeModule =
            KvProbeModule(context = null, registeredDataStoresProvider = registeredDataStoresProvider)

        fun createUiProbeModule(): UiProbeModule = UiProbeModule(foregroundActivityProvider = { null })

        fun collectOverview(state: OverviewRuntimeState): AppOverviewSnapshot
    }

    private val stateLock = Any()
    private val ioLock = Any()
    private val startupCoordinator = DeferredStartupCoordinator()
    private val dataStores = ConcurrentHashMap<String, Any>()
    private val sqliteDatabases = ConcurrentHashMap<String, Any>()

    @Volatile
    private var currentConfig: DroidXRayConfig = DroidXRayConfig.Builder().build()

    // Eagerly initialized so DroidXRayOkHttp.interceptor() works in Application.onCreate()
    // before the deferred end-of-frame ServerSocket startup executes.
    private val networkProbeModule: NetworkProbeModule =
        NetworkProbeModule(
            configProvider = { currentConfig },
            eventPublisher = { topic, payload -> serverHost.publishConsoleEvent(topic, payload) },
        )

    private val probeAssembler: BuiltInProbeAssembler =
        BuiltInProbeAssembler(
            toolRegistry = toolRegistry,
            logRingBuffer = logRingBuffer,
            networkProbeModule = networkProbeModule,
            dataStores = dataStores,
            sqliteDatabases = sqliteDatabases,
            configProvider = { currentConfig },
            activePortProvider = { activePort },
            foregroundActivityNameProvider = foregroundActivityNameProvider,
            pidProvider = pidProvider,
        )

    @Volatile
    private var activeEnvironment: RuntimeEnvironment? = null

    @Volatile
    private var crashSnapshotStore: CrashSnapshotStore? = null

    @Volatile
    private var logcatReader: LogcatReader? = null

    @Volatile
    private var shouldBeRunning: Boolean = false

    private var stateGeneration: Long = 0L

    val isRunning: Boolean
        get() = shouldBeRunning && serverHost.isAlive()

    val activePort: Int
        get() = if (shouldBeRunning) serverHost.boundPort else McpServerHost.UNBOUND_PORT

    internal val registry: McpToolRegistry
        get() = toolRegistry

    fun configure(config: DroidXRayConfig) {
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
        val tool = McpTool.fromCustomSuspendHandler(name, description, inputJsonSchema, handler)
        toolRegistry.registerCustom(tool)
    }

    fun resolveOkHttpInterceptor(): Any? = networkProbeModule.resolveOkHttpInterceptor()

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

            networkProbeModule.attachDiskJournal(env.cacheDir, pidProvider(), ioExecutor)
            val crashStore = ensureCrashStoreLocked(env.cacheDir)
            ensureLogcatReaderLocked()
            probeAssembler.ensureRegistered(env, crashStore)
            val consoleHandlers = probeAssembler.createConsoleHandlers(env)

            val boundPort = reconcileServerHostLocked(env, desired, consoleHandlers)
            if (boundPort != McpServerHost.UNBOUND_PORT) {
                emitBanner(desired, boundPort)
            }
        }
    }

    private fun reconcileServerHostLocked(
        env: RuntimeEnvironment,
        desired: McpServerConfig,
        handlers: ConsoleHttpHandlers,
    ): Int {
        val existingConfig = serverHost.currentConfig
        val configChanged =
            existingConfig != null &&
                (
                    existingConfig.port != desired.port ||
                        existingConfig.allowLanAccess != desired.allowLanAccess ||
                        existingConfig.maxMcpResponseBytes != desired.maxMcpResponseBytes
                )

        return when {
            !serverHost.isAlive() && existingConfig == null ->
                serverHost.start(
                    config = desired,
                    assetSource = env.assetSource,
                    registry = toolRegistry,
                    filesHandler = handlers.files,
                    dbDownloadHandler = handlers.dbDownload,
                    uiScreenshotHandler = handlers.uiScreenshot,
                )
            configChanged || !serverHost.isAlive() ->
                // Pass config = null on self-heal so McpServerHost preserves the active LAN token.
                serverHost.restart(
                    config = if (configChanged) desired else null,
                    assetSource = env.assetSource,
                    registry = toolRegistry,
                    filesHandler = handlers.files,
                    dbDownloadHandler = handlers.dbDownload,
                    uiScreenshotHandler = handlers.uiScreenshot,
                )
            else -> McpServerHost.UNBOUND_PORT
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
            probeAssembler.reset()
            logRingBuffer.clear()
            networkProbeModule.clear(clearDisk = false)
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
                recentLogsProvider = { logRingBuffer.recentTail(CrashSnapshotStore.MAX_RECENT_LOGS) },
                onBeforeCrashDelegate = { networkProbeModule.flushPendingDiskJournalSync() },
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
            LogcatReader(
                targetPid = pidProvider(),
                ringBuffer = logRingBuffer,
                sourceFactory = logcatSourceFactory ?: LogcatReader.DEFAULT_SOURCE_FACTORY,
                onErrorEntry = errorForwarder,
            )
        reader.start()
        logcatReader = reader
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
