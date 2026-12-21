package io.droidxray.internal.probes.network

import io.droidxray.internal.util.JsonHelpers
import org.json.JSONObject

/**
 * Masked snapshot of an HTTP request captured by the OkHttp bridge.
 */
internal class NetworkRequestSnapshot(
    internal val method: String,
    internal val url: String,
    internal val headers: Map<String, String>,
    internal val body: String?,
    internal val bytes: Long,
    internal val bodyTruncated: Boolean,
)

/**
 * Masked snapshot of an HTTP response (or skipped/failed outcome) captured by the OkHttp bridge.
 */
internal class NetworkResponseSnapshot(
    internal val statusCode: Int?,
    internal val contentType: String?,
    internal val headers: Map<String, String>,
    internal val body: String?,
    internal val bytes: Long,
    internal val capturedBytes: Int,
    internal val bodyTruncated: Boolean,
    internal val bodySkippedReason: String?,
)

/**
 * Immutable snapshot of a captured HTTP transaction stored in [NetworkRingBuffer].
 *
 * Uses plain `internal class` types (not `data class`) to avoid synthetic bytecode overhead.
 */
internal class NetworkTransaction(
    internal val requestId: String,
    internal val timestampMs: Long,
    internal val durationMs: Long,
    internal val mockRuleId: String?,
    internal val error: String?,
    internal val request: NetworkRequestSnapshot,
    internal val response: NetworkResponseSnapshot,
    internal val fromPreviousProcess: Boolean = false,
    internal val previousPid: Int? = null,
) {
    internal val mocked: Boolean get() = mockRuleId != null
    internal val estimatedSizeBytes: Int = estimateSizeBytes(request, response, error)
    internal val method: String get() = request.method
    internal val url: String get() = request.url
    internal val statusCode: Int? get() = response.statusCode

    internal fun isErrorTransaction(): Boolean {
        val code = response.statusCode
        return (code != null && code >= 400) || error != null
    }

    internal fun toSummaryJson(): JSONObject =
        JsonHelpers.obj {
            put("requestId", requestId)
            put("timestampMs", timestampMs)
            put("method", request.method)
            put("url", request.url)
            put("statusCode", response.statusCode)
            put("durationMs", durationMs)
            put("requestBytes", request.bytes)
            put("responseBytes", response.bytes)
            put("contentType", response.contentType)
            put("mocked", mocked)
            put("mockRuleId", mockRuleId)
            put("error", error)
            put("bodySkippedReason", response.bodySkippedReason)
            put("fromPreviousProcess", fromPreviousProcess)
            put("previousPid", previousPid)
        }

    internal companion object {
        private const val BASE_METADATA_OVERHEAD_BYTES: Int = 256

        internal fun estimateSizeBytes(
            request: NetworkRequestSnapshot,
            response: NetworkResponseSnapshot,
            error: String?,
        ): Int {
            var total = BASE_METADATA_OVERHEAD_BYTES
            total += utf8ByteLength(request.url)
            total += mapUtf8Bytes(request.headers)
            total += utf8ByteLength(request.body)
            total += utf8ByteLength(response.contentType)
            total += utf8ByteLength(response.bodySkippedReason)
            total += mapUtf8Bytes(response.headers)
            total += utf8ByteLength(response.body)
            total += utf8ByteLength(error)
            return total
        }

        private fun mapUtf8Bytes(headers: Map<String, String>): Int {
            var sum = 0
            for ((key, value) in headers) {
                sum += utf8ByteLength(key) + utf8ByteLength(value) + 4
            }
            return sum
        }

        internal fun utf8ByteLength(value: String?): Int {
            if (value.isNullOrEmpty()) {
                return 0
            }
            return value.toByteArray(Charsets.UTF_8).size
        }
    }
}

/**
 * Snapshot of [NetworkRingBuffer] memory and record utilization.
 */
internal class NetworkBufferStats(
    internal val totalBuffered: Int,
    internal val bufferBytesUsed: Int,
    internal val bufferBytesMax: Int,
)

/**
 * Detail payload slice produced for `network_get_detail`, guaranteed to stay within the
 * configured MCP UTF-8 byte ceiling while exposing deterministic `nextBodyOffset` pagination.
 */
internal class NetworkDetailSlice(
    internal val json: JSONObject,
    internal val nextBodyOffset: Int?,
)

/**
 * Builds `network_get_detail` JSON payloads bounded strictly to [maxMcpResponseBytes] UTF-8 bytes.
 */
internal object NetworkDetailFormatter {
    internal const val DEFAULT_MAX_BODY_LENGTH: Int = 20_480
    internal const val MAX_BODY_LENGTH_CEILING: Int = 24_576

    private const val REQUEST_BODY_MAX_CHARS_WITH_RESPONSE: Int = 4_096
    private const val SAFETY_MARGIN_BYTES: Int = 96
    private const val MIN_RESPONSE_BUDGET_BYTES: Int = 256

    internal fun format(
        tx: NetworkTransaction,
        bodyOffset: Int,
        maxBodyLength: Int,
        maxMcpResponseBytes: Int,
    ): NetworkDetailSlice {
        val safeOffset = bodyOffset.coerceAtLeast(0)
        val safeMaxLen = maxBodyLength.coerceIn(1, MAX_BODY_LENGTH_CEILING)
        val requestPreview = sliceRequestBody(tx, safeMaxLen)

        val rawResponse = tx.response.body
        if (rawResponse == null) {
            val emptyWindow =
                ResponseWindow(
                    bodyOffset = 0,
                    returnedBodyLength = 0,
                    truncated = tx.response.bodyTruncated,
                    nextBodyOffset = null,
                    responseBody = null,
                )
            return NetworkDetailSlice(
                json = buildJson(tx, requestPreview, emptyWindow),
                nextBodyOffset = null,
            )
        }

        val probeWindow =
            ResponseWindow(
                bodyOffset = safeOffset,
                returnedBodyLength = 0,
                truncated = true,
                nextBodyOffset = Int.MAX_VALUE,
                responseBody = "",
            )
        val envelopeOverhead = buildJson(tx, requestPreview, probeWindow).toString().toByteArray(Charsets.UTF_8).size
        val byteBudget =
            (maxMcpResponseBytes - envelopeOverhead - SAFETY_MARGIN_BYTES)
                .coerceAtLeast(MIN_RESPONSE_BUDGET_BYTES)

        var endOffset = computeEndOffset(rawResponse, safeOffset, safeMaxLen, byteBudget)
        var json = buildResponseSliceJson(tx, requestPreview, rawResponse, safeOffset, endOffset)

        // Guard against any edge-case JSON serializer expansion exceeding maxMcpResponseBytes.
        while (endOffset > safeOffset && json.toString().toByteArray(Charsets.UTF_8).size > maxMcpResponseBytes) {
            val step = ((endOffset - safeOffset) / 4).coerceAtLeast(1)
            endOffset = retreatSurrogateSafe(rawResponse, safeOffset, endOffset - step)
            json = buildResponseSliceJson(tx, requestPreview, rawResponse, safeOffset, endOffset)
        }

        val nextOffset = if (endOffset < rawResponse.length) endOffset else null
        return NetworkDetailSlice(json = json, nextBodyOffset = nextOffset)
    }

    private fun buildResponseSliceJson(
        tx: NetworkTransaction,
        requestPreview: RequestBodyPreview,
        rawResponse: String,
        safeOffset: Int,
        endOffset: Int,
    ): JSONObject {
        val effectiveStart = safeOffset.coerceAtMost(rawResponse.length)
        val effectiveEnd = endOffset.coerceIn(effectiveStart, rawResponse.length)
        val chunk = rawResponse.substring(effectiveStart, effectiveEnd)
        val hasMoreCaptured = effectiveEnd < rawResponse.length
        val window =
            ResponseWindow(
                bodyOffset = effectiveStart,
                returnedBodyLength = chunk.length,
                truncated = hasMoreCaptured || tx.response.bodyTruncated,
                nextBodyOffset = if (hasMoreCaptured) effectiveEnd else null,
                responseBody = chunk,
            )
        return buildJson(tx, requestPreview, window)
    }

    private fun sliceRequestBody(
        tx: NetworkTransaction,
        maxResponseLen: Int,
    ): RequestBodyPreview {
        val raw = tx.request.body ?: return RequestBodyPreview(null, tx.request.bodyTruncated)
        val cap =
            if (tx.response.body.isNullOrEmpty()) {
                maxResponseLen
            } else {
                REQUEST_BODY_MAX_CHARS_WITH_RESPONSE
            }
        if (raw.length <= cap) {
            return RequestBodyPreview(raw, tx.request.bodyTruncated)
        }
        val end = retreatSurrogateSafe(raw, 0, cap)
        return RequestBodyPreview(raw.substring(0, end), true)
    }

    private fun computeEndOffset(
        text: String,
        startOffset: Int,
        maxChars: Int,
        maxJsonUtf8Bytes: Int,
    ): Int {
        if (startOffset >= text.length) {
            return text.length
        }
        val charLimit = minOf(text.length, startOffset + maxChars)
        var index = startOffset
        var bytesUsed = 0
        var reachedLimit = false
        while (index < charLimit && !reachedLimit) {
            val ch = text[index]
            val isPair = ch.isHighSurrogate() && (index + 1) < text.length && text[index + 1].isLowSurrogate()
            val stepChars = if (isPair) 2 else 1
            val charBytes = if (isPair) 4 else jsonEscapedUtf8Bytes(ch)
            val fitsChars = index + stepChars <= charLimit || index == startOffset
            val fitsBytes = bytesUsed + charBytes <= maxJsonUtf8Bytes || index == startOffset
            if (fitsChars && fitsBytes) {
                bytesUsed += charBytes
                index += stepChars
            } else {
                reachedLimit = true
            }
        }
        return index
    }

    private fun retreatSurrogateSafe(
        text: String,
        minOffset: Int,
        targetOffset: Int,
    ): Int {
        val clamped = targetOffset.coerceIn(minOffset, text.length)
        if (clamped > minOffset && clamped < text.length && text[clamped].isLowSurrogate()) {
            return (clamped - 1).coerceAtLeast(minOffset)
        }
        return clamped
    }

    private fun jsonEscapedUtf8Bytes(ch: Char): Int {
        val code = ch.code
        return when {
            ch == '"' || ch == '\\' || ch == '/' -> 2
            ch == '\b' || ch == '\u000C' || ch == '\n' || ch == '\r' || ch == '\t' -> 2
            code < 0x20 -> 6
            code <= 0x7F -> 1
            code <= 0x7FF -> 2
            else -> 3
        }
    }

    private fun buildJson(
        tx: NetworkTransaction,
        requestPreview: RequestBodyPreview,
        window: ResponseWindow,
    ): JSONObject =
        JsonHelpers.obj {
            put("requestId", tx.requestId)
            put("timestampMs", tx.timestampMs)
            put("method", tx.request.method)
            put("url", tx.request.url)
            put("statusCode", tx.response.statusCode)
            put("durationMs", tx.durationMs)
            put("mocked", tx.mocked)
            put("mockRuleId", tx.mockRuleId)
            put("error", tx.error)
            put("requestHeaders", headersToJson(tx.request.headers))
            put("requestBody", requestPreview.text)
            put("requestBodyTruncated", requestPreview.truncated)
            put("responseHeaders", headersToJson(tx.response.headers))
            put("contentType", tx.response.contentType)
            put("responseBytes", tx.response.bytes)
            put("capturedResponseBytes", tx.response.capturedBytes)
            put("bodyOffset", window.bodyOffset)
            put("returnedBodyLength", window.returnedBodyLength)
            put("truncated", window.truncated)
            put("nextBodyOffset", window.nextBodyOffset)
            put("bodySkippedReason", tx.response.bodySkippedReason)
            put("responseBody", window.responseBody)
            put("fromPreviousProcess", tx.fromPreviousProcess)
            put("previousPid", tx.previousPid)
        }

    private fun headersToJson(headers: Map<String, String>): JSONObject =
        JsonHelpers.obj {
            for ((name, value) in headers) {
                put(name, value)
            }
        }

    private class RequestBodyPreview(
        val text: String?,
        val truncated: Boolean,
    )

    private class ResponseWindow(
        val bodyOffset: Int,
        val returnedBodyLength: Int,
        val truncated: Boolean,
        val nextBodyOffset: Int?,
        val responseBody: String?,
    )
}
