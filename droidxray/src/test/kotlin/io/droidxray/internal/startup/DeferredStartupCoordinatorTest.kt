package io.droidxray.internal.startup

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.Locale

class DeferredStartupCoordinatorTest {
    @Test
    fun `skips scheduling completely for non-main subprocesses`() {
        val coordinator = DeferredStartupCoordinator()
        var postedCount = 0
        var launchCount = 0

        val scheduled =
            coordinator.scheduleAutoStart(
                isMainProcess = false,
                postEndOfFrame = { postedCount += 1 },
                onLaunchBackground = { launchCount += 1 },
            )

        assertFalse(scheduled)
        assertEquals(0, postedCount)
        assertEquals(0, launchCount)
    }

    @Test
    fun `defers launch until after end-of-frame runnable executes`() {
        val coordinator = DeferredStartupCoordinator()
        var pendingFrameTask: (() -> Unit)? = null
        var launchCount = 0

        val scheduled =
            coordinator.scheduleAutoStart(
                isMainProcess = true,
                postEndOfFrame = { pendingFrameTask = it },
                onLaunchBackground = { launchCount += 1 },
            )

        assertTrue(scheduled)
        assertEquals(0, launchCount)

        // Simulate Application.onCreate() finishing and main looper running the end-of-frame task.
        pendingFrameTask!!.invoke()
        assertEquals(1, launchCount)
    }

    @Test
    fun `honors explicit stop before deferred runnable fires`() {
        val coordinator = DeferredStartupCoordinator()
        var pendingFrameTask: (() -> Unit)? = null
        var launchCount = 0

        coordinator.scheduleAutoStart(
            isMainProcess = true,
            postEndOfFrame = { pendingFrameTask = it },
            onLaunchBackground = { launchCount += 1 },
        )
        coordinator.recordExplicitStop()
        pendingFrameTask!!.invoke()

        assertEquals(0, launchCount)
    }

    @Test
    fun `does not double-start when host manually called start before deferred callback`() {
        val coordinator = DeferredStartupCoordinator()
        var pendingFrameTask: (() -> Unit)? = null
        var launchCount = 0

        coordinator.scheduleAutoStart(
            isMainProcess = true,
            postEndOfFrame = { pendingFrameTask = it },
            onLaunchBackground = { launchCount += 1 },
        )
        coordinator.recordManualStart()
        pendingFrameTask!!.invoke()

        assertEquals(0, launchCount)
    }

    @Test
    fun `cold start main-thread scheduling completes well within 3ms budget`() {
        var postedCount = 0
        // Hoist lambdas outside the timed block so invokedynamic/LambdaMetafactory bootstrap
        // completes during warmup rather than inflating measured samples on a cold CI JVM.
        val postEndOfFrame: (() -> Unit) -> Unit = { postedCount += 1 }
        val onLaunchBackground: () -> Unit = {
            fail("Deferred launch callback must not execute synchronously during scheduleAutoStart")
        }

        // Warm up classloading, invokedynamic call sites, and HotSpot C1 JIT before measuring,
        // capped in wall-clock time so a genuine blocking regression still fails fast.
        val warmupDeadlineNs = System.nanoTime() + WARMUP_TIME_CAP_NS
        var warmupRuns = 0
        while (
            warmupRuns < WARMUP_ITERATIONS &&
            (warmupRuns < MIN_WARMUP_ITERATIONS || System.nanoTime() < warmupDeadlineNs)
        ) {
            val warmupCoordinator = DeferredStartupCoordinator()
            assertTrue(
                warmupCoordinator.scheduleAutoStart(
                    isMainProcess = true,
                    postEndOfFrame = postEndOfFrame,
                    onLaunchBackground = onLaunchBackground,
                ),
            )
            warmupRuns += 1
        }

        // Measure steady-state wall-clock latency across independent samples and check the median
        // against the 3ms budget: real regressions (blocking I/O, sleep, heavy sync work) slow
        // every call and fail the median, while isolated CI GC or scheduler pauses do not flake.
        val sampleDurationsNs = LongArray(MEASURED_SAMPLES)
        for (i in 0 until MEASURED_SAMPLES) {
            val coordinator = DeferredStartupCoordinator()
            val startNs = System.nanoTime()
            val scheduled =
                coordinator.scheduleAutoStart(
                    isMainProcess = true,
                    postEndOfFrame = postEndOfFrame,
                    onLaunchBackground = onLaunchBackground,
                )
            sampleDurationsNs[i] = System.nanoTime() - startNs
            assertTrue(scheduled)
        }

        assertEquals(warmupRuns + MEASURED_SAMPLES, postedCount)

        sampleDurationsNs.sort()
        val medianNs = sampleDurationsNs[MEASURED_SAMPLES / 2]
        val minNs = sampleDurationsNs.first()
        val maxNs = sampleDurationsNs.last()
        val medianMs = medianNs / NANOS_PER_MS
        assertTrue(
            String.format(
                Locale.US,
                "Expected median startup scheduling < %.1fms, got median=%.4fms (min=%.4fms, max=%.4fms)",
                STARTUP_BUDGET_MS,
                medianMs,
                minNs / NANOS_PER_MS,
                maxNs / NANOS_PER_MS,
            ),
            medianMs < STARTUP_BUDGET_MS,
        )
    }

    private companion object {
        const val WARMUP_ITERATIONS: Int = 500
        const val MIN_WARMUP_ITERATIONS: Int = 3
        const val WARMUP_TIME_CAP_NS: Long = 500_000_000L
        const val MEASURED_SAMPLES: Int = 21
        const val STARTUP_BUDGET_MS: Double = 3.0
        const val NANOS_PER_MS: Double = 1_000_000.0
    }
}
