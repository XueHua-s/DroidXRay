package io.droidxray.internal.util

import android.os.Process
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ThreadFactory
import java.util.concurrent.atomic.AtomicInteger

/**
 * Threading contract consumed by the embedded HTTP/SSE server.
 * Production uses [DroidXRayDispatchers.shared]; concurrent JVM tests may use
 * [DroidXRayDispatchers.createIsolated] so independent server instances never contend on one acceptor.
 */
internal interface ServerDispatchers {
    val acceptor: ExecutorService
    val io: ExecutorService
    val sseWriter: ScheduledExecutorService

    fun shutdownIfIsolated()
}

/**
 * Dedicated daemon thread pools for DroidXRay runtime execution (docs/04 §4):
 * - [acceptor]: single daemon thread executing `ServerSocket.accept()`.
 * - [io]: fixed 4-thread background-priority daemon pool for RPC handling and probe I/O.
 * - [sseWriter]: single daemon scheduled thread serializing SSE frames and 15s keepalive pings.
 */
internal object DroidXRayDispatchers {
    internal const val IO_POOL_SIZE: Int = 4

    internal val acceptor: ExecutorService by lazy {
        Executors.newSingleThreadExecutor(
            newDaemonThreadFactory(namePrefix = "droidxray-acceptor", backgroundPriority = true),
        )
    }

    internal val io: ExecutorService by lazy {
        Executors.newFixedThreadPool(
            IO_POOL_SIZE,
            newDaemonThreadFactory(namePrefix = "droidxray-io", backgroundPriority = true),
        )
    }

    internal val sseWriter: ScheduledExecutorService by lazy {
        Executors.newSingleThreadScheduledExecutor(
            newDaemonThreadFactory(namePrefix = "droidxray-sse-writer", backgroundPriority = true),
        )
    }

    internal val shared: ServerDispatchers =
        object : ServerDispatchers {
            override val acceptor: ExecutorService
                get() = DroidXRayDispatchers.acceptor
            override val io: ExecutorService
                get() = DroidXRayDispatchers.io
            override val sseWriter: ScheduledExecutorService
                get() = DroidXRayDispatchers.sseWriter

            override fun shutdownIfIsolated() {
                // Shared daemon pools stay alive across server stop/restart cycles.
            }
        }

    internal fun createIsolated(namePrefix: String = "droidxray-test"): ServerDispatchers =
        object : ServerDispatchers {
            override val acceptor: ExecutorService =
                Executors.newSingleThreadExecutor(
                    newDaemonThreadFactory(namePrefix = "$namePrefix-acceptor", backgroundPriority = true),
                )
            override val io: ExecutorService =
                Executors.newFixedThreadPool(
                    IO_POOL_SIZE,
                    newDaemonThreadFactory(namePrefix = "$namePrefix-io", backgroundPriority = true),
                )
            override val sseWriter: ScheduledExecutorService =
                Executors.newSingleThreadScheduledExecutor(
                    newDaemonThreadFactory(namePrefix = "$namePrefix-sse", backgroundPriority = true),
                )

            override fun shutdownIfIsolated() {
                acceptor.shutdownNow()
                io.shutdownNow()
                sseWriter.shutdownNow()
            }
        }

    internal fun newDaemonThreadFactory(
        namePrefix: String,
        backgroundPriority: Boolean = true,
    ): ThreadFactory {
        val counter = AtomicInteger(1)
        return ThreadFactory { task ->
            val wrapped =
                Runnable {
                    if (backgroundPriority) {
                        // Android Process.setThreadPriority is a throwing stub in JVM unit tests;
                        // runIsolated lets JVM tests fall back cleanly while Android threads get
                        // THREAD_PRIORITY_BACKGROUND.
                        SafeCatcher.runIsolated {
                            Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
                        }
                    }
                    task.run()
                }
            Thread(wrapped, "$namePrefix-${counter.getAndIncrement()}").apply {
                isDaemon = true
                if (backgroundPriority) {
                    priority = Thread.NORM_PRIORITY - 1
                }
            }
        }
    }
}
