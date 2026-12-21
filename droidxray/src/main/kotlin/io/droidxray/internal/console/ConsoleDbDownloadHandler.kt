package io.droidxray.internal.console

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import io.droidxray.internal.server.HttpResponse
import io.droidxray.internal.server.HttpWireCodec
import io.droidxray.internal.util.SafeCatcher
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.io.OutputStream

/**
 * Streaming HTTP handler for 1-click SQLite `.db` export (`GET /api/v1/db/download?dbName=<name>`).
 *
 * Rejects path traversal attempts before invoking [databaseFileResolver] and streams database
 * bytes in fixed 16 KB chunks so multi-megabyte databases never inflate the Android heap.
 */
internal class ConsoleDbDownloadHandler(
    private val databaseFileResolver: (String) -> File?,
) {
    internal fun streamDownload(
        queryParams: Map<String, String>,
        output: OutputStream,
    ) {
        val dbName = queryParams[PARAM_DB_NAME]?.trim()
        val resolved = resolveAndValidate(dbName)
        if (resolved.error != null) {
            writeError(output, resolved.error)
            return
        }
        val target = resolved.file!!
        val safeName = dbName!!
        val streamResult =
            SafeCatcher.runIsolated {
                FileInputStream(target).use { input ->
                    val length = target.length()
                    writeDownloadHeaders(output, safeName, length)
                    copyBounded(input, output, length)
                    output.flush()
                }
            }
        if (streamResult.isFailure) {
            SafeCatcher.runIsolated { output.flush() }
        }
    }

    private fun resolveAndValidate(dbName: String?): ValidationResult {
        if (dbName.isNullOrEmpty()) {
            return ValidationResult(error = DownloadError(400, "Bad Request", "Query parameter 'dbName' is required."))
        }
        if (!isSafeDatabaseName(dbName)) {
            return ValidationResult(error = DownloadError(403, "Forbidden", "Invalid database name '$dbName'."))
        }
        val target = SafeCatcher.runIsolatedOrNull { databaseFileResolver(dbName) }
        val error =
            when {
                target == null || !target.exists() ->
                    DownloadError(404, "Not Found", "Database '$dbName' does not exist.")
                !target.isFile ->
                    DownloadError(400, "Bad Request", "Database '$dbName' is not a regular file.")
                !target.canRead() ->
                    DownloadError(403, "Forbidden", "Database '$dbName' is not readable.")
                else -> null
            }
        return if (error != null) ValidationResult(error = error) else ValidationResult(file = target)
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

    private fun writeError(
        output: OutputStream,
        error: DownloadError,
    ) {
        val response = HttpResponse.textError(error.statusCode, error.reasonPhrase, error.message)
        SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
    }

    private fun sanitizeFilename(raw: String): String {
        val cleaned = StringBuilder(raw.length)
        for (ch in raw) {
            val forbidden = ch == '"' || ch == '\\' || ch == '/' || ch == '\r' || ch == '\n' || ch.code < 0x20
            cleaned.append(if (forbidden) '_' else ch)
        }
        val result = cleaned.toString().trim()
        return if (result.isEmpty()) "database.db" else result
    }

    private class DownloadError(
        val statusCode: Int,
        val reasonPhrase: String,
        val message: String,
    )

    private class ValidationResult(
        val file: File? = null,
        val error: DownloadError? = null,
    )

    internal companion object {
        private const val PARAM_DB_NAME: String = "dbName"
        private const val STREAM_BUFFER_BYTES: Int = 16 * 1024
        private val FORBIDDEN_NAME_CHARS: CharArray = charArrayOf('/', '\\', '"')

        internal fun isSafeDatabaseName(dbName: String): Boolean {
            if (dbName.isBlank() || dbName == "." || dbName.contains("..")) {
                return false
            }
            for (ch in dbName) {
                if (ch.code < 0x20 || ch in FORBIDDEN_NAME_CHARS) {
                    return false
                }
            }
            return true
        }

        internal fun resolveAndroidDatabaseFile(
            appContext: Context,
            dbName: String,
        ): File? {
            if (!isSafeDatabaseName(dbName)) {
                return null
            }
            val canonicalTarget =
                SafeCatcher.runIsolatedOrNull {
                    val dbRoot =
                        appContext.getDatabasePath("x").parentFile?.canonicalFile
                            ?: return@runIsolatedOrNull null
                    val target = appContext.getDatabasePath(dbName).canonicalFile
                    val rootPrefix = dbRoot.path + File.separator
                    if (!target.isFile || !target.path.startsWith(rootPrefix)) {
                        return@runIsolatedOrNull null
                    }
                    target
                } ?: return null

            SafeCatcher.runIsolated {
                SQLiteDatabase.openDatabase(canonicalTarget.path, null, SQLiteDatabase.OPEN_READWRITE).use { db ->
                    db.rawQuery("PRAGMA wal_checkpoint(PASSIVE)", null).use { cursor ->
                        cursor.moveToFirst()
                    }
                }
            }
            return canonicalTarget
        }
    }
}
