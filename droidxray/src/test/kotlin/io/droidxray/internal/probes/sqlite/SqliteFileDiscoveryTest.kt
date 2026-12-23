package io.droidxray.internal.probes.sqlite

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.nio.file.Files

class SqliteFileDiscoveryTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    private fun writeSqliteFile(
        file: File,
        extraText: String = "PAGE_DATA",
    ): File {
        file.parentFile?.mkdirs()
        val header = "SQLite format 3\u0000".toByteArray(Charsets.US_ASCII)
        val body = extraText.toByteArray(Charsets.US_ASCII)
        file.writeBytes(header + body)
        return file
    }

    private fun discover(
        databasesDir: File? = null,
        filesDir: File? = null,
        appFlutterDir: File? = null,
        databaseNames: Array<String>? = null,
        maxDepth: Int = SqliteFileDiscovery.DEFAULT_MAX_DEPTH,
        maxEntriesPerRoot: Int = SqliteFileDiscovery.DEFAULT_MAX_ENTRIES_PER_ROOT,
    ): Map<String, File> =
        SqliteFileDiscovery.discover(
            databasesDir = databasesDir,
            filesDir = filesDir,
            appFlutterDir = appFlutterDir,
            databaseNames = databaseNames,
            maxDepth = maxDepth,
            maxEntriesPerRoot = maxEntriesPerRoot,
        )

    private fun resolve(
        databasesDir: File? = null,
        filesDir: File? = null,
        appFlutterDir: File? = null,
        dbName: String,
        databaseNames: Array<String>? = null,
        maxDepth: Int = SqliteFileDiscovery.DEFAULT_MAX_DEPTH,
    ): File? =
        SqliteFileDiscovery.resolve(
            databasesDir = databasesDir,
            filesDir = filesDir,
            appFlutterDir = appFlutterDir,
            dbName = dbName,
            databaseNames = databaseNames,
            maxDepth = maxDepth,
        )

    @Test
    fun `validates exact 16-byte SQLite header and ignores non-SQLite or short files`() {
        val dir = tempFolder.newFolder("header_check")
        val exact16 = writeSqliteFile(File(dir, "exact.db"), extraText = "")
        val fullDb = writeSqliteFile(File(dir, "full.sqlite3"), extraText = "0123456789abcdef")
        val tooShort = File(dir, "short.db").apply { writeBytes("SQLite format 3".toByteArray(Charsets.US_ASCII)) }
        val wrongNull =
            File(dir, "wrong_null.db").apply { writeBytes("SQLite format 3!".toByteArray(Charsets.US_ASCII)) }
        val jsonFile = File(dir, "config.json").apply { writeText("""{"key":"value","nested":[1,2,3]}""") }
        val emptyFile = File(dir, "empty.db").apply { writeBytes(ByteArray(0)) }

        assertTrue(SqliteFileDiscovery.hasSqliteHeader(exact16))
        assertTrue(SqliteFileDiscovery.hasSqliteHeader(fullDb))
        assertFalse(SqliteFileDiscovery.hasSqliteHeader(tooShort))
        assertFalse(SqliteFileDiscovery.hasSqliteHeader(wrongNull))
        assertFalse(SqliteFileDiscovery.hasSqliteHeader(jsonFile))
        assertFalse(SqliteFileDiscovery.hasSqliteHeader(emptyFile))
        assertFalse(SqliteFileDiscovery.hasSqliteHeader(dir))

        val discovered = discover(filesDir = dir)
        assertEquals(listOf("files/exact.db", "files/full.sqlite3"), discovered.keys.toList())
    }

    @Test
    fun `ignores SQLite sidecar files and sidecar symlinks across all roots`() {
        val appData = tempFolder.newFolder("app_sidecars")
        val dbDir = File(appData, "databases").apply { mkdirs() }
        val filesDir = File(appData, "files").apply { mkdirs() }
        val flutterDir = File(appData, "app_flutter").apply { mkdirs() }

        writeSqliteFile(File(dbDir, "main.db"))
        writeSqliteFile(File(filesDir, "go_core.db"))
        writeSqliteFile(File(flutterDir, "drift.sqlite"))

        val sidecars =
            listOf(
                "main.db-wal",
                "main.db-shm",
                "main.db-journal",
                "main.db-mj",
                "main.db.wal",
                "main.db.shm",
                "main.db.journal",
                "MAIN.DB-WAL",
                "MAIN.DB.JOURNAL",
            )
        for (sidecar in sidecars) {
            // Even if a sidecar starts with SQLite magic bytes, it must still be filtered out.
            writeSqliteFile(File(dbDir, sidecar))
            writeSqliteFile(File(filesDir, sidecar))
            writeSqliteFile(File(flutterDir, sidecar))
        }
        // Symlink inside /databases/ whose canonical target is a sidecar must also be rejected.
        Files.createSymbolicLink(File(dbDir, "sneaky.db").toPath(), File(dbDir, "main.db-wal").toPath())

        val discovered = discover(databasesDir = dbDir, filesDir = filesDir, appFlutterDir = flutterDir)
        assertEquals(
            listOf("app_flutter/drift.sqlite", "files/go_core.db", "main.db"),
            discovered.keys.toList(),
        )
        assertNull(resolve(dbDir, filesDir, flutterDir, "main.db-wal"))
        assertNull(resolve(dbDir, filesDir, flutterDir, "sneaky.db"))
        assertNull(resolve(dbDir, filesDir, flutterDir, "files/main.db.journal"))
    }

    @Test
    fun `discovers nested files SQLite and app_flutter DBs while preserving bare databases names`() {
        val appData = tempFolder.newFolder("app_nested")
        val dbDir = File(appData, "databases").apply { mkdirs() }
        val filesDir = File(appData, "files").apply { mkdirs() }
        val flutterDir = File(appData, "app_flutter").apply { mkdirs() }

        // Standard /databases/ entry preserves bare filename even for a 0-byte freshly opened DB.
        val bareEmptyDb = File(dbDir, "legacy.db").apply { writeBytes(ByteArray(0)) }
        val roomDb = writeSqliteFile(File(dbDir, "room.db"))
        val goCoreDb = writeSqliteFile(File(filesDir, "core.db"))
        val expoDb = writeSqliteFile(File(filesDir, "SQLite/expo.db"))
        val flutterDb = writeSqliteFile(File(flutterDir, "sqflite/notes.db"))
        File(filesDir, "SQLite/readme.txt").writeText("not a database")
        File(flutterDir, "flutter_assets.json").writeText("{}")

        val discovered =
            discover(
                databasesDir = dbDir,
                filesDir = filesDir,
                appFlutterDir = SqliteFileDiscovery.resolveExistingAppFlutterDir(appData),
            )
        assertEquals(
            listOf(
                "app_flutter/sqflite/notes.db",
                "files/SQLite/expo.db",
                "files/core.db",
                "legacy.db",
                "room.db",
            ),
            discovered.keys.toList(),
        )
        assertEquals(bareEmptyDb.canonicalFile, resolve(dbDir, filesDir, flutterDir, "legacy.db"))
        assertEquals(roomDb.canonicalFile, resolve(dbDir, filesDir, flutterDir, "room.db"))
        assertEquals(goCoreDb.canonicalFile, resolve(dbDir, filesDir, flutterDir, "files/core.db"))
        assertEquals(expoDb.canonicalFile, resolve(dbDir, filesDir, flutterDir, "files/SQLite/expo.db"))
        assertEquals(flutterDb.canonicalFile, resolve(dbDir, filesDir, flutterDir, "app_flutter/sqflite/notes.db"))
        assertNull(resolve(dbDir, filesDir, flutterDir, "files/SQLite/readme.txt"))
    }

    @Test
    fun `does not create non-existent app_flutter directory on non-Flutter apps`() {
        val appData = tempFolder.newFolder("native_android_app")
        val filesDir = File(appData, "files").apply { mkdirs() }
        writeSqliteFile(File(filesDir, "local.db"))

        val appFlutterCandidate = File(appData, "app_flutter")
        assertFalse(appFlutterCandidate.exists())

        val resolvedFlutterDir = SqliteFileDiscovery.resolveExistingAppFlutterDir(appData)
        assertNull(resolvedFlutterDir)
        assertFalse("Must never create app_flutter on non-Flutter apps", appFlutterCandidate.exists())

        val discovered = discover(filesDir = filesDir, appFlutterDir = resolvedFlutterDir)
        assertEquals(listOf("files/local.db"), discovered.keys.toList())
        assertFalse(appFlutterCandidate.exists())
    }

    @Test
    fun `blocks symlink escapes for files, directories, app_flutter root, dangling links, and cycles`() {
        val appData = tempFolder.newFolder("symlink_app")
        val dbDir = File(appData, "databases").apply { mkdirs() }
        val filesDir = File(appData, "files").apply { mkdirs() }
        val outsideDir = tempFolder.newFolder("outside_secret")
        val outsideDb = writeSqliteFile(File(outsideDir, "secret.db"))
        val safeDb = writeSqliteFile(File(filesDir, "safe.db"))

        Files.createSymbolicLink(File(filesDir, "escape_file.db").toPath(), outsideDb.toPath())
        Files.createSymbolicLink(File(filesDir, "escape_dir").toPath(), outsideDir.toPath())
        Files.createSymbolicLink(File(filesDir, "dangling.db").toPath(), File(outsideDir, "missing.db").toPath())
        Files.createSymbolicLink(File(dbDir, "db_escape.db").toPath(), outsideDb.toPath())
        val nested = File(filesDir, "nested").apply { mkdirs() }
        Files.createSymbolicLink(File(nested, "loop").toPath(), filesDir.toPath())
        Files.createSymbolicLink(File(appData, "app_flutter").toPath(), outsideDir.toPath())

        val resolvedFlutter = SqliteFileDiscovery.resolveExistingAppFlutterDir(appData)
        assertNull("Escaping app_flutter symlink must be rejected", resolvedFlutter)

        val discovered = discover(databasesDir = dbDir, filesDir = filesDir, appFlutterDir = resolvedFlutter)
        assertEquals(listOf("files/safe.db"), discovered.keys.toList())
        assertEquals(safeDb.canonicalFile, discovered["files/safe.db"])

        assertNull(resolve(dbDir, filesDir, null, "files/escape_file.db"))
        assertNull(resolve(dbDir, filesDir, null, "files/escape_dir/secret.db"))
        assertNull(resolve(dbDir, filesDir, null, "db_escape.db"))
    }

    @Test
    fun `enforces max depth against direct paths and intra-root symlinks, and resolves O(1) past entry cap`() {
        val appData = tempFolder.newFolder("bounds_app")
        val filesDir = File(appData, "files").apply { mkdirs() }
        val flutterDir = File(appData, "app_flutter").apply { mkdirs() }

        writeSqliteFile(File(filesDir, "d0.db"))
        writeSqliteFile(File(filesDir, "l1/d1.db"))
        writeSqliteFile(File(filesDir, "l1/l2/d2.db"))
        writeSqliteFile(File(filesDir, "l1/l2/l3/l4/d4.db"))
        val tooDeepDb = writeSqliteFile(File(filesDir, "l1/l2/l3/l4/l5/d5_too_deep.db"))
        // Intra-root file and directory symlinks at depth 0 must NOT bypass maxDepth.
        Files.createSymbolicLink(File(filesDir, "shortcut_deep.db").toPath(), tooDeepDb.toPath())
        Files.createSymbolicLink(File(filesDir, "shortcut_l4").toPath(), File(filesDir, "l1/l2/l3/l4").toPath())

        val defaultDepth = discover(filesDir = filesDir)
        assertEquals(
            listOf("files/d0.db", "files/l1/d1.db", "files/l1/l2/d2.db", "files/l1/l2/l3/l4/d4.db"),
            defaultDepth.keys.toList(),
        )
        assertNull(resolve(filesDir = filesDir, dbName = "files/l1/l2/l3/l4/l5/d5_too_deep.db"))
        assertNull(resolve(filesDir = filesDir, dbName = "files/shortcut_deep.db"))

        val shallowDepth = discover(filesDir = filesDir, maxDepth = 1)
        assertEquals(listOf("files/d0.db", "files/l1/d1.db"), shallowDepth.keys.toList())
        assertNull(resolve(filesDir = filesDir, dbName = "files/l1/l2/d2.db", maxDepth = 1))

        // Entry cap: 20 files in filesDir with maxEntriesPerRoot = 5 caps discover() yet never starves app_flutter,
        // and O(1) resolve() still finds known files sorting past the discovery cap.
        val crowdedFiles = tempFolder.newFolder("crowded_files")
        for (i in 1..20) {
            writeSqliteFile(File(crowdedFiles, "a_${i.toString().padStart(2, '0')}.db"))
        }
        val lateDb = writeSqliteFile(File(crowdedFiles, "z_target.db"))
        writeSqliteFile(File(flutterDir, "flutter_main.db"))

        val bounded = discover(filesDir = crowdedFiles, appFlutterDir = flutterDir, maxEntriesPerRoot = 5)
        assertEquals(5, bounded.keys.count { it.startsWith("files/") })
        assertEquals(listOf("app_flutter/flutter_main.db"), bounded.keys.filter { it.startsWith("app_flutter/") })
        assertEquals(lateDb.canonicalFile, resolve(filesDir = crowdedFiles, dbName = "files/z_target.db"))
    }

    @Test
    fun `handles duplicate basenames across roots, deduplicates aliases, and rejects alias resolve`() {
        val appData = tempFolder.newFolder("dup_app")
        val dbDir = File(appData, "databases").apply { mkdirs() }
        val filesDir = File(appData, "files").apply { mkdirs() }
        val flutterDir = File(appData, "app_flutter").apply { mkdirs() }

        val standardDb = writeSqliteFile(File(dbDir, "app.db"), extraText = "STANDARD")
        val filesDb = writeSqliteFile(File(filesDir, "app.db"), extraText = "FILES_ROOT")
        val nestedFilesDb = writeSqliteFile(File(filesDir, "SQLite/app.db"), extraText = "FILES_NESTED")
        val flutterDb = writeSqliteFile(File(flutterDir, "app.db"), extraText = "FLUTTER")

        // Intra-root symlink pointing to the same physical file inside filesDir must deduplicate in discover()
        // and be rejected by canonical-path-matching resolve().
        Files.createSymbolicLink(File(filesDir, "alias_app.db").toPath(), filesDb.toPath())

        val discovered =
            discover(
                databasesDir = dbDir,
                filesDir = filesDir,
                appFlutterDir = flutterDir,
                databaseNames = arrayOf("app.db", "app.db"),
            )
        assertEquals(
            listOf("app.db", "app_flutter/app.db", "files/SQLite/app.db", "files/app.db"),
            discovered.keys.toList(),
        )
        assertEquals(standardDb.canonicalFile, resolve(dbDir, filesDir, flutterDir, "app.db"))
        assertEquals(filesDb.canonicalFile, resolve(dbDir, filesDir, flutterDir, "files/app.db"))
        assertEquals(nestedFilesDb.canonicalFile, resolve(dbDir, filesDir, flutterDir, "files/SQLite/app.db"))
        assertEquals(flutterDb.canonicalFile, resolve(dbDir, filesDir, flutterDir, "app_flutter/app.db"))
        assertNull(resolve(dbDir, filesDir, flutterDir, "files/alias_app.db"))
    }

    @Test
    fun `validates safe database names and rejects traversal or unsupported prefixes`() {
        val validNames =
            listOf(
                "app.db",
                "my database.sqlite3",
                "files/core.db",
                "files/SQLite/expo.db",
                "files/a/b/c/d/deep.db",
                "app_flutter/notes.db",
                "app_flutter/cache/local.db",
            )
        for (name in validNames) {
            assertTrue("Expected valid dbName: '$name'", SqliteFileDiscovery.isSafeDatabaseName(name))
        }

        val invalidNames =
            listOf(
                "",
                "   ",
                ".",
                "..",
                "../secret.db",
                "../../etc/passwd",
                "sub/app.db",
                "sub\\app.db",
                "databases/app.db",
                "/files/app.db",
                "/etc/passwd",
                "files/",
                "app_flutter/",
                "files/a/",
                "files//app.db",
                "files/./app.db",
                "files/a/.",
                "files/../secret.db",
                "app_flutter/../databases/app.db",
                "files/sub\\app.db",
                "files/app\"db",
                "files/app.db\u0000.txt",
                "app\n.db",
            )
        for (name in invalidNames) {
            assertFalse("Expected invalid dbName: '$name'", SqliteFileDiscovery.isSafeDatabaseName(name))
        }

        val root = tempFolder.newFolder("smoke")
        val f = writeSqliteFile(File(root, "core.db"))
        assertNotNull(resolve(filesDir = root, dbName = "files/core.db"))
        assertEquals(f.canonicalFile, resolve(filesDir = root, dbName = "files/core.db"))
    }
}
