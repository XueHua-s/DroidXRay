package io.droidxray.internal.console

import android.database.sqlite.SQLiteDatabase
import io.droidxray.internal.mcp.McpToolRegistry
import io.droidxray.internal.probes.sqlite.SqliteFileDiscovery
import io.droidxray.internal.server.ConsoleAssetSource
import io.droidxray.internal.server.McpServerConfig
import io.droidxray.internal.server.McpServerHost
import io.droidxray.internal.util.DroidXRayDispatchers
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.Socket
import java.nio.file.Files

class ConsoleDbDownloadHandlerTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    @Test
    fun `streams valid sqlite db file bytes and blocks traversal attacks`() {
        val dbDir = tempFolder.newFolder("databases")
        val payload = ByteArray(40_000) { idx -> ((idx * 29 + 7) and 0xFF).toByte() }
        // SQLite 3 magic header prefix
        "SQLite format 3\u0000".toByteArray(Charsets.US_ASCII).copyInto(payload, 0)
        val dbFile = File(dbDir, "app.db").apply { writeBytes(payload) }

        var resolverInvocations = 0
        val handler =
            ConsoleDbDownloadHandler { dbName ->
                resolverInvocations += 1
                File(dbDir, dbName).takeIf { it.isFile }
            }

        val okOut = ByteArrayOutputStream()
        handler.streamDownload(mapOf("dbName" to "app.db"), okOut)
        val (okHeaders, okBody) = splitHttpResponse(okOut.toByteArray())
        assertTrue(okHeaders.startsWith("HTTP/1.1 200 OK\r\n"))
        assertTrue(okHeaders.contains("Content-Type: application/octet-stream\r\n"))
        assertTrue(okHeaders.contains("Content-Length: ${payload.size}\r\n"))
        assertTrue(okHeaders.contains("Content-Disposition: attachment; filename=\"app.db\"\r\n"))
        assertArrayEquals(payload, okBody)
        assertEquals(1, resolverInvocations)

        // Path traversal must be blocked with 403 BEFORE invoking resolver.
        for (badName in listOf("../secret.db", "../../etc/passwd", "sub/app.db", "sub\\app.db", "..")) {
            val out = ByteArrayOutputStream()
            handler.streamDownload(mapOf("dbName" to badName), out)
            val (headers, _) = splitHttpResponse(out.toByteArray())
            assertTrue("Expected 403 for '$badName', got: $headers", headers.startsWith("HTTP/1.1 403 Forbidden"))
        }
        assertEquals("Traversal attempts must never invoke resolver", 1, resolverInvocations)

        // Missing query parameter returns 400.
        val missingParamOut = ByteArrayOutputStream()
        handler.streamDownload(emptyMap(), missingParamOut)
        assertTrue(splitHttpResponse(missingParamOut.toByteArray()).first.startsWith("HTTP/1.1 400 Bad Request"))

        // Non-existent database returns 404.
        val missingDbOut = ByteArrayOutputStream()
        handler.streamDownload(mapOf("dbName" to "ghost.db"), missingDbOut)
        assertTrue(splitHttpResponse(missingDbOut.toByteArray()).first.startsWith("HTTP/1.1 404 Not Found"))
        assertTrue(dbFile.isFile)
    }

    @Test
    fun `routes GET api v1 db download over live McpServerHost and rejects traversal`() {
        val dbDir = tempFolder.newFolder("live_dbs")
        val payload = "SQLite format 3\u0000LIVE_DB_BYTES".toByteArray(Charsets.US_ASCII)
        File(dbDir, "orders.db").writeBytes(payload)

        val dispatchers = DroidXRayDispatchers.createIsolated("test-db-download")
        val host = McpServerHost(dispatchers)
        val dbHandler = ConsoleDbDownloadHandler { name -> File(dbDir, name).takeIf { it.isFile } }
        try {
            val port =
                host.start(
                    config = McpServerConfig(port = 0),
                    assetSource = ConsoleAssetSource.EMPTY,
                    registry = McpToolRegistry(),
                    dbDownloadHandler = dbHandler,
                )
            assertTrue(port > 0)

            val okReq = "GET /api/v1/db/download?dbName=orders.db HTTP/1.1\r\nHost: 127.0.0.1:$port\r\n\r\n"
            val okResponse = sendRawHttp(port, okReq)
            val (okHeaders, okBody) = splitHttpResponse(okResponse)
            assertTrue(okHeaders.startsWith("HTTP/1.1 200 OK\r\n"))
            assertArrayEquals(payload, okBody)

            val badReq = "GET /api/v1/db/download?dbName=..%2Fsecret.db HTTP/1.1\r\nHost: 127.0.0.1:$port\r\n\r\n"
            val traversalResponse = sendRawHttp(port, badReq)
            val (badHeaders, _) = splitHttpResponse(traversalResponse)
            assertTrue(badHeaders.startsWith("HTTP/1.1 403 Forbidden"))
            assertFalse(ConsoleDbDownloadHandler.isSafeDatabaseName("../secret.db"))
        } finally {
            host.stop()
        }
    }

    @Test
    fun `downloads discovered files and app_flutter SQLite DBs while blocking traversal and non-SQLite files`() {
        val appData = tempFolder.newFolder("discovered_download_app")
        val dbDir = File(appData, "databases").apply { mkdirs() }
        val filesDir = File(appData, "files").apply { mkdirs() }
        val flutterDir = File(appData, "app_flutter").apply { mkdirs() }
        val outsideDir = tempFolder.newFolder("outside_download")

        val filesPayload = "SQLite format 3\u0000EXPO_SQLITE_BYTES".toByteArray(Charsets.US_ASCII)
        val flutterPayload = "SQLite format 3\u0000FLUTTER_DB_BYTES".toByteArray(Charsets.US_ASCII)
        val outsidePayload = "SQLite format 3\u0000OUTSIDE_SECRET".toByteArray(Charsets.US_ASCII)
        File(filesDir, "SQLite/expo.db").apply {
            parentFile?.mkdirs()
            writeBytes(filesPayload)
        }
        File(flutterDir, "notes.db").writeBytes(flutterPayload)
        File(filesDir, "secret.txt").writeText("not-a-sqlite-database-at-all")
        val outsideDb = File(outsideDir, "secret.db").apply { writeBytes(outsidePayload) }
        Files.createSymbolicLink(File(filesDir, "escape.db").toPath(), outsideDb.toPath())

        var resolverCalls = 0
        val handler =
            ConsoleDbDownloadHandler { dbName ->
                resolverCalls += 1
                SqliteFileDiscovery.resolve(
                    databasesDir = dbDir,
                    filesDir = filesDir,
                    appFlutterDir = flutterDir,
                    dbName = dbName,
                    databaseNames = null,
                    maxDepth = SqliteFileDiscovery.DEFAULT_MAX_DEPTH,
                )
            }

        // Valid discovered files/SQLite/expo.db streams 200 OK with sanitized Content-Disposition filename.
        val filesOut = ByteArrayOutputStream()
        handler.streamDownload(mapOf("dbName" to "files/SQLite/expo.db"), filesOut)
        val (filesHeaders, filesBody) = splitHttpResponse(filesOut.toByteArray())
        assertTrue(filesHeaders.startsWith("HTTP/1.1 200 OK\r\n"))
        assertTrue(filesHeaders.contains("Content-Disposition: attachment; filename=\"files_SQLite_expo.db\"\r\n"))
        assertArrayEquals(filesPayload, filesBody)

        // Valid discovered app_flutter/notes.db streams 200 OK.
        val flutterOut = ByteArrayOutputStream()
        handler.streamDownload(mapOf("dbName" to "app_flutter/notes.db"), flutterOut)
        val (flutterHeaders, flutterBody) = splitHttpResponse(flutterOut.toByteArray())
        assertTrue(flutterHeaders.startsWith("HTTP/1.1 200 OK\r\n"))
        assertTrue(flutterHeaders.contains("Content-Disposition: attachment; filename=\"app_flutter_notes.db\"\r\n"))
        assertArrayEquals(flutterPayload, flutterBody)
        assertEquals(2, resolverCalls)

        // Prefixed traversal attempts must be rejected with 403 BEFORE invoking resolver.
        val traversalNames =
            listOf(
                "files/../databases/app.db",
                "files/./SQLite/expo.db",
                "files//SQLite/expo.db",
                "files/",
                "app_flutter/../secret.db",
                "/files/SQLite/expo.db",
                "sub/app.db",
            )
        for (bad in traversalNames) {
            val out = ByteArrayOutputStream()
            handler.streamDownload(mapOf("dbName" to bad), out)
            val (headers, _) = splitHttpResponse(out.toByteArray())
            assertTrue("Expected 403 for '$bad', got: $headers", headers.startsWith("HTTP/1.1 403 Forbidden"))
        }
        assertEquals("Prefixed traversal must never invoke resolver", 2, resolverCalls)

        // Non-SQLite file and symlink escape under files/ are excluded by the allowlist -> 404.
        for (disallowed in listOf("files/secret.txt", "files/escape.db")) {
            val out = ByteArrayOutputStream()
            handler.streamDownload(mapOf("dbName" to disallowed), out)
            val (headers, _) = splitHttpResponse(out.toByteArray())
            assertTrue("Expected 404 for '$disallowed', got: $headers", headers.startsWith("HTTP/1.1 404 Not Found"))
        }
    }

    @Test
    fun `routes URL-encoded prefixed dbName downloads over live McpServerHost`() {
        val appData = tempFolder.newFolder("live_prefixed_download")
        val filesDir = File(appData, "files").apply { mkdirs() }
        val flutterDir = File(appData, "app_flutter").apply { mkdirs() }
        val filesPayload = "SQLite format 3\u0000LIVE_EXPO_BYTES".toByteArray(Charsets.US_ASCII)
        val flutterPayload = "SQLite format 3\u0000LIVE_FLUTTER_BYTES".toByteArray(Charsets.US_ASCII)
        File(filesDir, "SQLite/expo.db").apply {
            parentFile?.mkdirs()
            writeBytes(filesPayload)
        }
        File(flutterDir, "notes.db").writeBytes(flutterPayload)

        val handler =
            ConsoleDbDownloadHandler { dbName ->
                SqliteFileDiscovery.resolve(
                    databasesDir = null,
                    filesDir = filesDir,
                    appFlutterDir = flutterDir,
                    dbName = dbName,
                    databaseNames = null,
                    maxDepth = SqliteFileDiscovery.DEFAULT_MAX_DEPTH,
                )
            }
        val dispatchers = DroidXRayDispatchers.createIsolated("test-prefixed-db-download")
        val host = McpServerHost(dispatchers)
        try {
            val port =
                host.start(
                    config = McpServerConfig(port = 0),
                    assetSource = ConsoleAssetSource.EMPTY,
                    registry = McpToolRegistry(),
                    dbDownloadHandler = handler,
                )
            val filesReq =
                "GET /api/v1/db/download?dbName=files%2FSQLite%2Fexpo.db HTTP/1.1\r\n" +
                    "Host: 127.0.0.1:$port\r\n\r\n"
            val (filesHeaders, filesBody) = splitHttpResponse(sendRawHttp(port, filesReq))
            assertTrue(filesHeaders.startsWith("HTTP/1.1 200 OK\r\n"))
            assertArrayEquals(filesPayload, filesBody)

            val flutterReq =
                "GET /api/v1/db/download?dbName=app_flutter%2Fnotes.db HTTP/1.1\r\n" +
                    "Host: 127.0.0.1:$port\r\n\r\n"
            val (flutterHeaders, flutterBody) = splitHttpResponse(sendRawHttp(port, flutterReq))
            assertTrue(flutterHeaders.startsWith("HTTP/1.1 200 OK\r\n"))
            assertArrayEquals(flutterPayload, flutterBody)

            val badReq =
                "GET /api/v1/db/download?dbName=files%2F..%2Fsecret.db HTTP/1.1\r\n" +
                    "Host: 127.0.0.1:$port\r\n\r\n"
            val (badHeaders, _) = splitHttpResponse(sendRawHttp(port, badReq))
            assertTrue(badHeaders.startsWith("HTTP/1.1 403 Forbidden"))
        } finally {
            host.stop()
        }
    }

    @Test
    fun `checkpoints WAL only when writable with non-empty wal sidecar and uses NO_LOCALIZED_COLLATORS`() {
        assertEquals(
            SQLiteDatabase.OPEN_READWRITE or SQLiteDatabase.NO_LOCALIZED_COLLATORS,
            ConsoleDbDownloadHandler.WAL_CHECKPOINT_OPEN_FLAGS,
        )

        val dir = tempFolder.newFolder("wal_gate")
        val dbFile = File(dir, "flutter.db").apply { writeBytes("SQLite format 3\u0000DATA".toByteArray()) }
        val walFile = File("${dbFile.path}-wal")

        assertFalse(
            "Must skip WAL checkpoint when no -wal sidecar exists",
            ConsoleDbDownloadHandler.shouldCheckpointWal(dbFile),
        )

        walFile.writeBytes(ByteArray(0))
        assertFalse(
            "Must skip WAL checkpoint when -wal sidecar is empty",
            ConsoleDbDownloadHandler.shouldCheckpointWal(dbFile),
        )

        walFile.writeBytes(byteArrayOf(1, 2, 3, 4))
        assertTrue(
            "Must checkpoint WAL when writable DB has non-empty -wal sidecar",
            ConsoleDbDownloadHandler.shouldCheckpointWal(dbFile),
        )

        try {
            if (dbFile.setWritable(false)) {
                assertFalse(
                    "Must skip WAL checkpoint when DB file is read-only",
                    ConsoleDbDownloadHandler.shouldCheckpointWal(dbFile),
                )
            }
        } finally {
            dbFile.setWritable(true)
        }
    }

    private fun sendRawHttp(
        port: Int,
        rawRequest: String,
    ): ByteArray =
        Socket("127.0.0.1", port).use { socket ->
            socket.soTimeout = 3_000
            socket.getOutputStream().write(rawRequest.toByteArray(Charsets.US_ASCII))
            socket.getOutputStream().flush()
            socket.getInputStream().readBytes()
        }

    private fun splitHttpResponse(raw: ByteArray): Pair<String, ByteArray> {
        val delimiter = "\r\n\r\n".toByteArray(Charsets.US_ASCII)
        var splitIndex = -1
        for (i in 0..(raw.size - delimiter.size)) {
            val matches =
                raw[i] == delimiter[0] &&
                    raw[i + 1] == delimiter[1] &&
                    raw[i + 2] == delimiter[2] &&
                    raw[i + 3] == delimiter[3]
            if (matches) {
                splitIndex = i
                break
            }
        }
        assertTrue("Missing HTTP header/body separator", splitIndex >= 0)
        val header = String(raw, 0, splitIndex + 2, Charsets.US_ASCII)
        val body = raw.copyOfRange(splitIndex + 4, raw.size)
        return header to body
    }
}
