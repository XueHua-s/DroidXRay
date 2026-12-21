package io.droidxray.internal.probes.logcat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class LogcatLineParserTest {
    @Test
    fun `parses standard threadtime line preserving colons in message`() {
        val line = "12-20 20:15:01.234 24918 24999 E AuthRepo : HTTP 401: token expired"
        val entry = LogcatLineParser.parse(line)

        assertNotNull(entry)
        assertEquals("12-20 20:15:01.234", entry!!.timestamp)
        assertEquals(24918, entry.pid)
        assertEquals(24999, entry.tid)
        assertEquals(LogLevel.ERROR, entry.level)
        assertEquals("AuthRepo", entry.tag)
        assertEquals("HTTP 401: token expired", entry.message)
    }

    @Test
    fun `parses year-prefixed threadtime line and empty message`() {
        val line = "2026-12-20 08:00:00.001   101   202 W My Tag  :"
        val entry = LogcatLineParser.parse(line)

        assertNotNull(entry)
        assertEquals("2026-12-20 08:00:00.001", entry!!.timestamp)
        assertEquals(101, entry.pid)
        assertEquals(202, entry.tid)
        assertEquals(LogLevel.WARN, entry.level)
        assertEquals("My Tag", entry.tag)
        assertEquals("", entry.message)
    }

    @Test
    fun `parses fatal and assert levels as FATAL`() {
        val fatal = LogcatLineParser.parse("12-20 01:02:03.456 42 42 F AndroidRuntime: crash")
        val assertEntry = LogcatLineParser.parse("12-20 01:02:03.456 42 42 A StrictMode: violation")

        assertEquals(LogLevel.FATAL, fatal?.level)
        assertEquals(LogLevel.FATAL, assertEntry?.level)
    }

    @Test
    fun `ignores logcat header and malformed lines`() {
        assertNull(LogcatLineParser.parse("--------- beginning of main"))
        assertNull(LogcatLineParser.parse("--------- beginning of system"))
        assertNull(LogcatLineParser.parse(""))
        assertNull(LogcatLineParser.parse("   "))
        assertNull(LogcatLineParser.parse("not a valid logcat line"))
    }
}
