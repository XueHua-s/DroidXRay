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
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream

/**
 * Streaming HTTP handler for Web Console sandbox binary download and upload endpoints
 * (`GET /api/v1/files/download`, `POST /api/v1/files/upload`, docs/06 §1.1).
 *
 * Delegates HTTP/1.1 framing (chunked transfer decoding, `100 Continue`, and 16 KB binary
 * attachment streaming) to [HttpWireCodec] while enforcing [SandboxPathGuard] boundaries and
 * atomic temp-file commits.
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
                HttpWireCodec.writeBinaryAttachment(
                    output = output,
                    file = target,
                    downloadFileName = target.name,
                    fallbackFileName = FALLBACK_DOWNLOAD_NAME,
                )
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
                        HttpWireCodec.writeContinue(rawOutput)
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
                                HttpWireCodec.streamRequestBodyTo(
                                    input = rawBodyStream,
                                    destination = fileOut,
                                    contentLength = contentLength,
                                    isChunked = isChunked,
                                    maxBodyBytes = maxUploadBytes,
                                )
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
        private const val PARAM_ROOT: String = "root"
        private const val PARAM_PATH: String = "path"
        private const val FALLBACK_DOWNLOAD_NAME: String = "download.bin"
    }
}
