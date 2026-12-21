package io.droidxray.internal.mcp

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class McpOutputGuardTest {
    @Test
    fun `payload at or below exact 32 KB limit passes through unmodified`() {
        val guard = McpOutputGuard(McpOutputGuard.DEFAULT_MAX_BYTES)
        val exact = "a".repeat(McpOutputGuard.DEFAULT_MAX_BYTES)
        val result = guard.guard(McpToolResult.success(exact))

        assertEquals(exact, result.text)
        assertEquals(McpOutputGuard.DEFAULT_MAX_BYTES, result.text.toByteArray(Charsets.UTF_8).size)
    }

    @Test
    fun `payload exceeding 32 KB is structurally truncated with cursor and stays within cap`() {
        val guard = McpOutputGuard(McpOutputGuard.DEFAULT_MAX_BYTES)
        val oversized = "x".repeat(McpOutputGuard.DEFAULT_MAX_BYTES + 1024)
        val guarded =
            guard.guard(
                McpToolResult(
                    text = oversized,
                    isError = false,
                    nextCursor = "offset_next_1",
                    cursorFieldName = "nextBodyOffset",
                ),
            )

        val bytes = guarded.text.toByteArray(Charsets.UTF_8)
        assertTrue("Expected <= 32768 bytes, got ${bytes.size}", bytes.size <= McpOutputGuard.DEFAULT_MAX_BYTES)

        val json = JSONObject(guarded.text)
        assertTrue(json.getBoolean("truncated"))
        assertEquals(McpOutputGuard.DEFAULT_MAX_BYTES + 1024, json.getInt("originalBytes"))
        assertEquals(McpOutputGuard.DEFAULT_MAX_BYTES, json.getInt("maxBytes"))
        assertEquals("offset_next_1", json.getString("nextCursor"))
        assertEquals("offset_next_1", json.getString("nextBodyOffset"))
        assertTrue(json.getInt("nextOffset") > 0)
        assertTrue(json.getString("preview").isNotEmpty())
    }

    @Test
    fun `truncation never splits 3-byte CJK characters or 4-byte emoji surrogate pairs`() {
        val cjkInput = "中文测试数据".repeat(200)
        val emojiInput = "🚀🔥✅🧪".repeat(200)

        for (limit in listOf(300, 301, 302, 303, 512, 513, 514, 515)) {
            val guard = McpOutputGuard(limit)

            val cjkOut = guard.guardText(cjkInput)
            assertValidTruncatedUtf8(cjkOut, limit)

            val emojiOut = guard.guardText(emojiInput)
            assertValidTruncatedUtf8(emojiOut, limit)
        }
    }

    @Test
    fun `truncation respects cap even when input expands heavily under JSON escaping`() {
        val guard = McpOutputGuard(512)
        // Quotes and control chars expand 2x-6x in JSON serialization.
        val hostile = "\"\\\n\u0001".repeat(400)
        val guarded = guard.guardText(hostile)

        val utf8Bytes = guarded.toByteArray(Charsets.UTF_8)
        assertTrue("Expected <= 512 bytes, got ${utf8Bytes.size}", utf8Bytes.size <= 512)
        val json = JSONObject(guarded)
        assertTrue(json.getBoolean("truncated"))
        assertTrue(json.getString("nextCursor").startsWith("byte:"))
    }

    @Test
    fun `5 MB payload is bounded cleanly to 32 KB`() {
        val guard = McpOutputGuard(McpOutputGuard.DEFAULT_MAX_BYTES)
        val fiveMb = "A".repeat(5 * 1024 * 1024)
        val guarded = guard.guardText(fiveMb)

        val utf8Bytes = guarded.toByteArray(Charsets.UTF_8)
        assertTrue(utf8Bytes.size <= McpOutputGuard.DEFAULT_MAX_BYTES)
        val json = JSONObject(guarded)
        assertTrue(json.getBoolean("truncated"))
        assertEquals(5 * 1024 * 1024, json.getInt("originalBytes"))
    }

    private fun assertValidTruncatedUtf8(
        serialized: String,
        limit: Int,
    ) {
        val bytes = serialized.toByteArray(Charsets.UTF_8)
        assertTrue("Expected <= $limit bytes, got ${bytes.size}", bytes.size <= limit)
        val json = JSONObject(serialized)
        assertTrue(json.getBoolean("truncated"))

        val preview = json.getString("preview")
        assertFalse("Preview must not contain UTF-8 replacement char", preview.contains('\uFFFD'))
        if (preview.isNotEmpty()) {
            assertFalse("Preview must not end with lone high surrogate", Character.isHighSurrogate(preview.last()))
            assertFalse("Preview must not start with lone low surrogate", Character.isLowSurrogate(preview.first()))
        }
        // Round-trip UTF-8 must remain byte-identical (no malformed surrogates).
        assertEquals(preview, String(preview.toByteArray(Charsets.UTF_8), Charsets.UTF_8))
    }
}
