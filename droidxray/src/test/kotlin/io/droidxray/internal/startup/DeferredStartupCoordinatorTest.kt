package io.droidxray.internal.startup

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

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
        val coordinator = DeferredStartupCoordinator()
        // Warm up JIT once before measuring.
        coordinator.scheduleAutoStart(
            isMainProcess = true,
            postEndOfFrame = {},
            onLaunchBackground = {},
        )
        coordinator.reset()

        val startNs = System.nanoTime()
        val scheduled =
            coordinator.scheduleAutoStart(
                isMainProcess = true,
                postEndOfFrame = {},
                onLaunchBackground = {},
            )
        val elapsedMs = (System.nanoTime() - startNs) / 1_000_000.0

        assertTrue(scheduled)
        assertTrue("Expected startup scheduling < 3ms, took ${elapsedMs}ms", elapsedMs < 3.0)
    }
}
