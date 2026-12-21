package io.droidxray.internal.console

import io.droidxray.internal.server.ConsoleAssetSource
import io.droidxray.internal.server.HttpRequest
import io.droidxray.internal.server.HttpResponse
import io.droidxray.internal.util.SafeCatcher
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.Locale
import java.util.zip.GZIPInputStream

/**
 * Serves the embedded single-file Web Console (`droidxray/index.html.gzip`) on `GET /`.
 *
 * Streams raw pre-compressed gzip bytes directly when the client advertises `Accept-Encoding: gzip`,
 * and falls back to bounded `GZIPInputStream` decompression otherwise (docs/04 §2.2).
 */
internal object ConsoleStaticHandler {
    private const val MAX_COMPRESSED_ASSET_BYTES: Int = 512 * 1024
    private const val MAX_DECOMPRESSED_HTML_BYTES: Int = 2 * 1024 * 1024
    private const val STREAM_BUFFER_SIZE: Int = 8192

    internal fun handle(
        request: HttpRequest,
        assetSource: ConsoleAssetSource,
        assetPath: String,
    ): HttpResponse {
        val stream =
            SafeCatcher.runIsolatedOrNull { assetSource.openAsset(assetPath) }
                ?: return HttpResponse.textError(
                    statusCode = 404,
                    reasonPhrase = "Not Found",
                    message = "DroidXRay web console asset '$assetPath' is unavailable.",
                )

        val compressedBytes =
            SafeCatcher
                .runIsolated {
                    stream.use { readBounded(it, MAX_COMPRESSED_ASSET_BYTES) }
                }.getOrElse { err ->
                    return HttpResponse.textError(
                        statusCode = 500,
                        reasonPhrase = "Internal Server Error",
                        message = "Failed to load console asset: ${err.message}",
                    )
                }

        val acceptEncoding = request.header("accept-encoding")
        if (acceptsGzip(acceptEncoding)) {
            return HttpResponse(
                statusCode = 200,
                reasonPhrase = "OK",
                headers =
                    mapOf(
                        "Content-Type" to "text/html; charset=utf-8",
                        "Content-Encoding" to "gzip",
                        "Vary" to "Accept-Encoding",
                        "Cache-Control" to "no-store",
                    ),
                body = compressedBytes,
            )
        }

        val htmlBytes =
            SafeCatcher
                .runIsolated { gunzipBounded(compressedBytes) }
                .getOrElse { err ->
                    return HttpResponse.textError(
                        statusCode = 500,
                        reasonPhrase = "Internal Server Error",
                        message = "Failed to decompress console asset: ${err.message}",
                    )
                }

        return HttpResponse(
            statusCode = 200,
            reasonPhrase = "OK",
            headers =
                mapOf(
                    "Content-Type" to "text/html; charset=utf-8",
                    "Vary" to "Accept-Encoding",
                    "Cache-Control" to "no-store",
                ),
            body = htmlBytes,
        )
    }

    internal fun acceptsGzip(acceptEncodingHeader: String?): Boolean {
        if (acceptEncodingHeader.isNullOrBlank()) {
            return false
        }
        return acceptEncodingHeader.split(',').any { isEnabledGzipToken(it) }
    }

    private fun isEnabledGzipToken(rawToken: String): Boolean {
        val parts = rawToken.trim().lowercase(Locale.ROOT).split(';')
        val encoding = parts.firstOrNull()?.trim()
        if (encoding != "gzip" && encoding != "x-gzip") {
            return false
        }
        val qPart = parts.drop(1).firstOrNull { it.trim().startsWith("q=") }
        val quality = qPart?.substringAfter("q=")?.trim()?.toDoubleOrNull()
        return quality == null || quality > 0.0
    }

    private fun gunzipBounded(gzipBytes: ByteArray): ByteArray =
        GZIPInputStream(ByteArrayInputStream(gzipBytes)).use { gzipIn ->
            readBounded(gzipIn, MAX_DECOMPRESSED_HTML_BYTES)
        }

    private fun readBounded(
        input: java.io.InputStream,
        maxBytes: Int,
    ): ByteArray {
        val output = ByteArrayOutputStream()
        val buffer = ByteArray(STREAM_BUFFER_SIZE)
        var total = 0
        while (true) {
            val read = input.read(buffer)
            if (read == -1) {
                break
            }
            total += read
            if (total > maxBytes) {
                throw IOException("Asset exceeds maximum allowed size of $maxBytes bytes")
            }
            output.write(buffer, 0, read)
        }
        return output.toByteArray()
    }
}
