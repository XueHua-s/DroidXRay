package io.droidmcp.internal.startup

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.lang.ref.WeakReference

class ForegroundTrackerTest {
    private class FakeScreen(
        val label: String,
    )

    @Test
    fun `tracks resumed activity with fallback to started and clears on stop`() {
        var foregroundTransitions = 0
        val tracker =
            ForegroundTracker<FakeScreen>(
                onForegroundReturn = { foregroundTransitions += 1 },
                nameResolver = { it.label },
            )
        val main = FakeScreen("MainActivity")
        val detail = FakeScreen("DetailActivity")

        tracker.onStarted(main)
        assertEquals(1, foregroundTransitions)
        assertSame(main, tracker.currentTarget())
        assertEquals("MainActivity", tracker.currentTargetName())

        tracker.onResumed(main)
        assertSame(main, tracker.currentTarget())

        // Navigating to second Activity: count goes 1 -> 2 -> 1, must NOT trigger foreground return again
        tracker.onPaused(main)
        tracker.onStarted(detail)
        tracker.onResumed(detail)
        tracker.onStopped(main)
        assertEquals(1, foregroundTransitions)
        assertEquals(1, tracker.activeStartedCount())
        assertSame(detail, tracker.currentTarget())

        // App goes to background (1 -> 0)
        tracker.onPaused(detail)
        tracker.onStopped(detail)
        assertEquals(0, tracker.activeStartedCount())
        assertNull(tracker.currentTarget())

        // Returning to foreground (0 -> 1) triggers self-heal callback
        tracker.onStarted(detail)
        assertEquals(2, foregroundTransitions)
        assertEquals("DetailActivity", tracker.currentTargetName())
    }

    @Suppress("ExplicitGarbageCollectionCall")
    @Test
    fun `holds only weak references so destroyed targets can be garbage collected`() {
        val tracker = ForegroundTracker<Any>(onForegroundReturn = {})
        var screen: Any? = Any()
        val probeRef = WeakReference(screen)

        tracker.onStarted(screen!!)
        tracker.onResumed(screen)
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
