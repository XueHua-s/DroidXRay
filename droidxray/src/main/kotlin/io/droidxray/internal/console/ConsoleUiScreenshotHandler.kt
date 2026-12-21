package io.droidxray.internal.console

import io.droidxray.internal.probes.ui.UiScreenCapturer
import io.droidxray.internal.probes.ui.UiScreenshotPayload
import io.droidxray.internal.server.HttpRequest
import io.droidxray.internal.server.HttpRequestRouter
import io.droidxray.internal.server.HttpResponse
import io.droidxray.internal.util.SafeCatcher

/**
 * HTTP handler for live in-process UI screenshot capture (`GET /api/v1/ui/screenshot`).
 *
 * Accepts optional `maxWidth` (clamped `240..1080`, default `540`) and `quality` (clamped `40..92`,
 * default `78`) query parameters and returns binary `image/webp` bytes with `X-DroidXRay-*` metadata
 * headers, or JSON `404` when no active laid-out Activity window is available.
 */
internal class ConsoleUiScreenshotHandler(
    private val captureUiScreenshot: (maxWidth: Int, quality: Int) -> UiScreenshotPayload?,
) {
    internal fun handle(request: HttpRequest): HttpResponse {
        if (request.method != HttpRequestRouter.METHOD_GET) {
            return HttpResponse.textError(
                statusCode = 405,
                reasonPhrase = "Method Not Allowed",
                message = "Allowed methods: ${HttpRequestRouter.METHOD_GET}",
                extraHeaders = mapOf("Allow" to HttpRequestRouter.METHOD_GET),
            )
        }

        val maxWidth = UiScreenCapturer.clampMaxWidth(request.queryParams[PARAM_MAX_WIDTH]?.trim()?.toIntOrNull())
        val quality = UiScreenCapturer.clampQuality(request.queryParams[PARAM_QUALITY]?.trim()?.toIntOrNull())

        val payload =
            SafeCatcher.runIsolatedOrNull { captureUiScreenshot(maxWidth, quality) }
                ?: return HttpResponse.textError(
                    statusCode = 404,
                    reasonPhrase = "Not Found",
                    message = "No active laid-out Activity window is available for screenshot capture.",
                )

        return HttpResponse(
            statusCode = 200,
            reasonPhrase = "OK",
            headers =
                mapOf(
                    "Content-Type" to payload.contentType,
                    "Cache-Control" to "no-store",
                    HEADER_SCREEN_WIDTH to payload.screenWidth.toString(),
                    HEADER_SCREEN_HEIGHT to payload.screenHeight.toString(),
                    HEADER_CAPTURE_MODE to payload.captureMode,
                    HEADER_CAPTURE_MS to payload.durationMs.toString(),
                ),
            body = payload.bytes,
        )
    }

    internal companion object {
        const val PARAM_MAX_WIDTH: String = "maxWidth"
        const val PARAM_QUALITY: String = "quality"

        const val HEADER_SCREEN_WIDTH: String = "X-DroidXRay-Screen-Width"
        const val HEADER_SCREEN_HEIGHT: String = "X-DroidXRay-Screen-Height"
        const val HEADER_CAPTURE_MODE: String = "X-DroidXRay-Capture-Mode"
        const val HEADER_CAPTURE_MS: String = "X-DroidXRay-Capture-Ms"
    }
}
