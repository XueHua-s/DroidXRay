package io.droidxray.internal.startup

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.lang.ref.WeakReference

class ForegroundTrackerTest {
    private class FakeScreen(
        val label: String,
        var finishing: Boolean = false,
        var destroyed: Boolean = false,
    )

    @Test
    fun `tracks resumed activity with fallback to started and retains live top target when stopped`() {
        var foregroundTransitions = 0
        val tracker =
            ForegroundTracker<FakeScreen>(
                onForegroundReturn = { foregroundTransitions += 1 },
                nameResolver = { it.label },
                activePredicate = { !it.finishing && !it.destroyed },
            )
        val main = FakeScreen("MainActivity")
        val detail = FakeScreen("DetailActivity")

        tracker.onCreated(main)
        assertSame(main, tracker.currentTarget())

        tracker.onStarted(main)
        assertEquals(1, foregroundTransitions)
        assertSame(main, tracker.currentTarget())
        assertEquals("MainActivity", tracker.currentTargetName())

        tracker.onResumed(main)
        assertSame(main, tracker.currentTarget())

        // Navigating to second Activity: count goes 1 -> 2 -> 1, must NOT trigger foreground return again
        tracker.onPaused(main)
        tracker.onCreated(detail)
        tracker.onStarted(detail)
        tracker.onResumed(detail)
        tracker.onStopped(main)
        assertEquals(1, foregroundTransitions)
        assertEquals(1, tracker.activeStartedCount())
        assertSame(detail, tracker.currentTarget())

        // Screen auto-locks / app goes to background (1 -> 0): startedCount drops to 0,
        // while live top Activity remains resolvable via weak retainedTopRef fallback.
        tracker.onPaused(detail)
        tracker.onStopped(detail)
        assertEquals(0, tracker.activeStartedCount())
        assertSame(detail, tracker.currentTarget())

        // Returning to foreground (0 -> 1) still triggers self-heal callback.
        tracker.onStarted(detail)
        assertEquals(2, foregroundTransitions)
        assertEquals("DetailActivity", tracker.currentTargetName())

        // Finishing or destroying clears the target via activePredicate and onDestroyed.
        detail.finishing = true
        assertNull(tracker.currentTarget())
        detail.finishing = false
        assertSame(detail, tracker.currentTarget())

        tracker.onDestroyed(detail)
        assertNull(tracker.currentTarget())
    }

    @Test
    fun `reset clears retained top reference as well as resumed and started references`() {
        val tracker = ForegroundTracker<FakeScreen>(onForegroundReturn = {}, nameResolver = { it.label })
        val screen = FakeScreen("HomeActivity")
        tracker.onCreated(screen)
        tracker.onStarted(screen)
        assertSame(screen, tracker.currentTarget())

        tracker.reset()
        assertEquals(0, tracker.activeStartedCount())
        assertNull(tracker.currentTarget())
    }

    @Suppress("ExplicitGarbageCollectionCall")
    @Test
    fun `holds only weak references so destroyed targets can be garbage collected`() {
        val tracker = ForegroundTracker<Any>(onForegroundReturn = {})
        var screen: Any? = Any()
        val probeRef = WeakReference(screen)

        tracker.onCreated(screen!!)
        tracker.onStarted(screen)
        tracker.onResumed(screen)
        tracker.onPaused(screen)
        tracker.onStopped(screen)
        screen = null

        var collected = false
        repeat(20) {
            if (!collected) {
                System.gc()
                if (probeRef.get() == null) {
                    collected = true
                } else {
                    Thread.sleep(10)
                }
            }
        }
        assertTrue("Expected tracker to hold only WeakReference", collected)
        assertNull(tracker.currentTarget())
    }
}
