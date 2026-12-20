package io.droidmcp.internal.probes.logcat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class LogcatReaderTest {
    private class ScriptedSource(
        private val lines: List<String>,
    ) : LogcatLineSource {
        private var index: Int = 0
        var closed: Boolean = false

        override fun readLine(): String? = if (index < lines.size) lines[index++] else null

        override fun close() {
            closed = true
        }
    }

    @Test
    fun `filters lines strictly to target PID and invokes error callback`() {
        val ringBuffer = LogRingBuffer(maxEntries = 50)
        val errorEntries = mutableListOf<LogEntry>()
        val finishedLatch = CountDownLatch(1)
        val source =
            ScriptedSource(
                listOf(
                    "--------- beginning of main",
                    "12-20 10:00:00.001 9999 9999 E OtherApp: should be filtered out",
                    "12-20 10:00:00.002 1234 1234 I MyApp: startup info",
                    "12-20 10:00:00.003 1234 1235 E MyApp: login 401 failure",
                    "malformed line",
                    "12-20 10:00:00.004 1234 1236 W MyApp: retry scheduled",
                ),
            )

        val reader =
            LogcatReader(
                targetPid = 1234,
                ringBuffer = ringBuffer,
                sourceFactory = {
                    object : LogcatLineSource {
                        override fun readLine(): String? {
                            val line = source.readLine()
                            if (line == null) {
                                finishedLatch.countDown()
                            }
                            return line
                        }

                        override fun close() {
                            source.close()
                        }
                    }
                },
                onErrorEntry = { errorEntries.add(it) },
            )

        reader.start()
        assertTrue("Reader should finish scripted input", finishedLatch.await(2, TimeUnit.SECONDS))
        // Wait briefly for thread finally block to close the source.
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(1)
        while (!source.closed && System.nanoTime() < deadline) {
            Thread.sleep(5)
        }
        reader.stop()

        val result = ringBuffer.query(minLevel = LogLevel.VERBOSE, limit = 10)
        assertEquals(3, result.entries.size)
        assertTrue(result.entries.all { it.pid == 1234 })
        assertEquals(listOf("startup info", "login 401 failure", "retry scheduled"), result.entries.map { it.message })
        assertEquals(1, errorEntries.size)
        assertEquals("login 401 failure", errorEntries.first().message)
        assertTrue(source.closed)
        assertFalse(reader.isRunning())
    }

    @Test
    fun `builds --pid command on API 24+ and omits --pid on API 23`() {
        val api24Cmd = LogcatReader.buildLogcatCommand(pid = 4321, sdkInt = 24)
        val api23Cmd = LogcatReader.buildLogcatCommand(pid = 4321, sdkInt = 23)

        assertTrue(api24Cmd.contains("--pid=4321"))
        assertFalse(api23Cmd.contains("--pid=4321"))
    }
}
