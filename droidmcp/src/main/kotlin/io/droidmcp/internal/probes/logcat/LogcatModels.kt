package io.droidmcp.internal.probes.logcat

import org.json.JSONObject

/**
 * Android Logcat severity levels ordered by priority.
 */
internal enum class LogLevel(
    val code: String,
    val priority: Int,
) {
    VERBOSE("V", 2),
    DEBUG("D", 3),
    INFO("I", 4),
    WARN("W", 5),
    ERROR("E", 6),
    FATAL("F", 7),
    ;

    companion object {
        fun fromLogcatCode(code: String): LogLevel? =
            when (code.uppercase()) {
                "V" -> VERBOSE
                "D" -> DEBUG
                "I" -> INFO
                "W" -> WARN
                "E" -> ERROR
                "F", "A" -> FATAL
                else -> null
            }

        fun fromQueryParam(raw: String): LogLevel? =
            when (raw.trim().uppercase()) {
                "V" -> VERBOSE
                "D" -> DEBUG
                "I" -> INFO
                "W" -> WARN
                "E" -> ERROR
                else -> null
            }
    }
}

internal data class LogEntry(
    val timestamp: String,
    val pid: Int,
    val tid: Int,
    val level: LogLevel,
    val tag: String,
    val message: String,
) {
    fun estimatedBytes(): Int = timestamp.length + tag.length + message.length + ENTRY_OVERHEAD_BYTES

    fun toJson(): JSONObject =
        JSONObject()
            .put("timestamp", timestamp)
            .put("pid", pid)
            .put("tid", tid)
            .put("level", level.code)
            .put("tag", tag)
            .put("message", message)

    private companion object {
        const val ENTRY_OVERHEAD_BYTES: Int = 48
    }
}

internal data class CrashSnapshot(
    val timestampMs: Long,
    val threadName: String,
    val exceptionClass: String,
    val message: String?,
    val stackTrace: String,
    val processName: String?,
    val pid: Int,
) {
    fun toJson(): JSONObject =
        JSONObject()
            .put("timestampMs", timestampMs)
            .put("threadName", threadName)
            .put("exceptionClass", exceptionClass)
            .put("message", message ?: JSONObject.NULL)
            .put("stackTrace", stackTrace)
            .put("processName", processName ?: JSONObject.NULL)
            .put("pid", pid)

    fun toSummaryJson(): JSONObject =
        JSONObject()
            .put("timestampMs", timestampMs)
            .put("threadName", threadName)
            .put("exceptionClass", exceptionClass)
            .put("message", message ?: JSONObject.NULL)

    companion object {
        fun fromJson(json: JSONObject): CrashSnapshot? {
            val exceptionClass = json.optString("exceptionClass", "")
            val stackTrace = json.optString("stackTrace", "")
            if (exceptionClass.isEmpty() || stackTrace.isEmpty()) {
                return null
            }
            val rawMessage = if (json.isNull("message")) null else json.optString("message", "")
            val rawProcess = if (json.isNull("processName")) null else json.optString("processName", "")
            return CrashSnapshot(
                timestampMs = json.optLong("timestampMs", 0L),
                threadName = json.optString("threadName", "unknown"),
                exceptionClass = exceptionClass,
                message = rawMessage,
                stackTrace = stackTrace,
                processName = rawProcess,
                pid = json.optInt("pid", -1),
            )
        }
    }
}

/**
 * Parses `logcat -v threadtime` (with or without year prefix) into [LogEntry].
 */
internal object LogcatLineParser {
    private val THREADTIME_REGEX: Regex =
        Regex("""^((?:\d{4}-)?\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+([VDIWEFA])\s+(.*)$""")

    fun parse(line: String): LogEntry? {
        if (line.isBlank() || line.startsWith("--------- ")) {
            return null
        }
        val match = THREADTIME_REGEX.matchEntire(line) ?: return null
        val timestamp = match.groupValues[1]
        val pid = match.groupValues[2].toIntOrNull() ?: return null
        val tid = match.groupValues[3].toIntOrNull() ?: return null
        val level = LogLevel.fromLogcatCode(match.groupValues[4]) ?: return null
        val tagAndMessage = match.groupValues[5]
        val colonIndex = tagAndMessage.indexOf(':')
        val tag: String
        val message: String
        if (colonIndex < 0) {
            tag = tagAndMessage.trim()
            message = ""
        } else {
            tag = tagAndMessage.substring(0, colonIndex).trim()
            val afterColon = tagAndMessage.substring(colonIndex + 1)
            message = if (afterColon.startsWith(" ")) afterColon.substring(1) else afterColon
        }
        return LogEntry(
            timestamp = timestamp,
            pid = pid,
            tid = tid,
            level = level,
            tag = tag,
            message = message,
        )
    }
}
