package io.droidxray.internal.server

import io.droidxray.internal.util.JsonHelpers
import java.io.IOException
import java.util.Locale

internal data class HttpRequest(
    val method: String,
    val rawTarget: String,
    val path: String,
    val queryParams: Map<String, String>,
    val httpVersion: String,
    val headers: Map<String, String>,
    val body: ByteArray,
) {
    internal fun header(name: String): String? = headers[name.lowercase(Locale.ROOT)]

    internal fun bodyAsUtf8(): String = String(body, Charsets.UTF_8)
}

internal data class HttpResponse(
    val statusCode: Int,
    val reasonPhrase: String,
    val headers: Map<String, String> = emptyMap(),
    val body: ByteArray = ByteArray(0),
) {
    internal companion object {
        internal fun json(
            statusCode: Int = 200,
            reasonPhrase: String = "OK",
            bodyJson: String,
            extraHeaders: Map<String, String> = emptyMap(),
        ): HttpResponse {
            val allHeaders = LinkedHashMap<String, String>()
            allHeaders["Content-Type"] = "application/json; charset=utf-8"
            allHeaders["Cache-Control"] = "no-store"
            allHeaders.putAll(extraHeaders)
            return HttpResponse(
                statusCode = statusCode,
                reasonPhrase = reasonPhrase,
                headers = allHeaders,
                body = bodyJson.toByteArray(Charsets.UTF_8),
            )
        }

        internal fun empty(
            statusCode: Int,
            reasonPhrase: String,
            extraHeaders: Map<String, String> = emptyMap(),
        ): HttpResponse =
            HttpResponse(
                statusCode = statusCode,
                reasonPhrase = reasonPhrase,
                headers = extraHeaders,
                body = ByteArray(0),
            )

        internal fun textError(
            statusCode: Int,
            reasonPhrase: String,
            message: String,
            extraHeaders: Map<String, String> = emptyMap(),
        ): HttpResponse {
            val jsonBody =
                JsonHelpers
                    .obj {
                        put("error", reasonPhrase)
                        put("message", message)
                    }.toString()
            return json(
                statusCode = statusCode,
                reasonPhrase = reasonPhrase,
                bodyJson = jsonBody,
                extraHeaders = extraHeaders,
            )
        }
    }
}

internal class HttpRequestHead(
    val headerRequest: HttpRequest,
    val isChunked: Boolean,
    val contentLength: Int,
)

internal class HttpProtocolException(
    val statusCode: Int,
    val reasonPhrase: String,
    message: String,
) : IOException(message)
