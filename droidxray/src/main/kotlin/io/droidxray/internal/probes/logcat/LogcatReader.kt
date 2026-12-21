package io.droidxray.internal.probes.logcat

import android.os.Build
import android.os.Process
import io.droidxray.internal.util.SafeCatcher
import java.io.BufferedReader
import java.io.Closeable
import java.io.IOException
import java.io.InputStream
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

/**
 * Abstract line stream for reading Logcat output, enabling deterministic JVM tests without
 * spawning a real `/system/bin/logcat` subprocess.
 */
internal interface LogcatLineSource : Closeable {
    fun readLine(): String?
}

/**
 * Streams single-PID Logcat output on a dedicated low-priority daemon thread into [LogRingBuffer].
 *
 * Uses a dedicated daemon thread instead of occupying one of the 4 RPC worker threads because
 * reading `logcat` stdout is a long-lived blocking loop.
 */
internal class LogcatReader(
    private val targetPid: Int,
    private val ringBuffer: LogRingBuffer,
    private val sourceFactory: (pid: Int) -> LogcatLineSource? = DEFAULT_SOURCE_FACTORY,
    private val onErrorEntry: ((LogEntry) -> Unit)? = null,
) {
    private val running = AtomicBoolean(false)
    private val sessionGen = AtomicLong(0L)
    private val activeSource = AtomicReference<LogcatLineSource?>(null)
    private val readerThread = AtomicReference<Thread?>(null)

    fun start() {
        if (!running.compareAndSet(false, true)) {
            return
        }
        val myGen = sessionGen.incrementAndGet()
        val thread =
            Thread(
                { runReadLoop(myGen) },
                "DroidXRay-Logcat",
            ).apply {
                isDaemon = true
                priority = Thread.MIN_PRIORITY
            }
        readerThread.set(thread)
        thread.start()
    }

    fun stop() {
        sessionGen.incrementAndGet()
        running.set(false)
        closeQuietly(activeSource.getAndSet(null))
        readerThread.getAndSet(null)?.interrupt()
    }

    fun isRunning(): Boolean = running.get()

    private fun consumeFromSource(
        source: LogcatLineSource,
        myGen: Long,
    ) {
        if (sessionGen.get() != myGen) {
            closeQuietly(source)
            return
        }
        activeSource.set(source)
        try {
            while (running.get() && sessionGen.get() == myGen && !Thread.currentThread().isInterrupted) {
                val line = source.readLine() ?: break
                handleLine(line)
            }
        } finally {
            if (activeSource.compareAndSet(source, null)) {
                closeQuietly(source)
            }
        }
    }

    private fun handleLine(line: String) {
        val entry = LogcatLineParser.parse(line) ?: return
        if (entry.pid != targetPid) {
            return
        }
        ringBuffer.append(entry)
        if (entry.level.priority >= LogLevel.ERROR.priority) {
            SafeCatcher.runIsolated {
                onErrorEntry?.invoke(entry)
            }
        }
    }

    private fun runReadLoop(myGen: Long) {
        try {
            val source = sourceFactory(targetPid) ?: return
            consumeFromSource(source, myGen)
        } catch (_: IOException) {
            // Expected when the subprocess stream closes during stop().
        } catch (_: SecurityException) {
            // Restricted environments without logcat execution permission degrade cleanly.
        } finally {
            if (sessionGen.get() == myGen) {
                running.set(false)
            }
        }
    }

    private fun closeQuietly(closeable: Closeable?) {
        if (closeable == null) {
            return
        }
        SafeCatcher.runIsolated { closeable.close() }
    }

    /**
     * Destroys the subprocess and closes its raw stdout [InputStream] directly on [close] without
     * touching [BufferedReader.close], preventing monitor deadlock against a blocked `readLine()`.
     */
    private class ProcessLogcatSource(
        private val process: java.lang.Process,
    ) : LogcatLineSource {
        private val rawStream: InputStream = process.inputStream
        private val reader = BufferedReader(InputStreamReader(rawStream, StandardCharsets.UTF_8))

        override fun readLine(): String? = reader.readLine()

        override fun close() {
            try {
                process.destroy()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && process.isAlive) {
                    process.destroyForcibly()
                }
            } finally {
                SafeCatcher.runIsolated { rawStream.close() }
            }
        }
    }

    companion object {
        private const val INITIAL_TAIL_LINES: String = "200"
        internal val DEFAULT_SOURCE_FACTORY: (Int) -> LogcatLineSource? = ::openSystemLogcat

        internal fun buildLogcatCommand(
            pid: Int,
            sdkInt: Int,
        ): List<String> =
            if (sdkInt >= Build.VERSION_CODES.N) {
                listOf("logcat", "-v", "threadtime", "--pid=$pid", "-T", INITIAL_TAIL_LINES)
            } else {
                listOf("logcat", "-v", "threadtime", "-T", INITIAL_TAIL_LINES)
            }

        private fun openSystemLogcat(pid: Int): LogcatLineSource? {
            val sdkInt = Build.VERSION.SDK_INT
            val command = buildLogcatCommand(pid = pid, sdkInt = sdkInt)
            return SafeCatcher.runIsolatedOrNull {
                Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
                val process = ProcessBuilder(command).redirectErrorStream(true).start()
                ProcessLogcatSource(process)
            }
        }
    }
}
