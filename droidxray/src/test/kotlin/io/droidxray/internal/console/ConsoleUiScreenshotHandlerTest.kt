package io.droidxray.internal.console

import io.droidxray.internal.mcp.McpToolRegistry
import io.droidxray.internal.probes.ui.UiScreenCapturer
import io.droidxray.internal.probes.ui.UiScreenshotPayload
import io.droidxray.internal.server.ConsoleAssetSource
import io.droidxray.internal.server.HttpRequest
import io.droidxray.internal.server.HttpRequestRouter
import io.droidxray.internal.server.McpServerConfig
import io.droidxray.internal.server.McpServerHost
import io.droidxray.internal.util.DroidXRayDispatchers
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.Socket

class ConsoleUiScreenshotHandlerTest {
    @Test
    fun `returns 200 binary webp response with X-DroidXRay headers and clamps query params`() {
        val fakeWebp = byteArrayOf(0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50)
        val capturedArgs = ArrayList<Pair<Int, Int>>()
        val handler =
            ConsoleUiScreenshotHandler { maxWidth, quality ->
                capturedArgs.add(maxWidth to quality)
                UiScreenshotPayload(
                    bytes = fakeWebp,
                    screenWidth = 1080,
                    screenHeight = 1920,
                    scaledWidth = maxWidth,
                    scaledHeight = 960,
                    captureMode = UiScreenCapturer.CAPTURE_MODE_PIXEL_COPY,
                    durationMs = 14L,
                )
            }

        // Default query parameters -> maxWidth=540, quality=78
        val defaultResponse = handler.handle(sampleRequest(method = "GET"))
        assertEquals(200, defaultResponse.statusCode)
        assertEquals("image/webp", defaultResponse.headers["Content-Type"])
        assertEquals("no-store", defaultResponse.headers["Cache-Control"])
        assertEquals("1080", defaultResponse.headers[ConsoleUiScreenshotHandler.HEADER_SCREEN_WIDTH])
        assertEquals("1920", defaultResponse.headers[ConsoleUiScreenshotHandler.HEADER_SCREEN_HEIGHT])
        assertEquals(
            UiScreenCapturer.CAPTURE_MODE_PIXEL_COPY,
            defaultResponse.headers[ConsoleUiScreenshotHandler.HEADER_CAPTURE_MODE],
        )
        assertEquals("14", defaultResponse.headers[ConsoleUiScreenshotHandler.HEADER_CAPTURE_MS])
        assertArrayEquals(fakeWebp, defaultResponse.body)

        // Low out-of-range query params clamped to min (240, 40)
        handler.handle(sampleRequest(method = "GET", queryParams = mapOf("maxWidth" to "50", "quality" to "10")))
        // High out-of-range query params clamped to max (1080, 92)
        handler.handle(sampleRequest(method = "GET", queryParams = mapOf("maxWidth" to "4096", "quality" to "100")))
        // Non-numeric query params fall back to defaults (540, 78)
        handler.handle(sampleRequest(method = "GET", queryParams = mapOf("maxWidth" to "abc", "quality" to "nope")))

        assertEquals(
            listOf(
                540 to 78,
                240 to 40,
                1080 to 92,
                540 to 78,
            ),
            capturedArgs,
        )
    }

    @Test
    fun `returns 404 JSON error when no active Activity is available and 405 on POST`() {
        val handler = ConsoleUiScreenshotHandler { _, _ -> null }

        val notFound = handler.handle(sampleRequest(method = "GET"))
        assertEquals(404, notFound.statusCode)
        assertTrue(notFound.headers["Content-Type"]?.startsWith("application/json") == true)
        val notFoundJson = JSONObject(String(notFound.body, Charsets.UTF_8))
        assertEquals("Not Found", notFoundJson.getString("error"))
        assertTrue(notFoundJson.getString("message").isNotBlank())

        val methodNotAllowed = handler.handle(sampleRequest(method = "POST"))
        assertEquals(405, methodNotAllowed.statusCode)
        assertEquals("GET", methodNotAllowed.headers["Allow"])
        val methodJson = JSONObject(String(methodNotAllowed.body, Charsets.UTF_8))
        assertEquals("Method Not Allowed", methodJson.getString("error"))
    }

    @Test
    fun `routes GET and rejects POST on api v1 ui screenshot over live McpServerHost`() {
        val fakeWebp = "RIFF\u0000\u0000\u0000\u0000WEBP_LIVE".toByteArray(Charsets.US_ASCII)
        val dispatchers = DroidXRayDispatchers.createIsolated("test-ui-screenshot")
        val host = McpServerHost(dispatchers)
        val screenshotHandler =
            ConsoleUiScreenshotHandler { maxWidth, _ ->
                UiScreenshotPayload(
                    bytes = fakeWebp,
                    screenWidth = 1080,
                    screenHeight = 2400,
                    scaledWidth = maxWidth,
                    scaledHeight = 1200,
                    captureMode = UiScreenCapturer.CAPTURE_MODE_SOFTWARE_CANVAS,
                    durationMs = 7L,
                )
            }
        try {
            val port =
                host.start(
                    config = McpServerConfig(port = 0),
                    assetSource = ConsoleAssetSource.EMPTY,
                    registry = McpToolRegistry(),
                    uiScreenshotHandler = screenshotHandler,
                )
            assertTrue(port > 0)

            val okReq =
                "GET ${HttpRequestRouter.PATH_API_UI_SCREENSHOT}?maxWidth=540&quality=80 HTTP/1.1\r\n" +
                    "Host: 127.0.0.1:$port\r\n\r\n"
            val (okHeaders, okBody) = splitHttpResponse(sendRawHttp(port, okReq))
            assertTrue(okHeaders.startsWith("HTTP/1.1 200 OK\r\n"))
            assertTrue(okHeaders.contains("Content-Type: image/webp\r\n"))
            assertTrue(okHeaders.contains("Cache-Control: no-store\r\n"))
            assertTrue(okHeaders.contains("X-DroidXRay-Screen-Width: 1080\r\n"))
            assertTrue(okHeaders.contains("X-DroidXRay-Screen-Height: 2400\r\n"))
            assertTrue(okHeaders.contains("X-DroidXRay-Capture-Mode: software_canvas\r\n"))
            assertTrue(okHeaders.contains("X-DroidXRay-Capture-Ms: 7\r\n"))
            assertArrayEquals(fakeWebp, okBody)

            val postReq =
                "POST ${HttpRequestRouter.PATH_API_UI_SCREENSHOT} HTTP/1.1\r\n" +
                    "Host: 127.0.0.1:$port\r\nContent-Length: 0\r\n\r\n"
            val (postHeaders, _) = splitHttpResponse(sendRawHttp(port, postReq))
            assertTrue(postHeaders.startsWith("HTTP/1.1 405 Method Not Allowed\r\n"))
        } finally {
            host.stop()
        }
    }

    private fun sampleRequest(
        method: String,
        queryParams: Map<String, String> = emptyMap(),
    ): HttpRequest =
        HttpRequest(
            method = method,
            rawTarget = HttpRequestRouter.PATH_API_UI_SCREENSHOT,
            path = HttpRequestRouter.PATH_API_UI_SCREENSHOT,
            queryParams = queryParams,
            httpVersion = "HTTP/1.1",
            headers = mapOf("host" to "127.0.0.1:18080"),
            body = ByteArray(0),
        )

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
