package io.droidxray.internal.startup

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.nio.charset.StandardCharsets

class ProcessDetectorTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    @Test
    fun `parseProcCmdline strips trailing NUL bytes and secondary args`() {
        val raw = "com.example.app\u0000--extra\u0000\u0000".toByteArray(StandardCharsets.UTF_8)
        assertEquals("com.example.app", ProcessDetector.parseProcCmdline(raw))
    }

    @Test
    fun `parseProcCmdline handles child process suffix`() {
        val raw = "com.example.app:push\u0000".toByteArray(StandardCharsets.UTF_8)
        assertEquals("com.example.app:push", ProcessDetector.parseProcCmdline(raw))
    }

    @Test
    fun `parseProcCmdline returns null for empty or NUL-leading buffers`() {
        assertNull(ProcessDetector.parseProcCmdline(ByteArray(0)))
        assertNull(ProcessDetector.parseProcCmdline(byteArrayOf(0, 0, 0)))
        assertNull(ProcessDetector.parseProcCmdline("   \u0000".toByteArray(StandardCharsets.UTF_8)))
    }

    @Test
    fun `readProcCmdline reads process name from file and handles missing file`() {
        val cmdlineFile = File(tempFolder.root, "cmdline")
        cmdlineFile.writeBytes("io.droidxray.sample\u0000\u0000".toByteArray(StandardCharsets.UTF_8))

        assertEquals("io.droidxray.sample", ProcessDetector.readProcCmdline(cmdlineFile))
        assertNull(ProcessDetector.readProcCmdline(File(tempFolder.root, "does-not-exist")))
    }

    @Test
    fun `isMainProcess matches exact package name and rejects subprocesses`() {
        assertTrue(ProcessDetector.isMainProcess("io.droidxray.sample", "io.droidxray.sample"))
        assertFalse(ProcessDetector.isMainProcess("io.droidxray.sample", "io.droidxray.sample:push"))
        assertFalse(ProcessDetector.isMainProcess("io.droidxray.sample", "io.droidxray.sample:remote"))
        assertFalse(ProcessDetector.isMainProcess("io.droidxray.sample", null))
        assertFalse(ProcessDetector.isMainProcess("", ""))
    }
}
