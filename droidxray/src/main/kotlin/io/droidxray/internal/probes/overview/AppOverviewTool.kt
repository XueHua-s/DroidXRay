package io.droidxray.internal.probes.overview

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.probes.logcat.CrashSnapshot
import io.droidxray.internal.probes.sqlite.SqliteFileDiscovery
import io.droidxray.internal.startup.ProcessDetector
import io.droidxray.internal.util.ClassPresenceGate
import io.droidxray.internal.util.SafeCatcher
import java.io.File

internal class OverviewRuntimeState(
    val foregroundActivityName: String?,
    val activePort: Int,
    val allowLanAccess: Boolean,
    val lastCrash: CrashSnapshot?,
    val registeredToolNames: Set<String>,
    val registeredDataStoreNames: Collection<String>,
    val registeredSqliteNames: Collection<String>,
    val isOkHttpAttached: Boolean,
    val discoveredMmkvStoreNames: Collection<String> = emptyList(),
)

/**
 * Factory for the `app_get_overview` MCP tool (docs/06 §2).
 *
 * Collects host app identity, process metadata, foreground Activity name, JVM heap waterline,
 * crash summary presence, discovered storage namespaces, and the 6-domain probe activation matrix.
 */
internal class AppOverviewTool(
    private val snapshotProvider: () -> AppOverviewSnapshot,
) {
    fun toMcpTool(): McpTool =
        McpTool(
            name = TOOL_NAME,
            description = TOOL_DESCRIPTION,
            inputSchema = McpTool.emptyObjectSchema(),
            annotations = McpToolAnnotations.READ_ONLY,
            handler = { execute() },
        )

    internal fun execute(): McpToolResult {
        val result = SafeCatcher.runIsolated { snapshotProvider().toJson() }
        return result.fold(
            onSuccess = { json -> McpToolResult.success(json) },
            onFailure = { err ->
                McpToolResult.error(
                    code = "ERR_OVERVIEW_UNAVAILABLE",
                    message = "Failed to collect application overview",
                    detail = err.message ?: err.javaClass.simpleName,
                )
            },
        )
    }

    companion object {
        const val TOOL_NAME: String = "app_get_overview"
        const val TOOL_DESCRIPTION: String =
            "Get a live runtime overview of the host Android app: package/version, PID/process, " +
                "foreground Activity, JVM memory waterline, last crash presence, discovered SQLite " +
                "and KV namespaces, and the 6-domain probe activation matrix."

        internal fun collectAndroidSnapshot(
            context: Context,
            state: OverviewRuntimeState,
        ): AppOverviewSnapshot {
            val packageName = context.packageName
            val packageInfo = readPackageInfo(context, packageName)
            val versionCode = resolveVersionCode(packageInfo)
            val debuggable =
                SafeCatcher.runIsolatedOrDefault(false) {
                    (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
                }
            val processName = ProcessDetector.resolveProcessName()
            val sharedPrefsDir =
                SafeCatcher.runIsolatedOrNull {
                    File(context.applicationInfo.dataDir, "shared_prefs")
                }
            val sqliteList =
                OverviewDiscovery.filterSqliteDatabaseNames(
                    discoveredNames = SqliteFileDiscovery.discover(context).keys.toTypedArray(),
                    registeredNames = state.registeredSqliteNames,
                )
            val sharedPrefs = OverviewDiscovery.discoverSharedPreferencesNames(sharedPrefsDir)

            return AppOverviewSnapshot(
                app =
                    AppIdentity(
                        packageName = packageName,
                        versionName = packageInfo?.versionName,
                        versionCode = versionCode,
                        debuggable = debuggable,
                    ),
                process =
                    ProcessInfo(
                        pid = Process.myPid(),
                        processName = processName,
                        isMainProcess = ProcessDetector.isMainProcess(packageName, processName),
                        androidSdkInt = Build.VERSION.SDK_INT,
                        androidRelease = Build.VERSION.RELEASE.orEmpty(),
                        deviceModel = Build.MODEL.orEmpty(),
                    ),
                foregroundActivity = state.foregroundActivityName,
                memory = MemoryWaterline.captureJvm(),
                activePort = state.activePort,
                allowLanAccess = state.allowLanAccess,
                lastCrash = state.lastCrash,
                discovered =
                    DiscoveredStores(
                        sqliteDatabases = sqliteList,
                        sharedPreferences = sharedPrefs,
                        dataStores = state.registeredDataStoreNames.sorted(),
                        mmkvStores = state.discoveredMmkvStoreNames.distinct().sorted(),
                    ),
                probes =
                    OverviewDiscovery.buildProbeMatrix(
                        registeredToolNames = state.registeredToolNames,
                        isClassPresent = { className -> ClassPresenceGate.isPresent(className) },
                        isOkHttpAttached = state.isOkHttpAttached,
                        registeredDataStoreCount = state.registeredDataStoreNames.size,
                        registeredSqliteCount = state.registeredSqliteNames.size,
                    ),
            )
        }

        @Suppress("DEPRECATION")
        private fun readPackageInfo(
            context: Context,
            packageName: String,
        ): PackageInfo? =
            SafeCatcher.runIsolatedOrNull {
                val pm = context.packageManager
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0L))
                } else {
                    pm.getPackageInfo(packageName, 0)
                }
            }

        @Suppress("DEPRECATION")
        private fun resolveVersionCode(packageInfo: PackageInfo?): Long {
            if (packageInfo == null) {
                return 0L
            }
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                packageInfo.longVersionCode
            } else {
                packageInfo.versionCode.toLong()
            }
        }
    }
}
