package io.droidxray.internal.probes.ui

import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import io.droidxray.internal.util.JsonHelpers
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

class UiActionExecutorTest {
    private data class TouchRecord(
        val downTimeMs: Long,
        val eventTimeMs: Long,
        val action: Int,
        val windowX: Float,
        val windowY: Float,
        val toolType: Int,
        val source: Int,
    )

    private class FakeActionDriver(
        private val windowBounds: UiBounds? = UiBounds(40, 100, 1120, 2500),
        private val onMain: Boolean = false,
        private val failStepIndex: Int = -1,
        private val rejectPostAfter: Int = Int.MAX_VALUE,
        private val stallStepIndex: Int = -1,
        private val awaitStallOnFirstPost: Boolean = false,
        private val yieldBeforeCancel: Boolean = false,
        private val inputStrategy: String? = "flutter_semantics_set_text",
    ) : UiActionExecutor(null) {
        val touches: CopyOnWriteArrayList<TouchRecord> = CopyOnWriteArrayList()
        val postedDelays: CopyOnWriteArrayList<Long> = CopyOnWriteArrayList()
        val keys: CopyOnWriteArrayList<Pair<Int, Boolean>> = CopyOnWriteArrayList()
        val removeCallbacksCount: AtomicInteger = AtomicInteger(0)
        val downDispatchedLatch: CountDownLatch = CountDownLatch(1)
        val stalledLatch: CountDownLatch = CountDownLatch(1)

        @Volatile var lastStalledTask: Runnable? = null

        @Volatile var lastInputTarget: UiTargetEntry? = null

        @Volatile var lastInputText: String? = null

        private val clockMs: AtomicLong = AtomicLong(1_000L)
        private val postCount: AtomicInteger = AtomicInteger(0)
        private val touchCount: AtomicInteger = AtomicInteger(0)
        private val executor = Executors.newSingleThreadExecutor()

        override fun isOnMainThread(): Boolean = onMain

        override fun windowBoundsOnScreen(): UiBounds? = windowBounds

        override fun dispatchTouch(
            downTimeMs: Long,
            eventTimeMs: Long,
            action: Int,
            windowX: Float,
            windowY: Float,
            toolType: Int,
            source: Int,
        ): Boolean {
            if (action == MotionEvent.ACTION_CANCEL && yieldBeforeCancel) {
                repeat(16) { Thread.yield() }
            }
            val current = touchCount.getAndIncrement()
            if (current == failStepIndex && action != MotionEvent.ACTION_CANCEL) {
                error("Injected dispatch failure at step $current")
            }
            touches.add(TouchRecord(downTimeMs, eventTimeMs, action, windowX, windowY, toolType, source))
            if (action == MotionEvent.ACTION_DOWN) {
                downDispatchedLatch.countDown()
            }
            return true
        }

        override fun dispatchKey(
            keyCode: Int,
            isBack: Boolean,
        ): Boolean {
            keys.add(keyCode to isBack)
            return true
        }

        override fun inputText(
            target: UiTargetEntry?,
            text: String,
        ): String? {
            lastInputTarget = target
            lastInputText = text
            return inputStrategy
        }

        override fun postOnMain(
            delayMs: Long,
            task: Runnable,
        ): Boolean {
            val idx = postCount.getAndIncrement()
            if (idx >= rejectPostAfter) return false
            postedDelays.add(delayMs)
            clockMs.addAndGet(delayMs)
            if (idx == stallStepIndex) {
                lastStalledTask = task
                stalledLatch.countDown()
                return true
            }
            executor.execute(task)
            if (idx == 0 && awaitStallOnFirstPost) {
                assertTrue("Timed out waiting for step-0 ACTION_DOWN", downDispatchedLatch.await(5, TimeUnit.SECONDS))
                assertTrue("Timed out waiting for stalled step", stalledLatch.await(5, TimeUnit.SECONDS))
                drain()
            }
            return true
        }

        override fun removeMainCallbacks(task: Runnable) {
            removeCallbacksCount.incrementAndGet()
        }

        override fun uptimeMillis(): Long = clockMs.get()

        fun drain() {
            executor.submit {}.get(5, TimeUnit.SECONDS)
        }

        fun shutdown() {
            executor.shutdownNow()
        }
    }

    @Test
    fun `tap by nodeId converts screen center to window coords and uses TOOL_TYPE_FINGER + SOURCE_TOUCHSCREEN`() {
        val driver = FakeActionDriver(windowBounds = UiBounds(40, 100, 1120, 2500))
        val targets = mapOf("flutter_5" to UiTargetEntry(bounds = UiBounds(100, 200, 300, 400)))
        try {
            val result =
                driver.perform(
                    arguments =
                        JsonHelpers.obj {
                            put("action", "tap")
                            put("nodeId", "flutter_5")
                        },
                    latestTargets = targets,
                )
            assertFalse(result.text, result.isError)
            val body = JSONObject(result.text)
            assertTrue(body.getBoolean("success"))
            assertEquals("tap", body.getString("action"))
            assertEquals("flutter_5", body.getString("target"))
            assertEquals(200, body.getInt("screenX"))
            assertEquals(300, body.getInt("screenY"))

            // Center (200, 300) minus window origin (40, 100) = window (160, 200)
            assertEquals(2, driver.touches.size)
            for (touch in driver.touches) {
                assertEquals(MotionEvent.TOOL_TYPE_FINGER, touch.toolType)
                assertEquals(InputDevice.SOURCE_TOUCHSCREEN, touch.source)
            }
            assertEquals(MotionEvent.ACTION_DOWN, driver.touches[0].action)
            assertEquals(160f, driver.touches[0].windowX, 0.01f)
            assertEquals(200f, driver.touches[0].windowY, 0.01f)
            assertEquals(MotionEvent.ACTION_UP, driver.touches[1].action)
            assertEquals(160f, driver.touches[1].windowX, 0.01f)
            assertEquals(200f, driver.touches[1].windowY, 0.01f)
            assertEquals(listOf(0L, UiActionExecutor.DEFAULT_TAP_HOLD_MS), driver.postedDelays.toList())
        } finally {
            driver.shutdown()
        }
    }

    @Test
    fun `long_press schedules hold duration via postDelayed and swipe interpolates finger MOVE steps`() {
        val longDriver = FakeActionDriver(windowBounds = UiBounds(0, 0, 1080, 2400))
        val swipeDriver = FakeActionDriver(windowBounds = UiBounds(0, 0, 1080, 2400))
        try {
            val longRes =
                longDriver.perform(
                    arguments =
                        JsonHelpers.obj {
                            put("action", "long_press")
                            put("x", 500)
                            put("y", 900)
                            put("durationMs", 750)
                        },
                    latestTargets = emptyMap(),
                )
            assertFalse(longRes.isError)
            assertEquals(listOf(0L, 750L), longDriver.postedDelays.toList())
            assertEquals(MotionEvent.ACTION_DOWN, longDriver.touches.first().action)
            assertEquals(MotionEvent.ACTION_UP, longDriver.touches.last().action)

            val swipeRes =
                swipeDriver.perform(
                    arguments =
                        JsonHelpers.obj {
                            put("action", "swipe")
                            put("x", 500)
                            put("y", 1800)
                            put("endX", 500)
                            put("endY", 600)
                            put("durationMs", 160)
                        },
                    latestTargets = emptyMap(),
                )
            assertFalse(swipeRes.isError)
            val swipeJson = JSONObject(swipeRes.text)
            assertEquals(500, swipeJson.getInt("screenX"))
            assertEquals(1800, swipeJson.getInt("screenY"))
            assertEquals(500, swipeJson.getInt("endScreenX"))
            assertEquals(600, swipeJson.getInt("endScreenY"))

            assertTrue("Expected DOWN + MOVEs + UP", swipeDriver.touches.size >= 5)
            assertEquals(MotionEvent.ACTION_DOWN, swipeDriver.touches.first().action)
            assertEquals(MotionEvent.ACTION_UP, swipeDriver.touches.last().action)
            for (touch in swipeDriver.touches) {
                assertEquals(MotionEvent.TOOL_TYPE_FINGER, touch.toolType)
                assertEquals(InputDevice.SOURCE_TOUCHSCREEN, touch.source)
            }
            for (idx in 1 until swipeDriver.touches.size - 1) {
                assertEquals(MotionEvent.ACTION_MOVE, swipeDriver.touches[idx].action)
                assertTrue(swipeDriver.touches[idx].windowY < swipeDriver.touches[idx - 1].windowY)
            }
        } finally {
            longDriver.shutdown()
            swipeDriver.shutdown()
        }
    }

    @Test
    fun `swipe direction resolves safe 20-80 percent span on nodeId or window bounds`() {
        val executor = FakeActionDriver()
        try {
            val window = UiBounds(0, 0, 1000, 2000)
            val upLine = executor.resolveSwipeLine(IntArray(4), "up", null, null, window)
            assertEquals(500, upLine[0])
            assertEquals(1600, upLine[1])
            assertEquals(500, upLine[2])
            assertEquals(400, upLine[3])

            val nodeBox = UiBounds(100, 200, 600, 400)
            val leftLine = executor.resolveSwipeLine(IntArray(4), "left", nodeBox, null, window)
            assertEquals(500, leftLine[0])
            assertEquals(300, leftLine[1])
            assertEquals(200, leftLine[2])
            assertEquals(300, leftLine[3])
        } finally {
            executor.shutdown()
        }
    }

    @Test
    fun `input_text and key_event route cleanly and report strategies`() {
        val driver = FakeActionDriver(inputStrategy = "flutter_semantics_set_text")
        val entry = UiTargetEntry(UiBounds(0, 0, 300, 60))
        try {
            val inputRes =
                driver.perform(
                    arguments =
                        JsonHelpers.obj {
                            put("action", "input_text")
                            put("nodeId", "flutter_9")
                            put("text", "dev@example.com")
                        },
                    latestTargets = mapOf("flutter_9" to entry),
                )
            assertFalse(inputRes.isError)
            val inputJson = JSONObject(inputRes.text)
            assertEquals("flutter_semantics_set_text", inputJson.getString("strategy"))
            assertEquals(15, inputJson.getInt("textLength"))
            assertEquals(entry, driver.lastInputTarget)
            assertEquals("dev@example.com", driver.lastInputText)

            val backRes =
                driver.perform(
                    arguments = JsonHelpers.obj { put("action", "key_event").also { put("key", "back") } },
                    latestTargets = emptyMap(),
                )
            val enterRes =
                driver.perform(
                    arguments = JsonHelpers.obj { put("action", "key_event").also { put("key", "enter") } },
                    latestTargets = emptyMap(),
                )
            val delRes =
                driver.perform(
                    arguments = JsonHelpers.obj { put("action", "key_event").also { put("key", "delete") } },
                    latestTargets = emptyMap(),
                )
            assertFalse(backRes.isError)
            assertFalse(enterRes.isError)
            assertFalse(delRes.isError)
            assertEquals(
                listOf(KeyEvent.KEYCODE_BACK to true, KeyEvent.KEYCODE_ENTER to false, KeyEvent.KEYCODE_DEL to false),
                driver.keys.toList(),
            )
        } finally {
            driver.shutdown()
        }
    }

    private fun tapArgs(
        x: Int = 100,
        y: Int = 200,
    ): JSONObject =
        JsonHelpers.obj {
            put("action", "tap")
            put("x", x)
            put("y", y)
        }

    @Test
    fun `emits 0 ACTION_CANCEL on pre-DOWN timeout and exactly 1 ACTION_CANCEL on post-DOWN timeout or failure`() {
        val preDownDriver = FakeActionDriver(stallStepIndex = 0)
        val postDownDriver = FakeActionDriver(stallStepIndex = 1, awaitStallOnFirstPost = true)
        val failDriver = FakeActionDriver(failStepIndex = 1, yieldBeforeCancel = true)
        try {
            // Pre-DOWN timeout (step 0 stalled): 0 ACTION_CANCEL even if late task executes later
            val preRes = preDownDriver.perform(tapArgs(), emptyMap(), timeoutHeadroomMs = 20L)
            assertTrue(preRes.isError)
            assertEquals(UiActionExecutor.ERR_ACTION_TIMEOUT, JSONObject(preRes.text).getString("errorCode"))
            assertEquals(1, preDownDriver.removeCallbacksCount.get())
            preDownDriver.lastStalledTask?.run()
            assertEquals(0, preDownDriver.touches.count { it.action == MotionEvent.ACTION_CANCEL })

            // Post-DOWN timeout (step 1 stalled after deterministic step-0 DOWN): exact-once ACTION_CANCEL
            val postRes = postDownDriver.perform(tapArgs(), emptyMap(), timeoutHeadroomMs = 20L)
            assertTrue(postRes.isError)
            assertEquals(UiActionExecutor.ERR_ACTION_TIMEOUT, JSONObject(postRes.text).getString("errorCode"))
            assertEquals(1, postDownDriver.removeCallbacksCount.get())
            postDownDriver.drain()
            postDownDriver.lastStalledTask?.run()
            assertEquals(MotionEvent.ACTION_DOWN, postDownDriver.touches.first().action)
            assertEquals(1, postDownDriver.touches.count { it.action == MotionEvent.ACTION_CANCEL })
            val cancel = postDownDriver.touches.single { it.action == MotionEvent.ACTION_CANCEL }
            assertEquals(MotionEvent.TOOL_TYPE_FINGER, cancel.toolType)
            assertEquals(InputDevice.SOURCE_TOUCHSCREEN, cancel.source)

            // Failure on ACTION_UP -> ACTION_CANCEL must complete BEFORE perform() returns (no drain needed)
            val failRes = failDriver.perform(tapArgs(), emptyMap())
            assertTrue(failRes.isError)
            assertEquals(UiActionExecutor.ERR_ACTION_FAILED, JSONObject(failRes.text).getString("errorCode"))
            assertEquals(MotionEvent.ACTION_DOWN, failDriver.touches.first().action)
            assertEquals(1, failDriver.touches.count { it.action == MotionEvent.ACTION_CANCEL })
            failDriver.drain()
            assertEquals(1, failDriver.touches.count { it.action == MotionEvent.ACTION_CANCEL })
        } finally {
            preDownDriver.shutdown()
            postDownDriver.shutdown()
            failDriver.shutdown()
        }
    }

    @Test
    fun `emits exact-once ACTION_CANCEL before perform returns on step rejection and repeated failures`() {
        val rejectDriver = FakeActionDriver(rejectPostAfter = 1, yieldBeforeCancel = true)
        try {
            val rejectRes = rejectDriver.perform(tapArgs(), emptyMap())
            assertTrue(rejectRes.isError)
            assertEquals(UiActionExecutor.ERR_ACTION_FAILED, JSONObject(rejectRes.text).getString("errorCode"))
            assertEquals(MotionEvent.ACTION_DOWN, rejectDriver.touches.first().action)
            assertEquals(1, rejectDriver.touches.count { it.action == MotionEvent.ACTION_CANCEL })
            rejectDriver.drain()
            assertEquals(1, rejectDriver.touches.count { it.action == MotionEvent.ACTION_CANCEL })
        } finally {
            rejectDriver.shutdown()
        }

        repeat(20) {
            val driver = FakeActionDriver(failStepIndex = 1, yieldBeforeCancel = true)
            try {
                val res = driver.perform(tapArgs(), emptyMap())
                assertTrue(res.isError)
                assertEquals(UiActionExecutor.ERR_ACTION_FAILED, JSONObject(res.text).getString("errorCode"))
                assertEquals(1, driver.touches.count { it.action == MotionEvent.ACTION_CANCEL })
            } finally {
                driver.shutdown()
            }
        }
    }

    @Test
    fun `validates missing Activity, unknown nodeId, and main thread guard`() {
        val driver = FakeActionDriver()
        val mainDriver = FakeActionDriver(onMain = true)
        try {
            val noAct =
                UiProbeModule(foregroundActivityProvider = { null }).executeAction(
                    JsonHelpers.obj { put("action", "key_event").also { put("key", "back") } },
                )
            assertEquals(UiActionExecutor.ERR_NO_FOREGROUND_ACTIVITY, JSONObject(noAct.text).getString("errorCode"))

            val missingNode =
                driver.perform(
                    arguments = JsonHelpers.obj { put("action", "tap").also { put("nodeId", "flutter_missing") } },
                    latestTargets = emptyMap(),
                )
            assertEquals(UiActionExecutor.ERR_NODE_NOT_FOUND, JSONObject(missingNode.text).getString("errorCode"))

            val mainThreadGuard =
                mainDriver.perform(
                    arguments = JsonHelpers.obj { put("action", "key_event").also { put("key", "enter") } },
                    latestTargets = emptyMap(),
                )
            assertEquals(UiActionExecutor.ERR_ACTION_FAILED, JSONObject(mainThreadGuard.text).getString("errorCode"))
        } finally {
            driver.shutdown()
            mainDriver.shutdown()
        }
    }
}
