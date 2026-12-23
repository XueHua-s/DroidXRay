package io.droidxray.internal.probes.overview

import io.droidxray.internal.probes.logcat.CrashSnapshot
import io.droidxray.internal.probes.sqlite.SqliteFileDiscovery
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class OverviewDiscoveryTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    @Test
    fun `filters sqlite auxiliary files and merges registered database names`() {
        val names =
            OverviewDiscovery.filterSqliteDatabaseNames(
                discoveredNames = arrayOf("app.db", "app.db-wal", "app.db-shm", "app.db-journal", "cache.db"),
                registeredNames = listOf("cipher_db", "app.db"),
            )

        assertEquals(listOf("app.db", "cache.db", "cipher_db"), names)
    }

    @Test
    fun `merges discovered files and app_flutter SQLite databases into overview list`() {
        val appData = tempFolder.newFolder("overview_sqlite_app")
        val dbDir = File(appData, "databases").apply { mkdirs() }
        val filesDir = File(appData, "files").apply { mkdirs() }
        val flutterDir = File(appData, "app_flutter").apply { mkdirs() }
        val sqliteHeader = "SQLite format 3\u0000DATA".toByteArray(Charsets.US_ASCII)

        File(dbDir, "app.db").writeBytes(sqliteHeader)
        File(dbDir, "app.db-wal").writeBytes(sqliteHeader)
        File(filesDir, "go_core.db").writeBytes(sqliteHeader)
        File(filesDir, "SQLite/expo.db").apply {
            parentFile?.mkdirs()
            writeBytes(sqliteHeader)
        }
        File(filesDir, "plain.txt").writeText("ignored non-sqlite content")
        File(flutterDir, "drift.db").writeBytes(sqliteHeader)

        val discoveredNames =
            SqliteFileDiscovery
                .discover(
                    databasesDir = dbDir,
                    filesDir = filesDir,
                    appFlutterDir = SqliteFileDiscovery.resolveExistingAppFlutterDir(appData),
                    databaseNames = null,
                    maxDepth = SqliteFileDiscovery.DEFAULT_MAX_DEPTH,
                    maxEntriesPerRoot = SqliteFileDiscovery.DEFAULT_MAX_ENTRIES_PER_ROOT,
                ).keys
                .toTypedArray()
        val merged =
            OverviewDiscovery.filterSqliteDatabaseNames(
                discoveredNames = discoveredNames,
                registeredNames = listOf("cipher_db", "app.db"),
            )

        assertEquals(
            listOf(
                "app.db",
                "app_flutter/drift.db",
                "cipher_db",
                "files/SQLite/expo.db",
                "files/go_core.db",
            ),
            merged,
        )
    }

    @Test
    fun `discovers xml shared preferences names and ignores non-xml files`() {
        val spDir = tempFolder.newFolder("shared_prefs")
        File(spDir, "auth_prefs.xml").writeText("<map />")
        File(spDir, "feature_flags.xml").writeText("<map />")
        File(spDir, "temp.bak").writeText("ignored")
        File(spDir, ".xml").writeText("ignored")

        val discovered = OverviewDiscovery.discoverSharedPreferencesNames(spDir)
        assertEquals(listOf("auth_prefs", "feature_flags"), discovered)
    }

    @Test
    fun `builds 6-domain probe matrix reflecting class presence and registered tools`() {
        val present = setOf(OverviewDiscovery.CLASS_OKHTTP, OverviewDiscovery.CLASS_COMPOSE_UI)
        val matrix =
            OverviewDiscovery.buildProbeMatrix(
                registeredToolNames = setOf("app_get_overview", "logs_query_recent"),
                isClassPresent = { it in present },
                isOkHttpAttached = false,
                registeredDataStoreCount = 0,
                registeredSqliteCount = 1,
            )

        assertEquals(
            setOf("overview_logcat", "network", "sqlite", "kv", "files", "ui_tree"),
            matrix.keys,
        )
        assertEquals(ProbeStatus.ACTIVE, matrix["overview_logcat"]?.status)
        assertEquals(ProbeStatus.UNAVAILABLE, matrix["network"]?.status)
        assertEquals("UNAVAILABLE", matrix["kv"]?.details?.get("dataStore"))
        assertEquals("UNAVAILABLE", matrix["kv"]?.details?.get("mmkv"))
        assertEquals("AVAILABLE", matrix["ui_tree"]?.details?.get("composeSemantics"))
    }

    @Test
    fun `serializes overview snapshot into expected JSON contract shape`() {
        val snapshot =
            AppOverviewSnapshot(
                app = AppIdentity("io.droidxray.sample", "1.0.0", 10L, debuggable = true),
                process = ProcessInfo(24918, "io.droidxray.sample", true, 35, "15", "Pixel 9"),
                foregroundActivity = "io.droidxray.sample.MainActivity",
                memory =
                    MemoryWaterline(
                        usedBytes = 50L * 1024 * 1024,
                        allocatedBytes = 64L * 1024 * 1024,
                        maxBytes = 256L * 1024 * 1024,
                    ),
                activePort = 18080,
                allowLanAccess = false,
                lastCrash =
                    CrashSnapshot(
                        timestampMs = 1_766_260_000_000L,
                        threadName = "main",
                        exceptionClass = "java.lang.NullPointerException",
                        message = "boom",
                        stackTrace = "trace",
                        processName = "io.droidxray.sample",
                        pid = 24918,
                    ),
                discovered =
                    DiscoveredStores(
                        sqliteDatabases = listOf("app.db"),
                        sharedPreferences = listOf("auth_prefs"),
                        dataStores = listOf("user_prefs"),
                        mmkvStores = emptyList(),
                    ),
                probes =
                    OverviewDiscovery.buildProbeMatrix(
                        registeredToolNames = setOf("app_get_overview", "logs_query_recent"),
                        isClassPresent = { false },
                        isOkHttpAttached = false,
                        registeredDataStoreCount = 1,
                        registeredSqliteCount = 0,
                    ),
            )

        val json = snapshot.toJson()
        assertEquals("io.droidxray.sample", json.getJSONObject("app").getString("packageName"))
        assertEquals(24918, json.getJSONObject("process").getInt("pid"))
        assertEquals("io.droidxray.sample.MainActivity", json.getString("foregroundActivity"))
        assertEquals(18080, json.getJSONObject("server").getInt("activePort"))
        assertTrue(json.getJSONObject("crash").getBoolean("hasLastCrash"))
        assertEquals(
            "java.lang.NullPointerException",
            json.getJSONObject("crash").getJSONObject("lastCrashSummary").getString("exceptionClass"),
        )
        assertEquals(1, json.getJSONObject("discovered").getJSONArray("sqliteDatabases").length())
        assertEquals(
            "ACTIVE",
            json.getJSONObject("probes").getJSONObject("overview_logcat").getString("status"),
        )
    }
}
