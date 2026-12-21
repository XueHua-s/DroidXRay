package io.droidxray.internal.server

import io.droidxray.internal.util.SafeCatcher
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.URLDecoder
import java.util.Locale

/**
 * Single source of truth for zero-dependency HTTP/1.1 wire framing:
 * - Request head/body parsing (buffered and constant-memory streaming)
 * - `Content-Length`, `Transfer-Encoding: chunked`, and `Expect: 100-continue`
 * - Bounded header/body limits (`413` / `431`)
 * - Standard responses, SSE handshake framing, and 16 KB chunked binary attachment downloads.
 */
internal object HttpWireCodec {
    private const val MAX_REQUEST_LINE_BYTES: Int = 8_192
    private const val MAX_HEADER_COUNT: Int = 100
    private const val MAX_TOTAL_HEADER_BYTES: Int = 32_768
    private const val STREAM_BUFFER_BYTES: Int = 16 * 1024
    internal const val DEFAULT_MAX_BODY_BYTES: Int = 2 * 1024 * 1024
    internal const val FILE_UPLOAD_MAX_BODY_BYTES: Int = 32 * 1024 * 1024
    private const val CR: Int = '\r'.code
    private const val LF: Int = '\n'.code
    private val CONTINUE_RESPONSE_BYTES: ByteArray = "HTTP/1.1 100 Continue\r\n\r\n".toByteArray(Charsets.US_ASCII)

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
     * Parses the request line and headers and enforces `Content-Length <= maxBodyBytes` BEFORE
     * emitting `100 Continue` or reading body bytes, enabling [SecurityGuard] and payload-size
     * checks to reject requests without pulling untrusted bodies off the socket.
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
            writeContinue(rawOutput)
        }

        val body =
            when {
                head.isChunked -> {
                    val out = ByteArrayOutputStream()
                    copyChunkedBodyTo(input, out, maxBodyBytes.toLong())
                    out.toByteArray()
                }
                head.contentLength > 0 -> {
                    val out = ByteArrayOutputStream(head.contentLength)
                    copyFixedBodyTo(input, out, head.contentLength.toLong())
                    out.toByteArray()
                }
                else -> ByteArray(0)
            }
        return head.headerRequest.copy(body = body)
    }

    /**
     * Streams a fixed-length or `Transfer-Encoding: chunked` request body directly into
     * [destination] using a constant 16 KB buffer so multi-megabyte uploads never inflate heap.
     */
    internal fun streamRequestBodyTo(
        input: InputStream,
        destination: OutputStream,
        contentLength: Long,
        isChunked: Boolean,
        maxBodyBytes: Long,
    ): Long =
        if (isChunked) {
            copyChunkedBodyTo(input, destination, maxBodyBytes)
        } else {
            if (contentLength > maxBodyBytes) {
                throw HttpProtocolException(413, "Payload Too Large", "Request body exceeds $maxBodyBytes bytes")
            }
            copyFixedBodyTo(input, destination, contentLength)
        }

    internal fun writeContinue(output: OutputStream) {
        output.write(CONTINUE_RESPONSE_BYTES)
        output.flush()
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

    /**
     * Streams [file] as an `application/octet-stream` HTTP attachment in constant 16 KB chunks so
     * multi-megabyte `.db` or sandbox binary exports never allocate whole-file byte arrays on heap.
     */
    internal fun writeBinaryAttachment(
        output: OutputStream,
        file: File,
        downloadFileName: String,
        fallbackFileName: String,
    ) {
        FileInputStream(file).use { input ->
            val length = file.length()
            val safeName = sanitizeAttachmentFilename(downloadFileName, fallbackFileName)
            val headers =
                StringBuilder(256)
                    .append("HTTP/1.1 200 OK\r\n")
                    .append("Content-Type: application/octet-stream\r\n")
                    .append("Content-Length: ")
                    .append(length)
                    .append("\r\n")
                    .append("Content-Disposition: attachment; filename=\"")
                    .append(safeName)
                    .append("\"\r\n")
                    .append("Cache-Control: no-store\r\n")
                    .append("Connection: close\r\n\r\n")
                    .toString()
            output.write(headers.toByteArray(Charsets.US_ASCII))

            val buffer = ByteArray(STREAM_BUFFER_BYTES)
            var remaining = length
            while (remaining > 0L) {
                val toRead = remaining.coerceAtMost(buffer.size.toLong()).toInt()
                val read = input.read(buffer, 0, toRead)
                if (read == -1) {
                    break
                }
                output.write(buffer, 0, read)
                remaining -= read.toLong()
            }
            output.flush()
        }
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
            if (count > MAX_HEADER_COUNT || totalBytes > MAX_TOTAL_HEADER_BYTES) {
                throw HttpProtocolException(431, "Request Header Fields Too Large", "HTTP headers exceed limits")
            }
            val (name, value) = parseHeaderLine(line)
            val existing = headers[name]
            headers[name] = if (existing == null) value else "$existing, $value"
        }
        return headers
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

    private fun copyChunkedBodyTo(
        input: InputStream,
        destination: OutputStream,
        maxBodyBytes: Long,
    ): Long {
        val buffer = ByteArray(STREAM_BUFFER_BYTES)
        var totalWritten = 0L
        while (true) {
            val remainingBytes = maxBodyBytes - totalWritten
            val chunkSize = readNextChunkSize(input, remainingBytes, maxBodyBytes)
            if (chunkSize == 0L) {
                consumeTrailers(input)
                break
            }
            copyFixedBodyTo(input, destination, chunkSize, buffer)
            totalWritten += chunkSize
            val terminator = readLineCrlf(input, 4)
            if (terminator == null || terminator.isNotEmpty()) {
                throw HttpProtocolException(400, "Bad Request", "Missing CRLF after chunk payload")
            }
        }
        return totalWritten
    }

    private fun copyFixedBodyTo(
        input: InputStream,
        destination: OutputStream,
        contentLength: Long,
        sharedBuffer: ByteArray? = null,
    ): Long {
        if (contentLength <= 0L) {
            return 0L
        }
        val buffer = sharedBuffer ?: ByteArray(contentLength.coerceAtMost(STREAM_BUFFER_BYTES.toLong()).toInt())
        var remaining = contentLength
        var written = 0L
        while (remaining > 0L) {
            val toRead = remaining.coerceAtMost(buffer.size.toLong()).toInt()
            val read = input.read(buffer, 0, toRead)
            if (read == -1) {
                throw HttpProtocolException(400, "Bad Request", "Unexpected EOF while reading request body")
            }
            destination.write(buffer, 0, read)
            remaining -= read.toLong()
            written += read.toLong()
        }
        return written
    }

    private fun readNextChunkSize(
        input: InputStream,
        remainingBytes: Long,
        maxBodyBytes: Long,
    ): Long {
        val sizeLine = readLineCrlf(input, MAX_REQUEST_LINE_BYTES)
        val hexPart = sizeLine?.substringBefore(';')?.trim()
        val validHex =
            !hexPart.isNullOrEmpty() && hexPart.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }
        if (!validHex) {
            throw HttpProtocolException(400, "Bad Request", "Invalid chunk size '${hexPart ?: "<eof>"}'")
        }
        val parsed = hexPart!!.toLongOrNull(16)
        if (parsed == null || parsed > remainingBytes) {
            throw HttpProtocolException(413, "Payload Too Large", "Chunked body exceeds $maxBodyBytes bytes")
        }
        return parsed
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
            params[decodeQueryComponent(rawKey)] = decodeQueryComponent(rawVal)
        }
        return path to params
    }

    private fun decodeQueryComponent(raw: String): String =
        SafeCatcher.runIsolatedOrDefault(raw) {
            URLDecoder.decode(raw, Charsets.UTF_8.name())
        }

    private fun sanitizeAttachmentFilename(
        raw: String,
        fallback: String,
    ): String {
        val cleaned = StringBuilder(raw.length)
        for (ch in raw) {
            val forbidden = ch == '"' || ch == '\\' || ch == '/' || ch == '\r' || ch == '\n' || ch.code < 0x20
            cleaned.append(if (forbidden) '_' else ch)
        }
        val result = cleaned.toString().trim()
        return if (result.isEmpty()) fallback else result
    }
}
