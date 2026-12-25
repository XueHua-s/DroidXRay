package io.droidxray.internal.probes.overview

import io.droidxray.internal.probes.logcat.CrashSnapshot
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import kotlin.math.roundToInt

internal enum class ProbeStatus(
    val wireValue: String,
) {
    ACTIVE("ACTIVE"),
    AVAILABLE("AVAILABLE"),
    UNAVAILABLE("UNAVAILABLE"),
}

internal class ProbeActivationEntry(
    val status: ProbeStatus,
    val reason: String,
    val details: Map<String, String> = emptyMap(),
) {
    fun toJson(): JSONObject {
        val json =
            JSONObject()
                .put("status", status.wireValue)
                .put("reason", reason)
        if (details.isNotEmpty()) {
            val detailsObj = JSONObject()
            for ((key, value) in details) {
                detailsObj.put(key, value)
            }
            json.put("details", detailsObj)
        }
        return json
    }
}

internal class AppIdentity(
    val packageName: String,
    val versionName: String?,
    val versionCode: Long,
    val debuggable: Boolean,
)

internal class ProcessInfo(
    val pid: Int,
    val processName: String?,
    val isMainProcess: Boolean,
    val androidSdkInt: Int,
    val androidRelease: String,
    val deviceModel: String,
)

internal class MemoryWaterline(
    val usedBytes: Long,
    val allocatedBytes: Long,
    val maxBytes: Long,
) {
    val usedPercent: Double
        get() =
            if (maxBytes <= 0L) {
                0.0
            } else {
                ((usedBytes.toDouble() / maxBytes.toDouble()) * 1000.0).roundToInt() / 10.0
            }

    fun toJson(): JSONObject =
        JSONObject()
            .put("usedBytes", usedBytes)
            .put("allocatedBytes", allocatedBytes)
            .put("maxBytes", maxBytes)
            .put("usedPercent", usedPercent)

    companion object {
        fun captureJvm(): MemoryWaterline {
            val runtime = Runtime.getRuntime()
            val allocated = runtime.totalMemory()
            val used = (allocated - runtime.freeMemory()).coerceAtLeast(0L)
            val max = runtime.maxMemory()
            return MemoryWaterline(usedBytes = used, allocatedBytes = allocated, maxBytes = max)
        }
    }
}

internal class DiscoveredStores(
    val sqliteDatabases: List<String>,
    val sharedPreferences: List<String>,
    val dataStores: List<String>,
    val mmkvStores: List<String>,
) {
    fun toJson(): JSONObject =
        JSONObject()
            .put("sqliteDatabases", JSONArray(sqliteDatabases))
            .put(
                "kvNamespaces",
                JSONObject()
                    .put("sharedPreferences", JSONArray(sharedPreferences))
                    .put("dataStore", JSONArray(dataStores))
                    .put("mmkv", JSONArray(mmkvStores)),
            )
}

internal class AppOverviewSnapshot(
    val app: AppIdentity,
    val process: ProcessInfo,
    val foregroundActivity: String?,
    val memory: MemoryWaterline,
    val activePort: Int,
    val allowLanAccess: Boolean,
    val lastCrash: CrashSnapshot?,
    val discovered: DiscoveredStores,
    val probes: Map<String, ProbeActivationEntry>,
) {
    fun toJson(): JSONObject {
        val appJson =
            JSONObject()
                .put("packageName", app.packageName)
                .put("versionName", app.versionName ?: JSONObject.NULL)
                .put("versionCode", app.versionCode)
                .put("debuggable", app.debuggable)

        val processJson =
            JSONObject()
                .put("pid", process.pid)
                .put("processName", process.processName ?: JSONObject.NULL)
                .put("isMainProcess", process.isMainProcess)
                .put("androidSdkInt", process.androidSdkInt)
                .put("androidRelease", process.androidRelease)
                .put("deviceModel", process.deviceModel)

        val crashJson =
            JSONObject()
                .put("hasLastCrash", lastCrash != null)
                .put("lastCrashSummary", lastCrash?.toSummaryJson() ?: JSONObject.NULL)

        val probesJson = JSONObject()
        for ((domain, entry) in probes) {
            probesJson.put(domain, entry.toJson())
        }

        return JSONObject()
            .put("app", appJson)
            .put("process", processJson)
            .put("foregroundActivity", foregroundActivity ?: JSONObject.NULL)
            .put("memory", memory.toJson())
            .put(
                "server",
                JSONObject()
                    .put("activePort", activePort)
                    .put("allowLanAccess", allowLanAccess),
            ).put("crash", crashJson)
            .put("discovered", discovered.toJson())
            .put("probes", probesJson)
    }
}

/**
 * Pure helper functions for discovering local storage namespaces and assembling the 6-domain
 * probe activation matrix without requiring Android framework classes during JVM unit tests.
 */
internal object OverviewDiscovery {
    private val SQLITE_AUX_SUFFIXES: List<String> = listOf("-journal", "-wal", "-shm", "-mj")
    private const val XML_SUFFIX: String = ".xml"

    const val CLASS_OKHTTP: String = "okhttp3.OkHttpClient"
    const val CLASS_DATASTORE: String = "androidx.datastore.preferences.core.Preferences"
    const val CLASS_ANDROIDX_SQLITE: String = "androidx.sqlite.db.SupportSQLiteDatabase"
    const val CLASS_MMKV: String = "com.tencent.mmkv.MMKV"
    const val CLASS_COMPOSE_UI: String = "androidx.compose.ui.platform.AndroidComposeView"
    const val CLASS_FLUTTER_VIEW: String = "io.flutter.embedding.android.FlutterView"

    fun filterSqliteDatabaseNames(
        discoveredNames: Array<String>?,
        registeredNames: Collection<String>,
    ): List<String> {
        val result = linkedSetOf<String>()
        if (discoveredNames != null) {
            for (name in discoveredNames) {
                if (name.isNotBlank() && SQLITE_AUX_SUFFIXES.none { suffix -> name.endsWith(suffix) }) {
                    result.add(name)
                }
            }
        }
        for (name in registeredNames) {
            if (name.isNotBlank()) {
                result.add(name)
            }
        }
        return result.sorted()
    }

    fun discoverSharedPreferencesNames(sharedPrefsDir: File?): List<String> {
        if (sharedPrefsDir == null || !sharedPrefsDir.isDirectory) {
            return emptyList()
        }
        val names = sharedPrefsDir.list() ?: return emptyList()
        return names
            .asSequence()
            .filter { it.endsWith(XML_SUFFIX) && it.length > XML_SUFFIX.length }
            .map { it.removeSuffix(XML_SUFFIX) }
            .sorted()
            .toList()
    }

    fun buildProbeMatrix(
        registeredToolNames: Set<String>,
        isClassPresent: (String) -> Boolean,
        isOkHttpAttached: Boolean,
        registeredDataStoreCount: Int,
        registeredSqliteCount: Int,
    ): Map<String, ProbeActivationEntry> {
        val hasOkHttp = isClassPresent(CLASS_OKHTTP)
        val hasDataStore = isClassPresent(CLASS_DATASTORE)
        val hasAndroidxSqlite = isClassPresent(CLASS_ANDROIDX_SQLITE)
        val hasMmkv = isClassPresent(CLASS_MMKV)
        val hasCompose = isClassPresent(CLASS_COMPOSE_UI)
        val hasFlutter = isClassPresent(CLASS_FLUTTER_VIEW)

        val probes = linkedMapOf<String, ProbeActivationEntry>()
        probes["overview_logcat"] = buildOverviewLogcatStatus(registeredToolNames)
        probes["network"] = buildNetworkStatus(registeredToolNames, hasOkHttp, isOkHttpAttached)
        probes["sqlite"] = buildSqliteStatus(registeredToolNames, hasAndroidxSqlite, registeredSqliteCount)
        probes["kv"] = buildKvStatus(registeredToolNames, hasDataStore, hasMmkv, registeredDataStoreCount)
        probes["files"] = buildFilesStatus(registeredToolNames)
        probes["ui_tree"] = buildUiTreeStatus(registeredToolNames, hasCompose, hasFlutter)
        return probes
    }

    private fun buildOverviewLogcatStatus(tools: Set<String>): ProbeActivationEntry {
        val active = "app_get_overview" in tools && "logs_query_recent" in tools
        return ProbeActivationEntry(
            status = if (active) ProbeStatus.ACTIVE else ProbeStatus.UNAVAILABLE,
            reason = if (active) "Overview and single-PID logcat probes active" else "Not registered",
        )
    }

    private fun buildNetworkStatus(
        tools: Set<String>,
        hasOkHttp: Boolean,
        isOkHttpAttached: Boolean,
    ): ProbeActivationEntry =
        when {
            !hasOkHttp ->
                ProbeActivationEntry(
                    status = ProbeStatus.UNAVAILABLE,
                    reason = "OkHttp not found on classpath",
                )
            "network_list_recent" in tools && isOkHttpAttached ->
                ProbeActivationEntry(
                    status = ProbeStatus.ACTIVE,
                    reason = "DroidXRayOkHttp interceptor attached",
                )
            "network_list_recent" in tools ->
                ProbeActivationEntry(
                    status = ProbeStatus.AVAILABLE,
                    reason = "OkHttp present; attach DroidXRayOkHttp.interceptor() to capture traffic",
                )
            else ->
                ProbeActivationEntry(
                    status = ProbeStatus.UNAVAILABLE,
                    reason = "Network probe not enabled in this runtime build",
                )
        }

    private fun buildSqliteStatus(
        tools: Set<String>,
        hasAndroidxSqlite: Boolean,
        registeredSqliteCount: Int,
    ): ProbeActivationEntry {
        val details =
            mapOf(
                "androidxSqlitePresent" to hasAndroidxSqlite.toString(),
                "registeredCustomCount" to registeredSqliteCount.toString(),
            )
        return if ("db_inspect_schema" in tools) {
            ProbeActivationEntry(
                status = ProbeStatus.ACTIVE,
                reason = "SQLite/Room probe active",
                details = details,
            )
        } else {
            ProbeActivationEntry(
                status = ProbeStatus.UNAVAILABLE,
                reason = "SQLite probe not enabled in this runtime build",
                details = details,
            )
        }
    }

    private fun buildKvStatus(
        tools: Set<String>,
        hasDataStore: Boolean,
        hasMmkv: Boolean,
        registeredDataStoreCount: Int,
    ): ProbeActivationEntry {
        val dsStatus = if (hasDataStore) ProbeStatus.AVAILABLE.wireValue else ProbeStatus.UNAVAILABLE.wireValue
        val mmkvStatus = if (hasMmkv) ProbeStatus.AVAILABLE.wireValue else ProbeStatus.UNAVAILABLE.wireValue
        val details =
            mapOf(
                "sharedPreferences" to ProbeStatus.AVAILABLE.wireValue,
                "dataStore" to dsStatus,
                "registeredDataStoreCount" to registeredDataStoreCount.toString(),
                "mmkv" to mmkvStatus,
            )
        return if ("kv_list_stores_and_keys" in tools) {
            ProbeActivationEntry(
                status = ProbeStatus.ACTIVE,
                reason = "KV probe active",
                details = details,
            )
        } else {
            ProbeActivationEntry(
                status = ProbeStatus.UNAVAILABLE,
                reason = "KV probe not enabled in this runtime build",
                details = details,
            )
        }
    }

    private fun buildFilesStatus(tools: Set<String>): ProbeActivationEntry =
        if ("fs_list_or_read" in tools) {
            ProbeActivationEntry(
                status = ProbeStatus.ACTIVE,
                reason = "Sandbox filesystem probe active",
            )
        } else {
            ProbeActivationEntry(
                status = ProbeStatus.UNAVAILABLE,
                reason = "Filesystem probe not enabled in this runtime build",
            )
        }

    private fun buildUiTreeStatus(
        tools: Set<String>,
        hasCompose: Boolean,
        hasFlutter: Boolean,
    ): ProbeActivationEntry {
        val composeStatus =
            if (hasCompose) ProbeStatus.AVAILABLE.wireValue else ProbeStatus.UNAVAILABLE.wireValue
        val flutterStatus =
            if (hasFlutter) ProbeStatus.AVAILABLE.wireValue else ProbeStatus.UNAVAILABLE.wireValue
        val details =
            mapOf(
                "androidView" to ProbeStatus.AVAILABLE.wireValue,
                "composeSemantics" to composeStatus,
                "flutterSemantics" to flutterStatus,
            )
        return if ("ui_dump_hierarchy" in tools) {
            ProbeActivationEntry(
                status = ProbeStatus.ACTIVE,
                reason = "UI hierarchy probe active",
                details = details,
            )
        } else {
            ProbeActivationEntry(
                status = ProbeStatus.UNAVAILABLE,
                reason = "UI hierarchy probe not enabled in this runtime build",
                details = details,
            )
        }
    }
}
