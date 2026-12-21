package io.droidxray.internal.startup

import android.app.Application
import android.content.Context
import android.os.Build
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.nio.charset.StandardCharsets

/**
 * Resolves the current Android process name and checks whether execution is in the main process.
 *
 * Uses [Application.getProcessName] on API 28+ and falls back to `/proc/self/cmdline` on API 23-27,
 * deliberately avoiding IPC to `ActivityManager.getRunningAppProcesses()` on the startup hot path.
 */
internal object ProcessDetector {
    private const val PROC_SELF_CMDLINE: String = "/proc/self/cmdline"
    private const val MAX_CMDLINE_BYTES: Int = 512

    fun isMainProcess(context: Context): Boolean =
        isMainProcess(
            packageName = context.packageName,
            processName = resolveProcessName(),
        )

    fun isMainProcess(
        packageName: String,
        processName: String?,
    ): Boolean = packageName.isNotEmpty() && processName != null && processName == packageName

    fun resolveProcessName(): String? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val apiName = Application.getProcessName()
            if (!apiName.isNullOrBlank()) {
                return apiName.trim()
            }
        }
        return readProcCmdline(File(PROC_SELF_CMDLINE))
    }

    internal fun readProcCmdline(cmdlineFile: File): String? =
        try {
            FileInputStream(cmdlineFile).use { stream ->
                val buffer = ByteArray(MAX_CMDLINE_BYTES)
                val bytesRead = stream.read(buffer)
                if (bytesRead <= 0) {
                    null
                } else {
                    parseProcCmdline(buffer, bytesRead)
                }
            }
        } catch (_: IOException) {
            null
        } catch (_: SecurityException) {
            null
        }

    internal fun parseProcCmdline(
        rawBytes: ByteArray,
        length: Int = rawBytes.size,
    ): String? {
        val boundedLength = length.coerceIn(0, rawBytes.size)
        if (boundedLength == 0) {
            return null
        }
        var endIndex = 0
        while (endIndex < boundedLength && rawBytes[endIndex].toInt() != 0) {
            endIndex++
        }
        if (endIndex == 0) {
            return null
        }
        val decoded = String(rawBytes, 0, endIndex, StandardCharsets.UTF_8).trim()
        return decoded.ifEmpty { null }
    }
}
