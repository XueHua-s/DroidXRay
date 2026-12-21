package io.droidxray.internal.console

import io.droidxray.internal.probes.files.SandboxFileIo
import io.droidxray.internal.probes.files.SandboxPathGuard
import io.droidxray.internal.probes.files.SandboxPathResult
import io.droidxray.internal.probes.files.SandboxRootsProvider
import io.droidxray.internal.server.HttpProtocolException
import io.droidxray.internal.server.HttpResponse
import io.droidxray.internal.server.HttpWireCodec
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream

/**
 * Streaming HTTP handler for Web Console sandbox binary download and upload endpoints
 * (`GET /api/v1/files/download`, `POST /api/v1/files/upload`, docs/06 §1.1).
 *
 * Uses constant 16 KB buffers so multi-megabyte `.db` downloads and 32 MB uploads never inflate
 * the Android app heap.
 */
internal class ConsoleFilesHttpHandler(
    private val rootsProvider: SandboxRootsProvider,
    private val maxUploadBytes: Long = MAX_UPLOAD_BYTES,
) {
    internal fun streamDownload(
        queryParams: Map<String, String>,
        output: OutputStream,
    ) {
        val root = queryParams[PARAM_ROOT]
        val path = queryParams[PARAM_PATH]
        if (root.isNullOrBlank() || path.isNullOrBlank()) {
            writeJsonError(output, 400, "Bad Request", "Query parameters 'root' and 'path' are required.")
            return
        }

        val resolved =
            when (val guard = SandboxPathGuard.resolveForRead(rootsProvider, root, path)) {
                is SandboxPathResult.Denied -> {
                    writeJsonError(output, guard.httpStatus, reasonForStatus(guard.httpStatus), guard.message)
                    return
                }
                is SandboxPathResult.Allowed -> guard
            }

        val target = resolved.targetCanonical
        val preflightError = validateDownloadTarget(target, resolved.normalizedRelativePath)
        if (preflightError != null) {
            writeJsonError(output, preflightError.statusCode, preflightError.reasonPhrase, preflightError.message)
            return
        }

        val streamResult =
            SafeCatcher.runIsolated {
                FileInputStream(target).use { input ->
                    val length = target.length()
                    writeDownloadHeaders(output, target.name, length)
                    copyBounded(input, output, length)
                    output.flush()
                }
            }
        if (streamResult.isFailure) {
            SafeCatcher.runIsolated { output.flush() }
        }
    }

    internal fun streamUpload(
        queryParams: Map<String, String>,
        contentLength: Long,
        isChunked: Boolean,
        rawBodyStream: InputStream,
        rawOutput: OutputStream,
        expect100Continue: Boolean = false,
    ) {
        val preflight = validateUploadPreflight(queryParams, contentLength, isChunked)
        if (preflight is UploadPreflight.Rejected) {
            writeJsonError(rawOutput, preflight.statusCode, preflight.reasonPhrase, preflight.message)
            return
        }
        val resolved = (preflight as UploadPreflight.Ready).resolved
        val parentDir = resolved.targetCanonical.parentFile
        val parentReady =
            parentDir != null &&
                SafeCatcher
                    .runIsolated {
                        SandboxFileIo.ensureParentInsideSandbox(resolved.rootCanonical, parentDir)
                        true
                    }.getOrDefault(false)
        if (!parentReady) {
            writeJsonError(rawOutput, 403, "Forbidden", "Unable to prepare parent directory inside sandbox.")
            return
        }

        if (expect100Continue) {
            val continued =
                SafeCatcher
                    .runIsolated {
                        rawOutput.write(CONTINUE_RESPONSE_BYTES)
                        rawOutput.flush()
                        true
                    }.getOrDefault(false)
            if (!continued) {
                return
            }
        }

        executeStreamingUpload(resolved, parentDir!!, contentLength, isChunked, rawBodyStream, rawOutput)
    }

    private fun validateUploadPreflight(
        queryParams: Map<String, String>,
        contentLength: Long,
        isChunked: Boolean,
    ): UploadPreflight {
        val root = queryParams[PARAM_ROOT]
        val path = queryParams[PARAM_PATH]
        if (root.isNullOrBlank() || path.isNullOrBlank()) {
            return UploadPreflight.Rejected(400, "Bad Request", "Query parameters 'root' and 'path' are required.")
        }
        val guard = SandboxPathGuard.resolveForWriteOrDelete(rootsProvider, root, path)
        if (guard is SandboxPathResult.Denied) {
            return UploadPreflight.Rejected(guard.httpStatus, reasonForStatus(guard.httpStatus), guard.message)
        }
        val resolved = guard as SandboxPathResult.Allowed
        return when {
            !isChunked && contentLength < 0L ->
                UploadPreflight.Rejected(400, "Bad Request", "Invalid Content-Length value.")
            !isChunked && contentLength > maxUploadBytes ->
                UploadPreflight.Rejected(
                    413,
                    "Payload Too Large",
                    "Upload size ($contentLength bytes) exceeds maximum limit of $maxUploadBytes bytes.",
                )
            resolved.targetCanonical.exists() && resolved.targetCanonical.isDirectory ->
                UploadPreflight.Rejected(
                    400,
                    "Bad Request",
                    "Cannot upload over existing directory '${resolved.normalizedRelativePath}'.",
                )
            else -> UploadPreflight.Ready(resolved)
        }
    }

    private fun executeStreamingUpload(
        resolved: SandboxPathResult.Allowed,
        parentDir: File,
        contentLength: Long,
        isChunked: Boolean,
        rawBodyStream: InputStream,
        rawOutput: OutputStream,
    ) {
        val tempFile =
            SafeCatcher
                .runIsolated { File.createTempFile(".droidxray-upload-", ".tmp", parentDir) }
                .getOrElse { err ->
                    val message = "Failed to create temp file: ${err.message}"
                    writeJsonError(rawOutput, 500, "Internal Server Error", message)
                    return
                }

        var committed = false
        try {
            val writtenBytes =
                SafeCatcher
                    .runIsolated {
                        FileOutputStream(tempFile).use { fileOut ->
                            val written =
                                if (isChunked) {
                                    streamChunkedBodyToFile(rawBodyStream, fileOut)
                                } else {
                                    streamFixedBodyToFile(rawBodyStream, fileOut, contentLength)
                                }
                            fileOut.flush()
                            written
                        }
                    }.getOrElse { err ->
                        handleUploadStreamError(rawOutput, err)
                        return
                    }

            val moved = SafeCatcher.runIsolated { SandboxFileIo.commitTempFile(tempFile, resolved.targetCanonical) }
            if (moved.isFailure) {
                val msg = moved.exceptionOrNull()?.message ?: "Failed to finalize uploaded file"
                writeJsonError(rawOutput, 500, "Internal Server Error", msg)
                return
            }
            committed = true
            writeUploadSuccess(rawOutput, resolved, writtenBytes)
        } finally {
            if (!committed && tempFile.exists()) {
                SafeCatcher.runIsolated { tempFile.delete() }
            }
        }
    }

    private fun streamFixedBodyToFile(
        input: InputStream,
        fileOut: OutputStream,
        contentLength: Long,
        buffer: ByteArray = ByteArray(STREAM_BUFFER_BYTES),
    ): Long {
        var remaining = contentLength
        var written = 0L
        while (remaining > 0L) {
            val toRead = remaining.coerceAtMost(buffer.size.toLong()).toInt()
            val read = input.read(buffer, 0, toRead)
            if (read == -1) {
                throw HttpProtocolException(400, "Bad Request", "Unexpected EOF while streaming upload body")
            }
            fileOut.write(buffer, 0, read)
            remaining -= read.toLong()
            written += read.toLong()
        }
        return written
    }

    private fun streamChunkedBodyToFile(
        input: InputStream,
        fileOut: OutputStream,
    ): Long {
        val buffer = ByteArray(STREAM_BUFFER_BYTES)
        var totalWritten = 0L
        while (true) {
            val chunkSize = readNextChunkSize(input, maxUploadBytes - totalWritten)
            if (chunkSize == 0L) {
                consumeChunkTrailers(input)
                break
            }
            streamFixedBodyToFile(input, fileOut, chunkSize, buffer)
            totalWritten += chunkSize
            val terminator = readLineCrlf(input, MAX_CHUNK_LINE_BYTES)
            if (terminator == null || terminator.isNotEmpty()) {
                throw HttpProtocolException(400, "Bad Request", "Missing CRLF after chunk payload")
            }
        }
        return totalWritten
    }

    private fun readNextChunkSize(
        input: InputStream,
        remainingBudget: Long,
    ): Long {
        val line = readLineCrlf(input, MAX_CHUNK_LINE_BYTES)
        val hexPart = line?.substringBefore(';')?.trim()
        val validHex = !hexPart.isNullOrEmpty() && hexPart.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }
        if (!validHex) {
            throw HttpProtocolException(400, "Bad Request", "Invalid chunk size '${hexPart ?: "<eof>"}'")
        }
        val parsed = hexPart!!.toLongOrNull(16)
        if (parsed == null || parsed > remainingBudget) {
            throw HttpProtocolException(
                413,
                "Payload Too Large",
                "Chunked upload exceeds maximum limit of $maxUploadBytes bytes.",
            )
        }
        return parsed
    }

    private fun consumeChunkTrailers(input: InputStream) {
        var count = 0
        var line = readLineCrlf(input, MAX_CHUNK_LINE_BYTES)
        while (!line.isNullOrEmpty()) {
            count++
            if (count > MAX_TRAILER_LINES) {
                throw HttpProtocolException(431, "Request Header Fields Too Large", "Too many chunk trailers")
            }
            line = readLineCrlf(input, MAX_CHUNK_LINE_BYTES)
        }
    }

    private fun readLineCrlf(
        input: InputStream,
        maxBytes: Int,
    ): String? {
        val bytes = ByteArrayOutputStream(64)
        var sawAny = false
        while (true) {
            val next = input.read()
            if (next == -1) {
                return if (!sawAny) null else String(bytes.toByteArray(), Charsets.ISO_8859_1)
            }
            sawAny = true
            if (next == LF) {
                val raw = bytes.toByteArray()
                val len = if (raw.isNotEmpty() && raw[raw.size - 1].toInt() == CR) raw.size - 1 else raw.size
                return String(raw, 0, len, Charsets.ISO_8859_1)
            }
            if (bytes.size() >= maxBytes) {
                throw HttpProtocolException(400, "Bad Request", "Chunk framing line exceeds limit")
            }
            bytes.write(next)
        }
    }

    private fun validateDownloadTarget(
        target: File,
        normalizedPath: String,
    ): UploadPreflight.Rejected? =
        when {
            !target.exists() ->
                UploadPreflight.Rejected(404, "Not Found", "File '$normalizedPath' does not exist.")
            target.isDirectory ->
                UploadPreflight.Rejected(400, "Bad Request", "Cannot download directory '$normalizedPath'.")
            !target.canRead() ->
                UploadPreflight.Rejected(403, "Forbidden", "File '$normalizedPath' is not readable.")
            else -> null
        }

    private fun writeDownloadHeaders(
        output: OutputStream,
        rawFileName: String,
        contentLength: Long,
    ) {
        val safeName = sanitizeFilename(rawFileName)
        val headers =
            StringBuilder(256)
                .append("HTTP/1.1 200 OK\r\n")
                .append("Content-Type: application/octet-stream\r\n")
                .append("Content-Length: ")
                .append(contentLength)
                .append("\r\n")
                .append("Content-Disposition: attachment; filename=\"")
                .append(safeName)
                .append("\"\r\n")
                .append("Cache-Control: no-store\r\n")
                .append("Connection: close\r\n\r\n")
                .toString()
        output.write(headers.toByteArray(Charsets.US_ASCII))
    }

    private fun copyBounded(
        input: InputStream,
        output: OutputStream,
        maxBytes: Long,
    ) {
        val buffer = ByteArray(STREAM_BUFFER_BYTES)
        var remaining = maxBytes
        while (remaining > 0L) {
            val toRead = remaining.coerceAtMost(buffer.size.toLong()).toInt()
            val read = input.read(buffer, 0, toRead)
            if (read == -1) {
                break
            }
            output.write(buffer, 0, read)
            remaining -= read.toLong()
        }
    }

    private fun handleUploadStreamError(
        rawOutput: OutputStream,
        err: Throwable,
    ) {
        if (err is HttpProtocolException) {
            writeJsonError(rawOutput, err.statusCode, err.reasonPhrase, err.message ?: err.reasonPhrase)
        } else {
            writeJsonError(rawOutput, 500, "Internal Server Error", err.message ?: "Upload I/O failure")
        }
    }

    private fun writeUploadSuccess(
        output: OutputStream,
        resolved: SandboxPathResult.Allowed,
        sizeBytes: Long,
    ) {
        val body =
            JsonHelpers
                .obj {
                    put("root", resolved.rootName)
                    put("relativePath", resolved.normalizedRelativePath)
                    put("sizeBytes", sizeBytes)
                    put("success", true)
                }.toString()
        SafeCatcher.runIsolated {
            HttpWireCodec.writeResponse(output, HttpResponse.json(bodyJson = body))
        }
    }

    private fun writeJsonError(
        output: OutputStream,
        statusCode: Int,
        reasonPhrase: String,
        message: String,
    ) {
        val response = HttpResponse.textError(statusCode, reasonPhrase, message)
        SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
    }

    private fun sanitizeFilename(raw: String): String {
        val cleaned = StringBuilder(raw.length)
        for (ch in raw) {
            val forbidden = ch == '"' || ch == '\\' || ch == '/' || ch == '\r' || ch == '\n' || ch.code < 0x20
            cleaned.append(if (forbidden) '_' else ch)
        }
        val result = cleaned.toString().trim()
        return if (result.isEmpty()) "download.bin" else result
    }

    private fun reasonForStatus(statusCode: Int): String =
        when (statusCode) {
            400 -> "Bad Request"
            403 -> "Forbidden"
            404 -> "Not Found"
            413 -> "Payload Too Large"
            else -> "Error"
        }

    private sealed class UploadPreflight {
        class Ready(
            val resolved: SandboxPathResult.Allowed,
        ) : UploadPreflight()

        class Rejected(
            val statusCode: Int,
            val reasonPhrase: String,
            val message: String,
        ) : UploadPreflight()
    }

    companion object {
        const val MAX_UPLOAD_BYTES: Long = 32L * 1024L * 1024L
        private const val STREAM_BUFFER_BYTES: Int = 16 * 1024
        private const val MAX_CHUNK_LINE_BYTES: Int = 2_048
        private const val MAX_TRAILER_LINES: Int = 64
        private const val PARAM_ROOT: String = "root"
        private const val PARAM_PATH: String = "path"
        private const val CR: Int = '\r'.code
        private const val LF: Int = '\n'.code
        private val CONTINUE_RESPONSE_BYTES: ByteArray = "HTTP/1.1 100 Continue\r\n\r\n".toByteArray(Charsets.US_ASCII)
    }
}
