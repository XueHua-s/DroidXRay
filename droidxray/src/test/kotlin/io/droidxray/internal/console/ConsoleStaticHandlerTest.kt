package io.droidxray.internal.console

import io.droidxray.internal.server.ConsoleAssetSource
import io.droidxray.internal.server.HttpRequest
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.util.zip.GZIPOutputStream

class ConsoleStaticHandlerTest {
    @Test
    fun `serves raw gzip asset when Accept-Encoding allows gzip and gunzips otherwise`() {
        val originalHtml = "<!doctype html><html><body>DroidXRay Console 中文</body></html>"
        val gzipped = gzip(originalHtml.toByteArray(Charsets.UTF_8))
        val assets =
            ConsoleAssetSource { path ->
                if (path == ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH) ByteArrayInputStream(gzipped) else null
            }

        val gzipRequest =
            HttpRequest(
                method = "GET",
                rawTarget = "/",
                path = "/",
                queryParams = emptyMap(),
                httpVersion = "HTTP/1.1",
                headers = mapOf("accept-encoding" to "deflate, gzip, br"),
                body = ByteArray(0),
            )
        val gzipResp = ConsoleStaticHandler.handle(gzipRequest, assets, ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH)
        assertEquals(200, gzipResp.statusCode)
        assertEquals("gzip", gzipResp.headers["Content-Encoding"])
        assertEquals("text/html; charset=utf-8", gzipResp.headers["Content-Type"])
        assertArrayEquals(gzipped, gzipResp.body)

        val plainRequest = gzipRequest.copy(headers = mapOf("accept-encoding" to "identity"))
        val plainResp = ConsoleStaticHandler.handle(plainRequest, assets, ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH)
        assertEquals(200, plainResp.statusCode)
        assertNull(plainResp.headers["Content-Encoding"])
        assertEquals(originalHtml, String(plainResp.body, Charsets.UTF_8))

        val zeroQRequest = gzipRequest.copy(headers = mapOf("accept-encoding" to "gzip;q=0"))
        val zeroQResp = ConsoleStaticHandler.handle(zeroQRequest, assets, ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH)
        assertEquals(200, zeroQResp.statusCode)
        assertNull(zeroQResp.headers["Content-Encoding"])
        assertEquals(originalHtml, String(zeroQResp.body, Charsets.UTF_8))
    }

    private fun gzip(raw: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        GZIPOutputStream(out).use { it.write(raw) }
        return out.toByteArray()
    }
}
