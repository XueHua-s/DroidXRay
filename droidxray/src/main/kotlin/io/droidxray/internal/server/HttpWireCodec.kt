package io.droidxray.internal.server

import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.URLDecoder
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

/**
 * Zero-dependency HTTP/1.1 wire parser and serializer supporting Content-Length,
 * `Transfer-Encoding: chunked`, `Expect: 100-continue`, bounded header/body limits,
 * and SSE header framing.
 */
internal object HttpWireCodec {
    private const val MAX_REQUEST_LINE_BYTES: Int = 8_192
    private const val MAX_HEADER_COUNT: Int = 100
    private const val MAX_TOTAL_HEADER_BYTES: Int = 32_768
    internal const val DEFAULT_MAX_BODY_BYTES: Int = 2 * 1024 * 1024
    internal const val FILE_UPLOAD_MAX_BODY_BYTES: Int = 32 * 1024 * 1024
    private const val CR: Int = '\r'.code
    private const val LF: Int = '\n'.code

    internal fun readRequest(
        rawInput: InputStream,
        rawOutput: OutputStream,
        maxBodyBytes: Int = DEFAULT_MAX_BODY_BYTES,
    ): HttpRequest? {
        val input = if (rawInput is BufferedInputStream) rawInput else BufferedInputStream(rawInput)
        val head = readRequestHead(input, maxBodyBytes) ?: return null
        return readRequestBody(head, input, rawOutput, maxBodyBytes)
    }

    /**
     * Parses the request line and headers and enforces `Content-Length <= maxBodyBytes` before
     * sending `100 Continue` or reading any body bytes so callers can run `SecurityGuard` first.
     */
    internal fun readRequestHead(
        input: BufferedInputStream,
        maxBodyBytes: Int = DEFAULT_MAX_BODY_BYTES,
    ): HttpRequestHead? {
        val requestLine = readLineCrlf(input, MAX_REQUEST_LINE_BYTES) ?: return null
        if (requestLine.isEmpty()) {
            return null
        }

        val parts = requestLine.split(' ')
        if (parts.size != 3) {
            throw HttpProtocolException(400, "Bad Request", "Malformed HTTP request line")
        }
        val method = parts[0].uppercase(Locale.ROOT)
        val rawTarget = parts[1]
        val httpVersion = parts[2]
        if (!httpVersion.startsWith("HTTP/1.")) {
            throw HttpProtocolException(505, "HTTP Version Not Supported", "Unsupported protocol '$httpVersion'")
        }

        val (path, queryParams) = splitTarget(rawTarget)
        val headers = readHeaders(input)
        val effectiveMaxBodyBytes =
            if (
                maxBodyBytes == DEFAULT_MAX_BODY_BYTES &&
                method == HttpRequestRouter.METHOD_POST &&
                path == HttpRequestRouter.PATH_API_FILES_UPLOAD
            ) {
                FILE_UPLOAD_MAX_BODY_BYTES
            } else {
                maxBodyBytes
            }
        val transferEncoding = headers["transfer-encoding"]?.lowercase(Locale.ROOT)
        val isChunked = transferEncoding != null && transferEncoding.contains("chunked")
        val contentLength =
            if (isChunked) {
                0
            } else {
                val rawLength = headers["content-length"]
                if (rawLength != null) parseContentLength(rawLength, effectiveMaxBodyBytes) else 0
            }

        val headerRequest =
            HttpRequest(
                method = method,
                rawTarget = rawTarget,
                path = path,
                queryParams = queryParams,
                httpVersion = httpVersion,
                headers = headers,
                body = ByteArray(0),
            )
        return HttpRequestHead(
            headerRequest = headerRequest,
            isChunked = isChunked,
            contentLength = contentLength,
        )
    }

    internal fun readRequestBody(
        head: HttpRequestHead,
        input: BufferedInputStream,
        rawOutput: OutputStream,
        maxBodyBytes: Int = DEFAULT_MAX_BODY_BYTES,
    ): HttpRequest {
        val expect = head.headerRequest.headers["expect"]
        if (expect != null && expect.equals("100-continue", ignoreCase = true)) {
            rawOutput.write("HTTP/1.1 100 Continue\r\n\r\n".toByteArray(Charsets.US_ASCII))
            rawOutput.flush()
        }

        val body =
            when {
                head.isChunked -> readChunkedBody(input, maxBodyBytes)
                head.contentLength > 0 -> readExactBytes(input, head.contentLength)
                else -> ByteArray(0)
            }
        return head.headerRequest.copy(body = body)
    }

    internal fun writeResponse(
        output: OutputStream,
        response: HttpResponse,
    ) {
        val headerBuilder = StringBuilder(256)
        headerBuilder
            .append("HTTP/1.1 ")
            .append(response.statusCode)
            .append(' ')
            .append(response.reasonPhrase)
        headerBuilder.append("\r\n")

        var hasContentLength = false
        var hasConnection = false
        for ((key, value) in response.headers) {
            if (key.equals("Content-Length", ignoreCase = true)) {
                hasContentLength = true
            } else if (key.equals("Connection", ignoreCase = true)) {
                hasConnection = true
            }
            headerBuilder
                .append(key)
                .append(": ")
                .append(value)
                .append("\r\n")
        }
        if (!hasContentLength && response.statusCode != 204 && response.statusCode != 304) {
            headerBuilder.append("Content-Length: ").append(response.body.size).append("\r\n")
        }
        if (!hasConnection) {
            headerBuilder.append("Connection: close\r\n")
        }
        headerBuilder.append("\r\n")

        output.write(headerBuilder.toString().toByteArray(Charsets.US_ASCII))
        if (response.body.isNotEmpty() && response.statusCode != 204 && response.statusCode != 304) {
            output.write(response.body)
        }
        output.flush()
    }

    internal fun writeSseHandshakeHeaders(
        output: OutputStream,
        extraHeaders: Map<String, String> = emptyMap(),
    ) {
        val builder = StringBuilder(256)
        builder.append("HTTP/1.1 200 OK\r\n")
        builder.append("Content-Type: text/event-stream; charset=utf-8\r\n")
        builder.append("Cache-Control: no-cache\r\n")
        builder.append("Connection: keep-alive\r\n")
        builder.append("X-Accel-Buffering: no\r\n")
        for ((key, value) in extraHeaders) {
            builder
                .append(key)
                .append(": ")
                .append(value)
                .append("\r\n")
        }
        builder.append("\r\n")
        output.write(builder.toString().toByteArray(Charsets.US_ASCII))
        output.flush()
    }

    private fun readHeaders(input: InputStream): Map<String, String> {
        val headers = LinkedHashMap<String, String>()
        var totalBytes = 0
        var count = 0

        while (true) {
            val line =
                readLineCrlf(input, MAX_REQUEST_LINE_BYTES)
                    ?: throw HttpProtocolException(400, "Bad Request", "Unexpected EOF while reading headers")
            if (line.isEmpty()) {
                break
            }
            count++
            totalBytes += line.length + 2
            validateHeaderBudget(count, totalBytes)
            val (name, value) = parseHeaderLine(line)
            val existing = headers[name]
            headers[name] = if (existing == null) value else "$existing, $value"
        }
        return headers
    }

    private fun validateHeaderBudget(
        count: Int,
        totalBytes: Int,
    ) {
        if (count > MAX_HEADER_COUNT || totalBytes > MAX_TOTAL_HEADER_BYTES) {
            throw HttpProtocolException(431, "Request Header Fields Too Large", "HTTP headers exceed limits")
        }
    }

    private fun parseHeaderLine(line: String): Pair<String, String> {
        val colonIndex = line.indexOf(':')
        if (colonIndex <= 0) {
            throw HttpProtocolException(400, "Bad Request", "Malformed HTTP header")
        }
        val name = line.substring(0, colonIndex).trim().lowercase(Locale.ROOT)
        val value = line.substring(colonIndex + 1).trim()
        return name to value
    }

    private fun parseContentLength(
        rawValue: String,
        maxBodyBytes: Int,
    ): Int {
        val trimmed = rawValue.trim()
        if (trimmed.isEmpty() || !trimmed.all { it in '0'..'9' }) {
            throw HttpProtocolException(400, "Bad Request", "Invalid Content-Length header")
        }
        val parsed = trimmed.toLongOrNull()
        if (parsed == null || parsed > maxBodyBytes.toLong()) {
            throw HttpProtocolException(413, "Payload Too Large", "Request body exceeds $maxBodyBytes bytes")
        }
        return parsed.toInt()
    }

    private fun readChunkedBody(
        input: InputStream,
        maxBodyBytes: Int,
    ): ByteArray {
        val buffer = ByteArrayOutputStream()
        while (true) {
            val remainingBytes = (maxBodyBytes - buffer.size()).toLong()
            val chunkSize = readNextChunkSize(input, remainingBytes, maxBodyBytes)
            if (chunkSize == 0) {
                consumeTrailers(input)
                break
            }
            buffer.write(readExactBytes(input, chunkSize))
            val terminator = readLineCrlf(input, 4)
            if (terminator == null || terminator.isNotEmpty()) {
                throw HttpProtocolException(400, "Bad Request", "Missing CRLF after chunk payload")
            }
        }
        return buffer.toByteArray()
    }

    private fun readNextChunkSize(
        input: InputStream,
        remainingBytes: Long,
        maxBodyBytes: Int,
    ): Int {
        val sizeLine = readLineCrlf(input, MAX_REQUEST_LINE_BYTES)
        val hexPart = sizeLine?.substringBefore(';')?.trim()
        if (hexPart.isNullOrEmpty() || !hexPart.all { isHexDigit(it) }) {
            throw HttpProtocolException(400, "Bad Request", "Invalid chunk size '${hexPart ?: "<eof>"}'")
        }
        val parsed = hexPart.toLongOrNull(16)
        if (parsed == null || parsed > remainingBytes) {
            throw HttpProtocolException(413, "Payload Too Large", "Chunked body exceeds $maxBodyBytes bytes")
        }
        return parsed.toInt()
    }

    private fun isHexDigit(ch: Char): Boolean {
        val isDigit = ch in '0'..'9'
        val isHexAlpha = ch in 'a'..'f' || ch in 'A'..'F'
        return isDigit || isHexAlpha
    }

    private fun consumeTrailers(input: InputStream) {
        var count = 0
        var line = readLineCrlf(input, MAX_REQUEST_LINE_BYTES)
        while (!line.isNullOrEmpty()) {
            count++
            if (count > MAX_HEADER_COUNT) {
                throw HttpProtocolException(431, "Request Header Fields Too Large", "Too many chunk trailers")
            }
            line = readLineCrlf(input, MAX_REQUEST_LINE_BYTES)
        }
    }

    private fun readExactBytes(
        input: InputStream,
        count: Int,
    ): ByteArray {
        val result = ByteArray(count)
        var offset = 0
        while (offset < count) {
            val read = input.read(result, offset, count - offset)
            if (read == -1) {
                throw HttpProtocolException(400, "Bad Request", "Unexpected EOF while reading request body")
            }
            offset += read
        }
        return result
    }

    private fun readLineCrlf(
        input: InputStream,
        maxBytes: Int,
    ): String? {
        val bytes = ByteArrayOutputStream(128)
        var sawAnyByte = false
        while (true) {
            val next = input.read()
            if (next == -1) {
                return if (!sawAnyByte) null else String(bytes.toByteArray(), Charsets.ISO_8859_1)
            }
            sawAnyByte = true
            if (next == LF) {
                val raw = bytes.toByteArray()
                val length = if (raw.isNotEmpty() && raw[raw.size - 1].toInt() == CR) raw.size - 1 else raw.size
                return String(raw, 0, length, Charsets.ISO_8859_1)
            }
            if (bytes.size() >= maxBytes) {
                throw HttpProtocolException(431, "Request Header Fields Too Large", "HTTP line exceeds $maxBytes bytes")
            }
            bytes.write(next)
        }
    }

    private fun splitTarget(rawTarget: String): Pair<String, Map<String, String>> {
        val queryIdx = rawTarget.indexOf('?')
        if (queryIdx < 0) {
            return rawTarget to emptyMap()
        }
        val path = rawTarget.substring(0, queryIdx)
        val rawQuery = rawTarget.substring(queryIdx + 1)
        if (rawQuery.isEmpty()) {
            return path to emptyMap()
        }
        val params = LinkedHashMap<String, String>()
        for (pair in rawQuery.split('&')) {
            if (pair.isEmpty()) continue
            val eqIdx = pair.indexOf('=')
            val rawKey = if (eqIdx >= 0) pair.substring(0, eqIdx) else pair
            val rawVal = if (eqIdx >= 0) pair.substring(eqIdx + 1) else ""
            val key = decodeQueryComponent(rawKey)
            val value = decodeQueryComponent(rawVal)
            params[key] = value
        }
        return path to params
    }

    private fun decodeQueryComponent(raw: String): String =
        SafeCatcher.runIsolatedOrDefault(raw) {
            URLDecoder.decode(raw, Charsets.UTF_8.name())
        }
}
