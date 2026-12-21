package io.droidxray.internal.startup

import io.droidxray.DroidXRayConfig
import io.droidxray.internal.console.ConsoleDbDownloadHandler
import io.droidxray.internal.console.ConsoleFilesHttpHandler
import io.droidxray.internal.console.ConsoleUiScreenshotHandler
import io.droidxray.internal.mcp.McpToolRegistry
import io.droidxray.internal.probes.files.FilesProbeModule
import io.droidxray.internal.probes.logcat.CrashSnapshotStore
import io.droidxray.internal.probes.logcat.LogRingBuffer
import io.droidxray.internal.probes.logcat.LogsQueryRecentTool
import io.droidxray.internal.probes.network.NetworkProbeModule
import io.droidxray.internal.probes.overview.AppOverviewTool
import io.droidxray.internal.probes.overview.OverviewRuntimeState
import io.droidxray.internal.server.ConsoleHttpHandlers

/**
 * Assembles the 14 built-in MCP probe tools (Domains 1–6) and Web Console HTTP handlers for a
 * bound [DroidXRayRuntimeEngine.RuntimeEnvironment].
 *
 * Threading invariant: all methods are invoked exclusively while holding
 * `DroidXRayRuntimeEngine.ioLock`, so [boundEnvironment] and [boundCrashStore] require no
 * additional synchronization.
 */
internal class BuiltInProbeAssembler(
    private val toolRegistry: McpToolRegistry,
    private val logRingBuffer: LogRingBuffer,
    private val networkProbeModule: NetworkProbeModule,
    private val dataStores: Map<String, Any>,
    private val sqliteDatabases: Map<String, Any>,
    private val configProvider: () -> DroidXRayConfig,
    private val activePortProvider: () -> Int,
    private val foregroundActivityNameProvider: () -> String?,
    private val pidProvider: () -> Int,
) {
    private var boundEnvironment: DroidXRayRuntimeEngine.RuntimeEnvironment? = null
    private var boundCrashStore: CrashSnapshotStore? = null

    /**
     * Registers all 14 built-in MCP tools into [toolRegistry] once per `(environment, crashStore)`
     * identity pair so live config rebinds and foreground self-healing do not re-register tools.
     */
    internal fun ensureRegistered(
        environment: DroidXRayRuntimeEngine.RuntimeEnvironment,
        crashStore: CrashSnapshotStore,
    ) {
        if (boundEnvironment === environment && boundCrashStore === crashStore) {
            return
        }
        val sqliteProbeModule = environment.createSqliteProbeModule { sqliteDatabases.toMap() }
        val kvProbeModule = environment.createKvProbeModule { dataStores.toMap() }
        val filesProbeModule = FilesProbeModule(environment.sandboxRootsProvider)
        val uiProbeModule = environment.createUiProbeModule()

        val overviewTool =
            AppOverviewTool {
                val cfg = configProvider()
                val state =
                    OverviewRuntimeState(
                        foregroundActivityName = foregroundActivityNameProvider(),
                        activePort = activePortProvider(),
                        allowLanAccess = cfg.allowLanAccess,
                        lastCrash = crashStore.readLastCrash(),
                        registeredToolNames = toolRegistry.listTools().mapTo(linkedSetOf()) { it.name },
                        registeredDataStoreNames = dataStores.keys.toList(),
                        registeredSqliteNames = sqliteDatabases.keys.toList(),
                        isOkHttpAttached = networkProbeModule.isAttached(),
                        discoveredMmkvStoreNames = kvProbeModule.discoverMmkvStoreNames(),
                    )
                environment.collectOverview(state)
            }.toMcpTool()

        val logsTool =
            LogsQueryRecentTool(
                ringBuffer = logRingBuffer,
                crashSnapshotStore = crashStore,
                pidProvider = pidProvider,
            ).toMcpTool()

        val builtInTools =
            buildList(BUILT_IN_TOOL_COUNT) {
                add(overviewTool)
                add(logsTool)
                addAll(networkProbeModule.tools())
                addAll(sqliteProbeModule.tools())
                addAll(kvProbeModule.tools())
                addAll(filesProbeModule.tools())
                addAll(uiProbeModule.tools())
            }
        toolRegistry.registerBuiltIns(builtInTools)
        boundEnvironment = environment
        boundCrashStore = crashStore
    }

    internal fun createConsoleHandlers(environment: DroidXRayRuntimeEngine.RuntimeEnvironment): ConsoleHttpHandlers =
        ConsoleHttpHandlers(
            files = ConsoleFilesHttpHandler(environment.sandboxRootsProvider),
            dbDownload = ConsoleDbDownloadHandler(environment.databaseFileResolver),
            uiScreenshot = ConsoleUiScreenshotHandler(environment.captureUiScreenshot),
        )

    internal fun reset() {
        boundEnvironment = null
        boundCrashStore = null
    }

    private companion object {
        private const val BUILT_IN_TOOL_COUNT: Int = 14
    }
}
