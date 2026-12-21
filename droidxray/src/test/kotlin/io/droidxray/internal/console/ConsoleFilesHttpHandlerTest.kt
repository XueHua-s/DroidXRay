package io.droidxray.internal.console

import io.droidxray.internal.probes.files.SandboxRootsProvider
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.file.Files

class ConsoleFilesHttpHandlerTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    private fun createHandler(limit: Long = DEFAULT_MAX_UPLOAD): Pair<File, ConsoleFilesHttpHandler> {
        val filesDir = tempFolder.newFolder("http_files")
        val cacheDir = tempFolder.newFolder("http_cache")
        val roots = SandboxRootsProvider.fromDirectories(filesDir = filesDir, cacheDir = cacheDir)
        return filesDir to ConsoleFilesHttpHandler(roots, maxUploadBytes = limit)
    }

    @Test
    fun `streamDownload streams multi-chunk binary file with octet-stream headers`() {
        val (filesDir, handler) = createHandler()
        val payload = ByteArray(70_000) { idx -> ((idx * 31) and 0xFF).toByte() }
        File(filesDir, "exports/app.db").apply {
            parentFile!!.mkdirs()
            writeBytes(payload)
        }

        val out = ByteArrayOutputStream()
        handler.streamDownload(mapOf("root" to "files", "path" to "exports/app.db"), out)

        val (headerText, bodyBytes) = splitHttpResponse(out.toByteArray())
        assertTrue(headerText.startsWith("HTTP/1.1 200 OK\r\n"))
        assertTrue(headerText.contains("Content-Type: application/octet-stream\r\n"))
        assertTrue(headerText.contains("Content-Length: 70000\r\n"))
        assertTrue(headerText.contains("Content-Disposition: attachment; filename=\"app.db\"\r\n"))
        assertArrayEquals(payload, bodyBytes)
    }

    @Test
    fun `streamDownload rejects traversal symlink missing and directory paths cleanly`() {
        val (filesDir, handler) = createHandler()
        val outside = tempFolder.newFolder("http_outside")
        val secret = File(outside, "secret.bin").apply { writeBytes(byteArrayOf(1, 2, 3)) }
        Files.createSymbolicLink(File(filesDir, "escape.bin").toPath(), secret.toPath())
        File(filesDir, "subdir").mkdirs()

        val traversalOut = ByteArrayOutputStream()
        handler.streamDownload(mapOf("root" to "files", "path" to "../../shared_prefs/auth.xml"), traversalOut)
        assertTrue(splitHttpResponse(traversalOut.toByteArray()).first.startsWith("HTTP/1.1 403 Forbidden"))

        val symlinkOut = ByteArrayOutputStream()
        handler.streamDownload(mapOf("root" to "files", "path" to "escape.bin"), symlinkOut)
        assertTrue(splitHttpResponse(symlinkOut.toByteArray()).first.startsWith("HTTP/1.1 403 Forbidden"))

        val missingOut = ByteArrayOutputStream()
        handler.streamDownload(mapOf("root" to "files", "path" to "missing.bin"), missingOut)
        assertTrue(splitHttpResponse(missingOut.toByteArray()).first.startsWith("HTTP/1.1 404 Not Found"))

        val dirOut = ByteArrayOutputStream()
        handler.streamDownload(mapOf("root" to "files", "path" to "subdir"), dirOut)
        assertTrue(splitHttpResponse(dirOut.toByteArray()).first.startsWith("HTTP/1.1 400 Bad Request"))
    }

    @Test
    fun `streamUpload streams fixed Content-Length with Expect 100-continue and returns 200 JSON`() {
        val (filesDir, handler) = createHandler()
        val payload = ByteArray(48_000) { idx -> ((idx * 17) and 0xFF).toByte() }
        val rawOut = ByteArrayOutputStream()

        handler.streamUpload(
            queryParams = mapOf("root" to "files", "path" to "uploads/test.bin"),
            contentLength = payload.size.toLong(),
            isChunked = false,
            rawBodyStream = ByteArrayInputStream(payload),
            rawOutput = rawOut,
            expect100Continue = true,
        )

        val fullOutput = String(rawOut.toByteArray(), Charsets.UTF_8)
        assertTrue(fullOutput.startsWith("HTTP/1.1 100 Continue\r\n\r\n"))
        val afterContinue = fullOutput.substringAfter("HTTP/1.1 100 Continue\r\n\r\n")
        assertTrue(afterContinue.startsWith("HTTP/1.1 200 OK\r\n"))
        val bodyJson = JSONObject(afterContinue.substringAfter("\r\n\r\n"))
        assertEquals("files", bodyJson.getString("root"))
        assertEquals("uploads/test.bin", bodyJson.getString("relativePath"))
        assertEquals(48_000L, bodyJson.getLong("sizeBytes"))
        assertTrue(bodyJson.getBoolean("success"))
        assertArrayEquals(payload, File(filesDir, "uploads/test.bin").readBytes())
    }

    @Test
    fun `streamUpload rejects traversal managed dirs and over-32MB payload before 100-continue or disk write`() {
        val (filesDir, handler) = createHandler()

        val traversalOut = ByteArrayOutputStream()
        handler.streamUpload(
            queryParams = mapOf("root" to "files", "path" to "../../shared_prefs/auth.xml"),
            contentLength = 4L,
            isChunked = false,
            rawBodyStream = ByteArrayInputStream("evil".toByteArray()),
            rawOutput = traversalOut,
            expect100Continue = true,
        )
        val traversalResp = String(traversalOut.toByteArray(), Charsets.UTF_8)
        assertFalse(traversalResp.contains("100 Continue"))
        assertTrue(traversalResp.startsWith("HTTP/1.1 403 Forbidden"))

        val dbOut = ByteArrayOutputStream()
        handler.streamUpload(
            queryParams = mapOf("root" to "files", "path" to "databases/inject.db"),
            contentLength = 4L,
            isChunked = false,
            rawBodyStream = ByteArrayInputStream("evil".toByteArray()),
            rawOutput = dbOut,
            expect100Continue = true,
        )
        assertTrue(String(dbOut.toByteArray(), Charsets.UTF_8).startsWith("HTTP/1.1 403 Forbidden"))
        assertFalse(File(filesDir, "databases/inject.db").exists())

        val tooLargeOut = ByteArrayOutputStream()
        handler.streamUpload(
            queryParams = mapOf("root" to "files", "path" to "too_big.bin"),
            contentLength = ConsoleFilesHttpHandler.MAX_UPLOAD_BYTES + 1L,
            isChunked = false,
            rawBodyStream = ByteArrayInputStream(ByteArray(0)),
            rawOutput = tooLargeOut,
            expect100Continue = true,
        )
        val tooLargeResp = String(tooLargeOut.toByteArray(), Charsets.UTF_8)
        assertFalse(tooLargeResp.contains("100 Continue"))
        assertTrue(tooLargeResp.startsWith("HTTP/1.1 413 Payload Too Large"))
        assertFalse(File(filesDir, "too_big.bin").exists())
    }

    @Test
    fun `streamUpload supports chunked transfer encoding and enforces ceiling with temp cleanup`() {
        val (filesDir, handler) = createHandler(limit = 64L)
        val chunkedBody = "5\r\nHello\r\n7\r\n, World\r\n0\r\n\r\n".toByteArray(Charsets.US_ASCII)
        val okOut = ByteArrayOutputStream()

        handler.streamUpload(
            queryParams = mapOf("root" to "files", "path" to "chunked/hello.txt"),
            contentLength = 0L,
            isChunked = true,
            rawBodyStream = ByteArrayInputStream(chunkedBody),
            rawOutput = okOut,
        )

        val (okHeaders, okBody) = splitHttpResponse(okOut.toByteArray())
        assertTrue(okHeaders.startsWith("HTTP/1.1 200 OK\r\n"))
        val okJson = JSONObject(String(okBody, Charsets.UTF_8))
        assertEquals(12L, okJson.getLong("sizeBytes"))
        assertEquals("Hello, World", File(filesDir, "chunked/hello.txt").readText())

        // Overflowing chunked upload returns 413 and leaves no target or temp file behind
        val overflowChunked =
            "20\r\n${"a".repeat(32)}\r\n21\r\n${"b".repeat(33)}\r\n0\r\n\r\n".toByteArray(Charsets.US_ASCII)
        val failOut = ByteArrayOutputStream()
        handler.streamUpload(
            queryParams = mapOf("root" to "files", "path" to "chunked/overflow.txt"),
            contentLength = 0L,
            isChunked = true,
            rawBodyStream = ByteArrayInputStream(overflowChunked),
            rawOutput = failOut,
        )
        assertTrue(splitHttpResponse(failOut.toByteArray()).first.startsWith("HTTP/1.1 413 Payload Too Large"))
        assertFalse(File(filesDir, "chunked/overflow.txt").exists())
        val leftoverTemps = File(filesDir, "chunked").listFiles()?.filter { it.name.endsWith(".tmp") }.orEmpty()
        assertTrue("Expected no leftover temp files", leftoverTemps.isEmpty())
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

    private companion object {
        const val DEFAULT_MAX_UPLOAD: Long = ConsoleFilesHttpHandler.MAX_UPLOAD_BYTES
    }
}
