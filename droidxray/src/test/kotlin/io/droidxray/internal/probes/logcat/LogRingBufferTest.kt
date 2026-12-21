package io.droidxray.internal.probes.logcat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LogRingBufferTest {
    private fun entry(
        seq: Int,
        level: LogLevel = LogLevel.WARN,
        tag: String = "Tag",
        message: String = "msg-$seq",
    ): LogEntry =
        LogEntry(
            timestamp = "12-20 10:00:00.%03d".format(seq % 1000),
            pid = 100,
            tid = 100,
            level = level,
            tag = tag,
            message = message,
        )

    @Test
    fun `evicts oldest entries when maxEntries capacity is exceeded`() {
        val buffer = LogRingBuffer(maxEntries = 3, maxBytes = 64_000L)
        for (i in 1..5) {
            buffer.append(entry(i))
        }

        assertEquals(3, buffer.size())
        val result = buffer.query(minLevel = LogLevel.VERBOSE, limit = 10)
        assertEquals(listOf("msg-3", "msg-4", "msg-5"), result.entries.map { it.message })
    }

    @Test
    fun `evicts oldest entries when byte budget is exceeded`() {
        val buffer = LogRingBuffer(maxEntries = 100, maxBytes = 200L)
        for (i in 1..10) {
            buffer.append(entry(i, message = "x".repeat(60)))
        }

        assertTrue("Expected byte budget cap <= 200, got ${buffer.totalBytes()}", buffer.totalBytes() <= 200L)
        assertTrue("Expected at least 1 newest entry retained", buffer.size() >= 1)
        val latest = buffer.query(minLevel = LogLevel.VERBOSE, limit = 10).entries.last()
        assertEquals("x".repeat(60), latest.message)
    }

    @Test
    fun `filters by minLevel tagContains messageContains and returns latest limit in order`() {
        val buffer = LogRingBuffer(maxEntries = 20)
        buffer.append(entry(1, level = LogLevel.DEBUG, tag = "AuthRepo", message = "debug token"))
        buffer.append(entry(2, level = LogLevel.INFO, tag = "AuthRepo", message = "info token"))
        buffer.append(entry(3, level = LogLevel.WARN, tag = "AuthRepo", message = "Token refresh slow"))
        buffer.append(entry(4, level = LogLevel.ERROR, tag = "Network", message = "HTTP 401 token"))
        buffer.append(entry(5, level = LogLevel.ERROR, tag = "authrepo", message = "Token expired"))
        buffer.append(entry(6, level = LogLevel.FATAL, tag = "AuthRepo", message = "Fatal token crash"))

        val filtered =
            buffer.query(
                minLevel = LogLevel.WARN,
                tagContains = "auth",
                messageContains = "TOKEN",
                limit = 2,
            )

        assertEquals(6, filtered.bufferedCount)
        assertEquals(3, filtered.matchedCount)
        assertEquals(2, filtered.entries.size)
        assertEquals(listOf("Token expired", "Fatal token crash"), filtered.entries.map { it.message })
    }
}
