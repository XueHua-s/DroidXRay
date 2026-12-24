package io.droidxray.internal.probes.ui

import android.app.Activity
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.TextView
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.SafeCatcher
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Unified in-process UI action executor & main-looper runner (`ui_perform_action`, docs/06 §2 #15).
 * Dispatches touchscreen finger [MotionEvent]s (`TOOL_TYPE_FINGER` / `SOURCE_TOUCHSCREEN`) with
 * zero `Thread.sleep` on main, guaranteed `.recycle()`, and exact-once `ACTION_UP`/`ACTION_CANCEL`.
 */
internal open class UiActionExecutor(
    private val activity: Activity?,
) : Runnable {
    private val mainLooper: Looper? = if (activity != null) Looper.getMainLooper() else null
    private val handler: Handler? = mainLooper?.let { Handler(it) }
    private val done = AtomicBoolean(false)
    private val touchActive = AtomicBoolean(false)
    private var mode: Int = 0
    private var target: UiTargetEntry? = null
    private var meta: Long = 0L
    private var downMs: Long = 0L
    private var winOx: Int = 0
    private var winOy: Int = 0

    @Volatile private var latch = CountDownLatch(1)

    @Volatile private var line: IntArray? = null

    @Volatile private var strArg: String? = null

    @Volatile private var step: Int = 0

    @Volatile private var errCode: String? = null

    @Volatile private var errMsg: String? = null

    internal fun perform(
        arguments: JSONObject,
        latestTargets: Map<String, UiTargetEntry>,
        timeoutHeadroomMs: Long = BASE_TIMEOUT_HEADROOM_MS,
    ): McpToolResult {
        errCode = null
        errMsg = null
        val startNs = System.nanoTime()
        val action = (arguments.opt("action") as? String)?.trim()?.lowercase(Locale.ROOT)
        val body =
            when {
                action.isNullOrEmpty() -> failArg(ERR_INVALID_ARGUMENT, "Missing 'action'.")
                isOnMainThread() -> failArg(ERR_ACTION_FAILED, "ui_perform_action must run off main thread.")
                action == "tap" || action == "long_press" ->
                    runPoint(action, arguments, latestTargets, timeoutHeadroomMs)
                action == "swipe" -> runSwipe(arguments, latestTargets, timeoutHeadroomMs)
                action == "input_text" || action == "key_event" ->
                    runNonGesture(action, arguments, latestTargets, timeoutHeadroomMs)
                else -> failArg(ERR_INVALID_ARGUMENT, "Unsupported action.")
            }
        return if (body != null) {
            body.put("success", true).put("action", action)
            body.put("durationMs", ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(0L))
            McpToolResult.success(body)
        } else {
            McpToolResult.error(errCode ?: ERR_ACTION_FAILED, errMsg ?: "UI action failed.")
        }
    }

    private fun runPoint(
        action: String,
        args: JSONObject,
        targets: Map<String, UiTargetEntry>,
        headroomMs: Long,
    ): JSONObject? {
        val holdMs = if (action == "long_press") optDur(args, 600, 100, 2_000) else DEFAULT_TAP_HOLD_MS
        val nodeId = (args.opt("nodeId") as? String)?.trim().orEmpty()
        val box = targets[nodeId]?.bounds
        val sx = args.opt("x") as? Int
        val sy = args.opt("y") as? Int
        return when {
            holdMs < 0L -> failArg(ERR_INVALID_ARGUMENT, "durationMs out of range.")
            nodeId.isNotEmpty() && box == null -> failArg(ERR_NODE_NOT_FOUND, MSG_NODE_MISSING)
            box != null && !box.isNonEmpty -> failArg(ERR_ACTION_FAILED, "Empty target bounds.")
            box == null && (sx == null || sy == null) -> failArg(ERR_INVALID_ARGUMENT, "Need nodeId or (x,y).")
            else -> {
                val px = box?.centerX ?: sx!!
                val py = box?.centerY ?: sy!!
                line = intArrayOf(px, py, px, py)
                strArg = null
                target = null
                meta = (1L shl 32) or holdMs
                if (!awaitMain(0, (holdMs + headroomMs).coerceAtMost(4_000L))) return null
                JSONObject()
                    .put("target", nodeId.ifEmpty { "coords" })
                    .put("strategy", "motion_event")
                    .put("screenX", px)
                    .put("screenY", py)
            }
        }
    }

    private fun runSwipe(
        args: JSONObject,
        targets: Map<String, UiTargetEntry>,
        headroomMs: Long,
    ): JSONObject? {
        val dur = optDur(args, 300, 50, 1_500)
        val nodeId = (args.opt("nodeId") as? String)?.trim().orEmpty()
        val entry = targets[nodeId]
        val sx = args.opt("x") as? Int
        val sy = args.opt("y") as? Int
        val ex = args.opt("endX") as? Int
        val ey = args.opt("endY") as? Int
        val hasQuad = arrayOf(sx, sy, ex, ey).all { it != null }
        val rawDir = (args.opt("direction") as? String)?.trim()?.lowercase(Locale.ROOT)
        val hasDir = rawDir in SWIPE_DIRS
        return when {
            dur < 0L -> failArg(ERR_INVALID_ARGUMENT, "durationMs out of range.")
            nodeId.isNotEmpty() && entry == null -> failArg(ERR_NODE_NOT_FOUND, MSG_NODE_MISSING)
            !hasQuad && !hasDir -> failArg(ERR_INVALID_ARGUMENT, "swipe requires coords or direction.")
            else -> {
                line =
                    when {
                        hasQuad -> intArrayOf(sx!!, sy!!, ex!!, ey!!)
                        sx != null && sy != null -> intArrayOf(sx, sy)
                        else -> null
                    }
                strArg = if (hasQuad) null else rawDir
                target = entry
                meta = ((dur / 16L).toInt().coerceIn(4, 24).toLong() shl 32) or dur
                val pts = if (awaitMain(0, (dur + headroomMs).coerceAtMost(4_000L))) line else null
                pts?.let {
                    val lbl = nodeId.ifEmpty { rawDir.orEmpty().ifEmpty { "coords" } }
                    JSONObject()
                        .put("target", lbl)
                        .put("strategy", "motion_event")
                        .put("screenX", it[0])
                        .put("screenY", it[1])
                        .put("endScreenX", it[2])
                        .put("endScreenY", it[3])
                }
            }
        }
    }

    private fun runNonGesture(
        action: String,
        args: JSONObject,
        targets: Map<String, UiTargetEntry>,
        headroomMs: Long,
    ): JSONObject? {
        val timeout = headroomMs.coerceAtMost(4_000L)
        if (action == "key_event") {
            val key = (args.opt("key") as? String)?.trim()?.lowercase(Locale.ROOT)
            val idx = if (key != null) KEY_NAMES.indexOf(key) else -1
            if (idx < 0) return failArg(ERR_INVALID_ARGUMENT, "Unsupported key.")
            val code = KEY_CODES[idx]
            meta = code.toLong()
            return if (awaitMain(2, timeout)) JSONObject().put("key", key).put("keyCode", code) else null
        }
        val rawText = args.opt("text")
        val text = if (rawText is String && rawText.length <= 4_096) rawText else null
        val nodeId = (args.opt("nodeId") as? String)?.trim().orEmpty()
        val entry = targets[nodeId]
        return when {
            text == null -> failArg(ERR_INVALID_ARGUMENT, "Invalid 'text'.")
            nodeId.isNotEmpty() && entry == null -> failArg(ERR_NODE_NOT_FOUND, MSG_NODE_MISSING)
            else -> {
                strArg = text
                target = entry
                if (!awaitMain(1, timeout)) return null
                JSONObject()
                    .put("target", nodeId.ifEmpty { "focused" })
                    .put("strategy", strArg ?: "input_connection")
                    .put("textLength", text.length)
            }
        }
    }

    private fun optDur(
        args: JSONObject,
        defaultVal: Int,
        minVal: Int,
        maxVal: Int,
    ): Long {
        val v = args.opt("durationMs")
        val n = if (v == null || v === JSONObject.NULL) defaultVal else (v as? Int ?: -1)
        return if (n in minVal..maxVal) n.toLong() else -1L
    }

    private fun awaitMain(
        actionMode: Int,
        timeoutMs: Long,
    ): Boolean {
        val currentLatch = CountDownLatch(1)
        latch = currentLatch
        mode = actionMode
        step = 0
        touchActive.set(false)
        done.set(false)
        if (!postOnMain(0L, this)) {
            errCode = ERR_ACTION_FAILED
            errMsg = "Main looper unavailable."
            return false
        }
        var interrupted = false
        val ok =
            try {
                currentLatch.await(timeoutMs, TimeUnit.MILLISECONDS)
            } catch (_: InterruptedException) {
                interrupted = true
                false
            }
        val timedOut = !ok && done.compareAndSet(false, true)
        if (timedOut) {
            errCode = ERR_ACTION_TIMEOUT
            errMsg = "UI action timed out."
            if (mode == 0) {
                removeMainCallbacks(this)
                if (touchActive.get()) postOnMain(0L, this)
            }
        } else if (!ok) {
            while (currentLatch.count > 0L) {
                try {
                    currentLatch.await()
                } catch (_: InterruptedException) {
                    interrupted = true
                }
            }
        }
        if (interrupted) Thread.currentThread().interrupt()
        return !timedOut && errCode == null
    }

    override fun run() {
        var failureMsg: String? = null
        if (!done.get()) {
            val outcome =
                SafeCatcher.runIsolated {
                    when (mode) {
                        0 -> stepGesture()
                        1 -> {
                            strArg = inputText(target, strArg.orEmpty())
                            finishMain(if (strArg == null) "No editable text target found." else null)
                            null
                        }
                        else -> {
                            val code = meta.toInt()
                            val ok = dispatchKey(code, code == KeyEvent.KEYCODE_BACK)
                            finishMain(if (ok) null else "Activity inactive.")
                            null
                        }
                    }
                }
            failureMsg = outcome.getOrElse { err -> err.message.orEmpty().ifEmpty { "UI action failed." } }
        }
        val shouldCancel = (failureMsg != null || done.get()) && mode == 0
        if (shouldCancel && touchActive.compareAndSet(true, false)) {
            val pts = line
            if (pts != null && pts.size >= 4) {
                val cx = (pts[0] - winOx).toFloat()
                val cy = (pts[1] - winOy).toFloat()
                SafeCatcher.runIsolated {
                    dispatchTouch(downMs, uptimeMillis(), MotionEvent.ACTION_CANCEL, cx, cy)
                }
            }
        }
        failureMsg?.let { finishMain(it) }
    }

    private fun stepGesture(): String? {
        val cur = step
        val steps = (meta ushr 32).toInt().coerceAtLeast(1)
        val pts: IntArray
        val wx: Float
        val wy: Float
        val action: Int
        val ts: Long
        if (cur == 0) {
            val win = windowBoundsOnScreen()?.takeIf { it.isNonEmpty } ?: return "Window bounds unavailable."
            winOx = win.left
            winOy = win.top
            val curLine = line
            val anchor = curLine?.takeIf { it.size == 2 }
            val dir = strArg
            pts =
                if (dir != null) {
                    resolveSwipeLine(IntArray(4), dir, target?.bounds, anchor, win)
                } else {
                    curLine ?: return "UI action failed."
                }
            line = pts
            downMs = uptimeMillis()
            ts = downMs
            wx = (pts[0] - winOx).toFloat()
            wy = (pts[1] - winOy).toFloat()
            action = MotionEvent.ACTION_DOWN
        } else {
            pts = line ?: return "UI action failed."
            val ratio = cur.toFloat() / steps.toFloat()
            wx = (pts[0] - winOx) + (pts[2] - pts[0]) * ratio
            wy = (pts[1] - winOy) + (pts[3] - pts[1]) * ratio
            action = if (cur >= steps) MotionEvent.ACTION_UP else MotionEvent.ACTION_MOVE
            ts = uptimeMillis()
        }
        var err: String? = null
        if (!done.get()) {
            dispatchTouch(downMs, ts, action, wx, wy, TOUCH_TOOL_TYPE, TOUCH_SOURCE)
            if (action == MotionEvent.ACTION_DOWN) touchActive.set(true)
            if (action == MotionEvent.ACTION_UP) {
                touchActive.set(false)
                finishMain(null)
            } else if (!done.get()) {
                step = cur + 1
                if (!postOnMain(((meta and 0xFFFFFFFFL) / steps).coerceAtLeast(1L), this)) {
                    err = "Main looper rejected step."
                }
            }
        }
        return err
    }

    private fun finishMain(msg: String?) {
        if (done.compareAndSet(false, true)) {
            if (msg != null) {
                errCode = ERR_ACTION_FAILED
                errMsg = msg
            }
            latch.countDown()
        }
    }

    private fun failArg(
        code: String,
        msg: String,
    ): JSONObject? {
        errCode = code
        errMsg = msg
        return null
    }

    internal fun resolveSwipeLine(
        explicitLine: IntArray,
        direction: String?,
        anchorBounds: UiBounds?,
        anchorPoint: IntArray?,
        windowBounds: UiBounds,
    ): IntArray {
        val dir = direction ?: return explicitLine
        val box =
            anchorBounds?.takeIf { it.isNonEmpty }
                ?: anchorPoint?.let { p ->
                    val h = (minOf(windowBounds.width, windowBounds.height) / 4).coerceAtLeast(60)
                    UiBounds(p[0] - h, p[1] - h, p[0] + h, p[1] + h)
                } ?: windowBounds
        val cx = (box.left + box.right) / 2
        val cy = (box.top + box.bottom) / 2
        val px = box.width / 5
        val py = box.height / 5
        return when (dir) {
            "up" -> intArrayOf(cx, box.bottom - py, cx, box.top + py)
            "down" -> intArrayOf(cx, box.top + py, cx, box.bottom - py)
            "left" -> intArrayOf(box.right - px, cy, box.left + px, cy)
            else -> intArrayOf(box.left + px, cy, box.right - px, cy)
        }
    }

    internal open fun isOnMainThread(): Boolean = Looper.myLooper() === mainLooper

    internal open fun windowBoundsOnScreen(): UiBounds? {
        val act = activity?.takeIf { !it.isFinishing && !it.isDestroyed } ?: return null
        val decor = act.window?.decorView ?: return null
        val loc = IntArray(2)
        decor.getLocationOnScreen(loc)
        return UiBounds(loc[0], loc[1], loc[0] + decor.width, loc[1] + decor.height)
    }

    internal open fun dispatchTouch(
        downTimeMs: Long,
        eventTimeMs: Long,
        action: Int,
        windowX: Float,
        windowY: Float,
        toolType: Int = TOUCH_TOOL_TYPE,
        source: Int = TOUCH_SOURCE,
    ): Boolean {
        val act = activity?.takeIf { !it.isFinishing && !it.isDestroyed } ?: return false
        val pp = MotionEvent.PointerProperties()
        pp.id = 0
        pp.toolType = toolType
        val pc = MotionEvent.PointerCoords()
        pc.x = windowX
        pc.y = windowY
        pc.pressure = 1f
        pc.size = 1f
        val pArr = arrayOf(pp)
        val cArr = arrayOf(pc)
        val ev = MotionEvent.obtain(downTimeMs, eventTimeMs, action, 1, pArr, cArr, 0, 0, 1f, 1f, 0, 0, source, 0)
        return try {
            act.dispatchTouchEvent(ev)
        } finally {
            ev.recycle()
        }
    }

    @Suppress("DEPRECATION")
    internal open fun dispatchKey(
        keyCode: Int,
        isBack: Boolean,
    ): Boolean {
        val act = activity?.takeIf { !it.isFinishing && !it.isDestroyed } ?: return false
        val d = act.dispatchKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, keyCode))
        val u = act.dispatchKeyEvent(KeyEvent(KeyEvent.ACTION_UP, keyCode))
        if (isBack && !d && !u) {
            val handled =
                SafeCatcher.runIsolatedOrDefault(false) {
                    val disp = act.javaClass.getMethod("getOnBackPressedDispatcher").invoke(act)
                    disp?.javaClass?.getMethod("onBackPressed")?.invoke(disp)
                    disp != null
                }
            if (!handled) SafeCatcher.runIsolated { act.onBackPressed() }
        }
        return true
    }

    internal open fun inputText(
        target: UiTargetEntry?,
        text: String,
    ): String? {
        val act = activity?.takeIf { !it.isFinishing && !it.isDestroyed } ?: return null
        val bridge = target?.flutterBridgeRef?.get()
        val flutterId = target?.flutterVirtualId ?: -1
        if (bridge != null && flutterId >= 0 && FlutterSemanticsBridge.performSetText(bridge, flutterId, text)) {
            return "flutter_semantics_set_text"
        }
        val candidate = (if (target != null) target.viewRef?.get() else act.currentFocus) ?: return null
        return when {
            candidate is EditText -> {
                candidate.requestFocus()
                candidate.setText(text)
                candidate.setSelection(text.length)
                if (target != null) "edit_text" else "focused_edit_text"
            }
            candidate is TextView && candidate.editableText != null -> {
                candidate.requestFocus()
                candidate.text = text
                "text_view"
            }
            else -> {
                val ok =
                    SafeCatcher.runIsolatedOrDefault(false) {
                        candidate.requestFocus()
                        candidate.onCreateInputConnection(EditorInfo())?.commitText(text, 1) == true
                    }
                "input_connection".takeIf { ok }
            }
        }
    }

    internal open fun postOnMain(
        delayMs: Long,
        task: Runnable,
    ): Boolean = handler?.let { if (delayMs <= 0L) it.post(task) else it.postDelayed(task, delayMs) } ?: false

    internal open fun removeMainCallbacks(task: Runnable) {
        handler?.removeCallbacks(task)
    }

    internal open fun uptimeMillis(): Long = SystemClock.uptimeMillis()

    companion object {
        const val ERR_INVALID_ARGUMENT: String = UiProbeModule.ERR_INVALID_ARGUMENT
        const val ERR_NO_FOREGROUND_ACTIVITY: String = "ERR_NO_FOREGROUND_ACTIVITY"
        const val ERR_NODE_NOT_FOUND: String = "ERR_NODE_NOT_FOUND"
        const val ERR_ACTION_TIMEOUT: String = "ERR_ACTION_TIMEOUT"
        const val ERR_ACTION_FAILED: String = "ERR_ACTION_FAILED"
        internal const val TOUCH_TOOL_TYPE: Int = MotionEvent.TOOL_TYPE_FINGER
        internal const val TOUCH_SOURCE: Int = InputDevice.SOURCE_TOUCHSCREEN
        internal const val DEFAULT_TAP_HOLD_MS: Long = 40L
        internal const val BASE_TIMEOUT_HEADROOM_MS: Long = 1_500L
        private const val MSG_NODE_MISSING: String = "Node not found; call ui_dump_hierarchy first."
        private val SWIPE_DIRS: Array<String> = arrayOf("up", "down", "left", "right")
        private val KEY_NAMES: Array<String> =
            "back,enter,delete,backspace,tab,escape,dpad_up,dpad_down,dpad_left,dpad_right".split(',').toTypedArray()
        private val KEY_CODES: IntArray = intArrayOf(4, 66, 67, 67, 61, 111, 19, 20, 21, 22)
    }
}
