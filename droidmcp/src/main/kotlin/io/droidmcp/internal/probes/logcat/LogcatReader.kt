package io.droidmcp.internal.probes.logcat

import android.os.Build
import android.os.Process
import java.io.BufferedReader
import java.io.Closeable
import java.io.IOException
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets
import java.util.concurrent.atomic.AtomicBoolean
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
    private val sourceFactory: (pid: Int) -> LogcatLineSource? = { pid -> openSystemLogcat(pid) },
    private val onErrorEntry: ((LogEntry) -> Unit)? = null,
) {
    private val running = AtomicBoolean(false)
    private val activeSource = AtomicReference<LogcatLineSource?>(null)
    private val readerThread = AtomicReference<Thread?>(null)

    fun start() {
        if (!running.compareAndSet(false, true)) {
            return
        }
        val thread =
            Thread(
                { runReadLoop() },
                "DroidMCP-Logcat",
            ).apply {
                isDaemon = true
                priority = Thread.MIN_PRIORITY
            }
        readerThread.set(thread)
        thread.start()
    }

    fun stop() {
        if (!running.compareAndSet(true, false)) {
            return
        }
        closeQuietly(activeSource.getAndSet(null))
        readerThread.getAndSet(null)?.interrupt()
    }

    fun isRunning(): Boolean = running.get()

    internal fun consumeFromSource(source: LogcatLineSource) {
        activeSource.set(source)
        try {
            while (running.get() && !Thread.currentThread().isInterrupted) {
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
            onErrorEntry?.invoke(entry)
        }
    }

    private fun runReadLoop() {
        try {
            val source = sourceFactory(targetPid) ?: return
            consumeFromSource(source)
        } catch (_: IOException) {
            // Expected when the subprocess stream closes during stop().
        } catch (_: SecurityException) {
            // Restricted environments without logcat execution permission degrade cleanly.
        } finally {
            running.set(false)
        }
    }

    private fun closeQuietly(closeable: Closeable?) {
        if (closeable == null) {
            return
        }
        try {
            closeable.close()
        } catch (_: IOException) {
            // Ignore stream close failures during shutdown.
        }
    }

    private class ProcessLogcatSource(
        private val process: java.lang.Process,
    ) : LogcatLineSource {
        private val reader =
            BufferedReader(InputStreamReader(process.inputStream, StandardCharsets.UTF_8))

        override fun readLine(): String? = reader.readLine()

        override fun close() {
            try {
                reader.close()
            } finally {
                process.destroy()
            }
        }
    }

    companion object {
        private const val INITIAL_TAIL_LINES: String = "200"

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
            return try {
                Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
                val process = ProcessBuilder(command).redirectErrorStream(true).start()
                ProcessLogcatSource(process)
            } catch (_: IOException) {
                null
            } catch (_: SecurityException) {
                null
            }
        }
    }
}
