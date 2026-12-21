package io.droidxray.internal.console

import io.droidxray.internal.mcp.McpToolRegistry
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
