package io.droidmcp.internal.probes.network

import io.droidmcp.DroidMcpConfig
import io.droidmcp.internal.util.JsonHelpers
import org.json.JSONObject
import java.nio.charset.Charset
import java.util.Locale

/**
 * Pure HTTP capture encoding, MIME-skip classification, and SSE payload formatting helpers.
 *
 * Keeps zero `okhttp3.*` / `okio.*` imports so [OkHttpCaptureBridge] stays small and remains
 * the sole class referencing optional OkHttp/Okio bytecode.
 */
internal object NetworkCaptureCodec {
    internal const val TOPIC_NETWORK_RECORDED: String = "network_recorded"
    internal const val TOPIC_MOCK_MATCHED: String = "mock_matched"

    internal fun buildMockResponseSnapshot(
        rule: MockRule,
        contentType: String,
        config: DroidMcpConfig,
    ): NetworkResponseSnapshot {
        val maxCapture = config.maxBodyCaptureBytes.coerceAtLeast(1)
        val rawText = trimUtf8ToByteLimit(rule.responseBody, maxCapture)
        val wasTruncated = rawText.length < rule.responseBody.length
        val maskedBody =
            NetworkMasker.maskJsonBody(
                body = rawText,
                redactedJsonKeys = config.redactedJsonKeys,
                allowTruncatedJsonFallback = wasTruncated,
            )
        val maskedHeaders =
            NetworkMasker.maskHeaders(
                headers = rule.responseHeaders.entries.map { it.key to it.value },
                redactedHeaderNames = config.redactedHeaders,
            )
        val rawBodyBytes =
            rule.responseBody
                .toByteArray(Charsets.UTF_8)
                .size
                .toLong()
        return NetworkResponseSnapshot(
            statusCode = rule.statusCode,
            contentType = contentType,
            headers = maskedHeaders,
            body = maskedBody,
            bytes = rawBodyBytes,
            capturedBytes = NetworkTransaction.utf8ByteLength(maskedBody),
            bodyTruncated = wasTruncated,
            bodySkippedReason = null,
        )
    }

    internal fun buildSkippedResponseSnapshot(
        statusCode: Int?,
        contentType: String?,
        headers: Map<String, String>,
        bytes: Long,
        skipReason: String?,
    ): NetworkResponseSnapshot =
        NetworkResponseSnapshot(
            statusCode = statusCode,
            contentType = contentType,
            headers = headers,
            body = null,
            bytes = bytes,
            capturedBytes = 0,
            bodyTruncated = false,
            bodySkippedReason = skipReason,
        )

    internal class CapturedBodyInput(
        internal val rawBytes: ByteArray,
        internal val charset: Charset,
        internal val peekTruncated: Boolean,
        internal val totalBytes: Long,
    )

    internal fun buildCapturedResponseSnapshot(
        statusCode: Int,
        contentType: String?,
        maskedHeaders: Map<String, String>,
        bodyInput: CapturedBodyInput,
        config: DroidMcpConfig,
    ): NetworkResponseSnapshot {
        val maxCapture = config.maxBodyCaptureBytes.coerceAtLeast(1)
        val decoded = decodeSafely(bodyInput.rawBytes, bodyInput.charset, bodyInput.peekTruncated)
        val maskedRaw =
            NetworkMasker.maskJsonBody(
                body = decoded,
                redactedJsonKeys = config.redactedJsonKeys,
                allowTruncatedJsonFallback = bodyInput.peekTruncated,
            )
        val boundedMasked = maskedRaw?.let { trimUtf8ToByteLimit(it, maxCapture) }
        val trimmedAfterMask =
            maskedRaw != null && boundedMasked != null && boundedMasked.length < maskedRaw.length
        return NetworkResponseSnapshot(
            statusCode = statusCode,
            contentType = contentType,
            headers = maskedHeaders,
            body = boundedMasked,
            bytes = bodyInput.totalBytes,
            capturedBytes = NetworkTransaction.utf8ByteLength(boundedMasked),
            bodyTruncated = bodyInput.peekTruncated || trimmedAfterMask,
            bodySkippedReason = null,
        )
    }

    internal fun newTransaction(
        requestId: String,
        timestampMs: Long,
        durationMs: Long,
        mockRuleId: String?,
        error: String?,
        request: NetworkRequestSnapshot,
        response: NetworkResponseSnapshot,
    ): NetworkTransaction =
        NetworkTransaction(
            requestId = requestId,
            timestampMs = timestampMs,
            durationMs = durationMs,
            mocked = mockRuleId != null,
            mockRuleId = mockRuleId,
            error = error,
            request = request,
            response = response,
            estimatedSizeBytes = NetworkTransaction.estimateSizeBytes(request, response, error),
        )

    internal fun mediaOrStreamSkipReason(contentType: String?): String? {
        if (contentType.isNullOrBlank()) {
            return null
        }
        val mime = contentType.substringBefore(';').trim().lowercase(Locale.ROOT)
        return when {
            mime.startsWith("image/") -> "Binary media skipped ($mime)"
            mime.startsWith("video/") -> "Binary media skipped ($mime)"
            mime.startsWith("audio/") -> "Binary media skipped ($mime)"
            mime == "application/octet-stream" -> "Binary stream skipped ($mime)"
            mime == "application/zip" -> "Binary archive skipped ($mime)"
            mime == "application/pdf" -> "Binary document skipped ($mime)"
            mime == "text/event-stream" -> "Event stream skipped ($mime)"
            else -> null
        }
    }

    internal fun hasNoHttpBody(
        method: String,
        statusCode: Int,
    ): Boolean = method.equals("HEAD", ignoreCase = true) || statusCode == 204 || statusCode == 304

    internal fun decodeSafely(
        bytes: ByteArray,
        charset: Charset,
        truncated: Boolean,
    ): String {
        if (bytes.isEmpty()) {
            return ""
        }
        val length =
            if (truncated && charset == Charsets.UTF_8) {
                trimIncompleteUtf8Tail(bytes)
            } else {
                bytes.size
            }
        return String(bytes, 0, length, charset)
    }

    internal fun trimUtf8ToByteLimit(
        text: String,
        maxUtf8Bytes: Int,
    ): String {
        if (text.toByteArray(Charsets.UTF_8).size <= maxUtf8Bytes) {
            return text
        }
        var index = 0
        var bytesUsed = 0
        while (index < text.length) {
            val ch = text[index]
            val isPair = ch.isHighSurrogate() && (index + 1) < text.length && text[index + 1].isLowSurrogate()
            val step = if (isPair) 2 else 1
            val charBytes =
                when {
                    isPair -> 4
                    ch.code <= 0x7F -> 1
                    ch.code <= 0x7FF -> 2
                    else -> 3
                }
            if (bytesUsed + charBytes > maxUtf8Bytes) {
                break
            }
            bytesUsed += charBytes
            index += step
        }
        return text.substring(0, index)
    }

    internal fun sleepInterruptSafe(delayMs: Int) {
        if (delayMs <= 0) {
            return
        }
        try {
            Thread.sleep(delayMs.toLong())
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        }
    }

    internal fun buildMockMatchedEvent(
        rule: MockRule,
        requestId: String,
        method: String,
        url: String,
        remainingTimes: Int,
        timestampMs: Long,
    ): JSONObject =
        JsonHelpers.obj {
            put("ruleId", rule.ruleId)
            put("requestId", requestId)
            put("method", method)
            put("url", url)
            put("statusCode", rule.statusCode)
            put("remainingTimes", remainingTimes)
            put("timestampMs", timestampMs)
        }

    internal fun httpStatusMessage(code: Int): String =
        when (code) {
            200 -> "OK"
            201 -> "Created"
            204 -> "No Content"
            400 -> "Bad Request"
            401 -> "Unauthorized"
            403 -> "Forbidden"
            404 -> "Not Found"
            429 -> "Too Many Requests"
            500 -> "Internal Server Error"
            502 -> "Bad Gateway"
            503 -> "Service Unavailable"
            else -> "Mocked"
        }

    private fun trimIncompleteUtf8Tail(bytes: ByteArray): Int {
        var end = bytes.size
        var continuationCount = 0
        while (end > 0 && continuationCount < 3 && (bytes[end - 1].toInt() and 0xC0) == 0x80) {
            end -= 1
            continuationCount += 1
        }
        if (end == 0) {
            return bytes.size
        }
        val lead = bytes[end - 1].toInt() and 0xFF
        val expectedSeqLen =
            when {
                lead < 0x80 -> 1
                (lead and 0xE0) == 0xC0 -> 2
                (lead and 0xF0) == 0xE0 -> 3
                (lead and 0xF8) == 0xF0 -> 4
                else -> 1
            }
        val actualSeqLen = continuationCount + 1
        return if (actualSeqLen < expectedSeqLen) end - 1 else bytes.size
    }
}
