package io.droidxray.internal.mcp

import io.droidxray.internal.util.JsonHelpers
import org.json.JSONObject

/**
 * Enforces the hard UTF-8 byte ceiling (default 32_768 B) on every MCP tool text payload.
 *
 * When a tool result exceeds [maxBytes], wraps a UTF-8/surrogate-safe prefix inside a structured
 * JSON envelope containing `truncated = true`, `nextCursor`, and `nextOffset`, using binary search
 * over UTF-16 code-point boundaries so JSON escaping overhead can never push the serialized
 * envelope past [maxBytes] and multibyte characters are never split.
 */
internal class McpOutputGuard(
    private val maxBytes: Int = DEFAULT_MAX_BYTES,
) {
    init {
        require(maxBytes >= MIN_MAX_BYTES) { "maxBytes must be >= $MIN_MAX_BYTES, got $maxBytes" }
    }

    internal fun guard(result: McpToolResult): McpToolResult {
        val rawBytes = result.text.toByteArray(Charsets.UTF_8)
        if (rawBytes.size <= maxBytes) {
            return result
        }
        val truncatedJson = buildTruncatedEnvelope(result, rawBytes.size)
        return result.copy(text = truncatedJson)
    }

    internal fun guardText(
        text: String,
        nextCursor: String? = null,
        cursorFieldName: String = McpToolResult.DEFAULT_CURSOR_FIELD,
    ): String =
        guard(
            McpToolResult(
                text = text,
                isError = false,
                nextCursor = nextCursor,
                cursorFieldName = cursorFieldName,
            ),
        ).text

    private fun buildTruncatedEnvelope(
        result: McpToolResult,
        originalBytes: Int,
    ): String {
        val source = result.text
        var low = 0
        // Each char occupies at least 1 UTF-8 byte, so prefix char count can never exceed maxBytes.
        var high = minOf(source.length, maxBytes)
        var bestSerialized: String? = null

        while (low <= high) {
            val mid = snapToCodePointBoundary(source, (low + high) ushr 1)
            val candidate = serializeEnvelope(source.substring(0, mid), originalBytes, result)
            val candidateBytes = candidate.toByteArray(Charsets.UTF_8).size
            if (candidateBytes <= maxBytes) {
                bestSerialized = candidate
                low = advanceOneCodePoint(source, mid)
            } else {
                val retreated = retreatOneCodePoint(source, mid)
                if (retreated >= mid) {
                    break
                }
                high = retreated
            }
        }

        if (bestSerialized != null) {
            return bestSerialized
        }

        val minimal =
            JsonHelpers
                .obj {
                    put("truncated", true)
                    put("originalBytes", originalBytes)
                    put("maxBytes", maxBytes)
                    put("nextCursor", result.nextCursor ?: "byte:0")
                }.toString()
        if (minimal.toByteArray(Charsets.UTF_8).size <= maxBytes) {
            return minimal
        }
        return """{"truncated":true}"""
    }

    private fun serializeEnvelope(
        preview: String,
        originalBytes: Int,
        result: McpToolResult,
    ): String {
        val returnedBytes = preview.toByteArray(Charsets.UTF_8).size
        val cursor = result.nextCursor ?: "byte:$returnedBytes"
        val envelope: JSONObject =
            JsonHelpers.obj {
                put("truncated", true)
                put("originalBytes", originalBytes)
                put("returnedBytes", returnedBytes)
                put("maxBytes", maxBytes)
                put("nextOffset", returnedBytes)
                put("nextCursor", cursor)
                if (result.cursorFieldName != McpToolResult.DEFAULT_CURSOR_FIELD) {
                    put(result.cursorFieldName, result.nextCursor ?: returnedBytes)
                }
                put(
                    "hint",
                    "Response exceeded $maxBytes-byte limit. Narrow filters or continue using nextCursor/nextOffset.",
                )
                put("preview", preview)
            }
        return envelope.toString()
    }

    private fun snapToCodePointBoundary(
        text: String,
        index: Int,
    ): Int {
        if (index <= 0 || index >= text.length) {
            return index.coerceIn(0, text.length)
        }
        return if (Character.isLowSurrogate(text[index]) && Character.isHighSurrogate(text[index - 1])) {
            index - 1
        } else {
            index
        }
    }

    private fun advanceOneCodePoint(
        text: String,
        index: Int,
    ): Int {
        if (index >= text.length) {
            return text.length + 1
        }
        return index + Character.charCount(text.codePointAt(index))
    }

    private fun retreatOneCodePoint(
        text: String,
        index: Int,
    ): Int {
        if (index <= 0) {
            return -1
        }
        val prev = index - 1
        return if (prev > 0 && Character.isLowSurrogate(text[prev]) && Character.isHighSurrogate(text[prev - 1])) {
            prev - 1
        } else {
            prev
        }
    }

    internal companion object {
        const val DEFAULT_MAX_BYTES: Int = 32_768
        const val MIN_MAX_BYTES: Int = 64
    }
}
