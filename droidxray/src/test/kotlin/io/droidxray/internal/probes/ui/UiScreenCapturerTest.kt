package io.droidxray.internal.probes.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class UiScreenCapturerTest {
    @Test
    fun `scales 1080x1920 cleanly to 540x960 at default maxWidth and preserves aspect ratio`() {
        val halfScale = UiScreenCapturer.computeScaledDimensions(1080, 1920, maxWidth = 540)
        assertNotNull(halfScale)
        assertEquals(540, halfScale!!.width)
        assertEquals(960, halfScale.height)

        val tallScreen = UiScreenCapturer.computeScaledDimensions(1080, 2400, maxWidth = 540)
        assertNotNull(tallScreen)
        assertEquals(540, tallScreen!!.width)
        assertEquals(1200, tallScreen.height)

        // Screen narrower than maxWidth must not be upscaled
        val narrowScreen = UiScreenCapturer.computeScaledDimensions(480, 800, maxWidth = 540)
        assertNotNull(narrowScreen)
        assertEquals(480, narrowScreen!!.width)
        assertEquals(800, narrowScreen.height)
    }

    @Test
    fun `clamps maxWidth and quality bounds and rejects zero-sized windows`() {
        assertEquals(540, UiScreenCapturer.clampMaxWidth(null))
        assertEquals(240, UiScreenCapturer.clampMaxWidth(100))
        assertEquals(1080, UiScreenCapturer.clampMaxWidth(2160))
        assertEquals(720, UiScreenCapturer.clampMaxWidth(720))

        assertEquals(78, UiScreenCapturer.clampQuality(null))
        assertEquals(40, UiScreenCapturer.clampQuality(5))
        assertEquals(92, UiScreenCapturer.clampQuality(100))
        assertEquals(85, UiScreenCapturer.clampQuality(85))

        // Out-of-bounds maxWidth clamped to 240 -> 1080x1920 scales to 240x427
        val minClamped = UiScreenCapturer.computeScaledDimensions(1080, 1920, maxWidth = 100)
        assertNotNull(minClamped)
        assertEquals(240, minClamped!!.width)
        assertEquals(427, minClamped.height)

        // Zero or negative dimensions return null
        assertNull(UiScreenCapturer.computeScaledDimensions(0, 1920, maxWidth = 540))
        assertNull(UiScreenCapturer.computeScaledDimensions(1080, 0, maxWidth = 540))
        assertNull(UiScreenCapturer.computeScaledDimensions(-10, 1920, maxWidth = 540))
    }

    @Test
    fun `resolveSoftwareCanvasOutcome reads succeeded after CAS confirms DRAW_STATE_DONE`() {
        // Race case: awaitLatch returned false, but main thread completed draw & set DONE before CAS ran
        val doneState = AtomicInteger(UiScreenCapturer.DRAW_STATE_DONE)
        val succeeded = AtomicBoolean(true)
        assertEquals(
            UiScreenCapturer.SoftwareCanvasOutcome.SUCCESS,
            UiScreenCapturer.resolveSoftwareCanvasOutcome(completed = false, state = doneState, succeeded = succeeded),
        )

        // Timeout before main thread started: aborts cleanly, caller owns bitmap
        val pendingState = AtomicInteger(UiScreenCapturer.DRAW_STATE_PENDING)
        assertEquals(
            UiScreenCapturer.SoftwareCanvasOutcome.FAILED_CALLER_OWNS,
            UiScreenCapturer.resolveSoftwareCanvasOutcome(
                completed = false,
                state = pendingState,
                succeeded = AtomicBoolean(false),
            ),
        )
        assertEquals(UiScreenCapturer.DRAW_STATE_ABORTED, pendingState.get())

        // Timeout while main thread is drawing: transfers bitmap ownership to main thread
        val runningState = AtomicInteger(UiScreenCapturer.DRAW_STATE_RUNNING)
        assertEquals(
            UiScreenCapturer.SoftwareCanvasOutcome.TIMED_OUT_MAIN_OWNS,
            UiScreenCapturer.resolveSoftwareCanvasOutcome(
                completed = false,
                state = runningState,
                succeeded = AtomicBoolean(false),
            ),
        )
        assertEquals(UiScreenCapturer.DRAW_STATE_TIMED_OUT, runningState.get())
    }
}
