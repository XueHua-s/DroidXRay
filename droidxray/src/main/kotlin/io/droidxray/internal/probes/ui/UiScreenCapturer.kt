package io.droidxray.internal.probes.ui

import android.annotation.TargetApi
import android.app.Activity
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.Process
import android.util.TypedValue
import android.view.PixelCopy
import android.view.View
import android.view.Window
import io.droidxray.internal.util.SafeCatcher
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

/**
 * Encoded screenshot response produced by [UiScreenCapturer].
 */
internal class UiScreenshotPayload(
    val bytes: ByteArray,
    val contentType: String = UiScreenCapturer.CONTENT_TYPE_WEBP,
    val screenWidth: Int,
    val screenHeight: Int,
    val scaledWidth: Int,
    val scaledHeight: Int,
    val captureMode: String,
    val durationMs: Long,
)

internal class ScaledDimensions(
    val width: Int,
    val height: Int,
)

/**
 * Zero-root in-process window screenshot capturer supporting both active-screen hardware surfaces
 * (`pixel_copy` on API 26+) and locked/dozing stopped windows (`software_canvas` fallback).
 *
 * Strict ANR invariant: WebP compression and `Bitmap` allocation/recycling NEVER execute on the
 * main thread — only a bounded `decorView.draw(canvas)` fallback (or fast metadata read) hops to
 * the main looper, while encoding always runs on the caller's `DroidXRayDispatchers.io` thread.
 */
internal object UiScreenCapturer {
    const val DEFAULT_MAX_WIDTH: Int = 540
    const val MIN_MAX_WIDTH: Int = 240
    const val MAX_MAX_WIDTH: Int = 1_080

    const val DEFAULT_QUALITY: Int = 78
    const val MIN_QUALITY: Int = 40
    const val MAX_QUALITY: Int = 92

    const val CONTENT_TYPE_WEBP: String = "image/webp"
    const val CAPTURE_MODE_PIXEL_COPY: String = "pixel_copy"
    const val CAPTURE_MODE_SOFTWARE_CANVAS: String = "software_canvas"

    private const val PIXEL_COPY_TIMEOUT_MS: Long = 400L
    private const val MAIN_THREAD_DRAW_TIMEOUT_MS: Long = 1_000L
    private const val PIXEL_COPY_THREAD_NAME: String = "DroidXRay-PixelCopy"
    private const val DEFAULT_ENCODE_BUFFER_BYTES: Int = 32 * 1024
    private const val OPAQUE_ALPHA: Int = 0xFF
    private const val FALLBACK_DARK_BACKGROUND: Int = 0xFF121212.toInt()
    private const val FALLBACK_LIGHT_BACKGROUND: Int = 0xFFFFFFFF.toInt()

    internal const val DRAW_STATE_PENDING: Int = 0
    internal const val DRAW_STATE_RUNNING: Int = 1
    internal const val DRAW_STATE_DONE: Int = 2
    internal const val DRAW_STATE_ABORTED: Int = 3
    internal const val DRAW_STATE_TIMED_OUT: Int = 4

    private const val PIXEL_COPY_SUCCESS: Int = 0
    private const val PIXEL_COPY_FAILED: Int = 1
    private const val PIXEL_COPY_TIMED_OUT: Int = 2

    private val pixelCopyLock = Any()

    @Volatile
    private var cachedPixelCopyHandler: Handler? = null

    internal fun clampMaxWidth(raw: Int?): Int = (raw ?: DEFAULT_MAX_WIDTH).coerceIn(MIN_MAX_WIDTH, MAX_MAX_WIDTH)

    internal fun clampQuality(raw: Int?): Int = (raw ?: DEFAULT_QUALITY).coerceIn(MIN_QUALITY, MAX_QUALITY)

    internal fun computeScaledDimensions(
        screenWidth: Int,
        screenHeight: Int,
        maxWidth: Int = DEFAULT_MAX_WIDTH,
    ): ScaledDimensions? {
        if (screenWidth <= 0 || screenHeight <= 0) {
            return null
        }
        val clampedMax = clampMaxWidth(maxWidth)
        if (screenWidth <= clampedMax) {
            return ScaledDimensions(width = screenWidth, height = screenHeight)
        }
        val scaledHeight =
            Math
                .round(screenHeight.toDouble() * clampedMax.toDouble() / screenWidth.toDouble())
                .toInt()
                .coerceAtLeast(1)
        return ScaledDimensions(width = clampedMax, height = scaledHeight)
    }

    internal fun capture(
        activity: Activity,
        maxWidth: Int = DEFAULT_MAX_WIDTH,
        quality: Int = DEFAULT_QUALITY,
    ): UiScreenshotPayload? {
        val startNs = System.nanoTime()
        val clampedMaxWidth = clampMaxWidth(maxWidth)
        val clampedQuality = clampQuality(quality)

        val target = readWindowTargetOnMain(activity) ?: return null
        val scaled = computeScaledDimensions(target.screenWidth, target.screenHeight, clampedMaxWidth) ?: return null
        val modeOut = arrayOfNulls<String>(1)
        val bitmap = captureBitmap(target, scaled, modeOut) ?: return null
        val captureMode = modeOut[0] ?: CAPTURE_MODE_SOFTWARE_CANVAS

        val encodedBytes =
            try {
                encodeWebp(bitmap, clampedQuality)
            } finally {
                SafeCatcher.runIsolated { bitmap.recycle() }
            }
        return encodedBytes?.let { bytes ->
            UiScreenshotPayload(
                bytes = bytes,
                contentType = CONTENT_TYPE_WEBP,
                screenWidth = target.screenWidth,
                screenHeight = target.screenHeight,
                scaledWidth = scaled.width,
                scaledHeight = scaled.height,
                captureMode = captureMode,
                durationMs = elapsedMillis(startNs),
            )
        }
    }

    private fun captureBitmap(
        target: WindowCaptureTarget,
        scaled: ScaledDimensions,
        modeOut: Array<String?>,
    ): Bitmap? {
        var reusableBitmap: Bitmap? = null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && target.isShown) {
            val pixelCopyBitmap =
                SafeCatcher.runIsolatedOrNull {
                    Bitmap.createBitmap(scaled.width, scaled.height, Bitmap.Config.ARGB_8888)
                } ?: return null
            when (captureViaPixelCopy(target.window, pixelCopyBitmap)) {
                PIXEL_COPY_SUCCESS -> {
                    modeOut[0] = CAPTURE_MODE_PIXEL_COPY
                    return pixelCopyBitmap
                }
                PIXEL_COPY_FAILED -> reusableBitmap = pixelCopyBitmap
                else -> reusableBitmap = null
            }
        }

        val softwareBitmap =
            reusableBitmap
                ?: SafeCatcher.runIsolatedOrNull {
                    Bitmap.createBitmap(scaled.width, scaled.height, Bitmap.Config.ARGB_8888)
                }
                ?: return null

        return when (captureViaSoftwareCanvas(target, softwareBitmap, scaled)) {
            SoftwareCanvasOutcome.SUCCESS -> {
                modeOut[0] = CAPTURE_MODE_SOFTWARE_CANVAS
                softwareBitmap
            }
            SoftwareCanvasOutcome.FAILED_CALLER_OWNS -> {
                SafeCatcher.runIsolated { softwareBitmap.recycle() }
                null
            }
            SoftwareCanvasOutcome.TIMED_OUT_MAIN_OWNS -> null
        }
    }

    private fun readWindowTargetOnMain(activity: Activity): WindowCaptureTarget? {
        val mainLooper = Looper.getMainLooper()
        if (Looper.myLooper() === mainLooper) {
            return inspectWindowTarget(activity)
        }
        val latch = CountDownLatch(1)
        val ref = AtomicReference<WindowCaptureTarget?>()
        val posted =
            Handler(mainLooper).post {
                ref.set(inspectWindowTarget(activity))
                latch.countDown()
            }
        if (!posted || !awaitLatch(latch, MAIN_THREAD_DRAW_TIMEOUT_MS)) {
            return null
        }
        return ref.get()
    }

    private fun inspectWindowTarget(activity: Activity): WindowCaptureTarget? =
        SafeCatcher.runIsolatedOrNull {
            if (activity.isFinishing || activity.isDestroyed) {
                return@runIsolatedOrNull null
            }
            val window = activity.window ?: return@runIsolatedOrNull null
            val decorView = window.decorView
            val width = decorView.width
            val height = decorView.height
            if (width <= 0 || height <= 0) {
                return@runIsolatedOrNull null
            }
            WindowCaptureTarget(
                window = window,
                decorView = decorView,
                screenWidth = width,
                screenHeight = height,
                isShown = decorView.isShown,
                baseBackgroundColor = resolveBaseBackgroundColor(activity, decorView),
            )
        }

    /**
     * Requests a hardware surface copy via [PixelCopy] using an atomic [ownershipSettled] CAS
     * to guarantee mutually exclusive `Bitmap.recycle()` ownership across the caller and the
     * async PixelCopy callback thread.
     *
     * Native crash invariant: recycling [bitmap] on the caller thread after a timeout while
     * `libhwui`/`PixelCopy` is still writing into its native pixel buffer triggers `SIGSEGV`.
     * When the caller times out first (`ownershipSettled`: `false -> true`), it returns
     * [PIXEL_COPY_TIMED_OUT] without touching [bitmap] and transfers disposal to the
     * late callback, which observes CAS failure and safely recycles [bitmap] once PixelCopy exits.
     */
    @TargetApi(Build.VERSION_CODES.O)
    private fun captureViaPixelCopy(
        window: Window,
        bitmap: Bitmap,
    ): Int {
        val latch = CountDownLatch(1)
        val copyResult = AtomicInteger(PixelCopy.ERROR_UNKNOWN)
        val ownershipSettled = AtomicBoolean(false)
        val listener =
            PixelCopy.OnPixelCopyFinishedListener { result ->
                copyResult.set(result)
                val callerTimedOut = !ownershipSettled.compareAndSet(false, true)
                latch.countDown()
                if (callerTimedOut) {
                    SafeCatcher.runIsolated { bitmap.recycle() }
                }
            }
        val requested =
            SafeCatcher
                .runIsolated {
                    PixelCopy.request(window, bitmap, listener, getPixelCopyHandler())
                    true
                }.getOrDefault(false)
        if (!requested) {
            return PIXEL_COPY_FAILED
        }
        val completed = awaitLatch(latch, PIXEL_COPY_TIMEOUT_MS)
        if (!completed && ownershipSettled.compareAndSet(false, true)) {
            return PIXEL_COPY_TIMED_OUT
        }
        return if (copyResult.get() == PixelCopy.SUCCESS) {
            PIXEL_COPY_SUCCESS
        } else {
            PIXEL_COPY_FAILED
        }
    }

    /**
     * Software fallback rendering `decorView.draw(canvas)` on the main looper with a 5-state CAS
     * machine ([DRAW_STATE_PENDING] -> [DRAW_STATE_RUNNING] -> [DRAW_STATE_DONE] /
     * [DRAW_STATE_ABORTED] / [DRAW_STATE_TIMED_OUT]) preventing native `SIGSEGV` on timeout.
     *
     * Ownership transitions:
     * - Timeout before main runs (`PENDING -> ABORTED`): main skips drawing; caller recycles [bitmap].
     * - Timeout mid-draw (`RUNNING -> TIMED_OUT`): caller abandons [bitmap] without recycling; main
     *   observes CAS failure when `draw()` finishes and recycles [bitmap] safely on the UI thread.
     */
    private fun captureViaSoftwareCanvas(
        target: WindowCaptureTarget,
        bitmap: Bitmap,
        scaled: ScaledDimensions,
    ): SoftwareCanvasOutcome {
        val mainLooper = Looper.getMainLooper()
        if (Looper.myLooper() === mainLooper) {
            val ok = drawDecorViewToBitmap(target, bitmap, scaled)
            return if (ok) SoftwareCanvasOutcome.SUCCESS else SoftwareCanvasOutcome.FAILED_CALLER_OWNS
        }
        val latch = CountDownLatch(1)
        val state = AtomicInteger(DRAW_STATE_PENDING)
        val succeeded = AtomicBoolean(false)
        val posted =
            Handler(mainLooper).post {
                if (!state.compareAndSet(DRAW_STATE_PENDING, DRAW_STATE_RUNNING)) {
                    return@post
                }
                val ok = drawDecorViewToBitmap(target, bitmap, scaled)
                succeeded.set(ok)
                val callerTimedOut = !state.compareAndSet(DRAW_STATE_RUNNING, DRAW_STATE_DONE)
                latch.countDown()
                if (callerTimedOut) {
                    SafeCatcher.runIsolated { bitmap.recycle() }
                }
            }
        if (!posted) {
            return SoftwareCanvasOutcome.FAILED_CALLER_OWNS
        }
        val completed = awaitLatch(latch, MAIN_THREAD_DRAW_TIMEOUT_MS)
        return resolveSoftwareCanvasOutcome(completed, state, succeeded)
    }

    internal fun resolveSoftwareCanvasOutcome(
        completed: Boolean,
        state: AtomicInteger,
        succeeded: AtomicBoolean,
    ): SoftwareCanvasOutcome {
        if (!completed) {
            if (state.compareAndSet(DRAW_STATE_PENDING, DRAW_STATE_ABORTED)) {
                return SoftwareCanvasOutcome.FAILED_CALLER_OWNS
            }
            if (state.compareAndSet(DRAW_STATE_RUNNING, DRAW_STATE_TIMED_OUT)) {
                return SoftwareCanvasOutcome.TIMED_OUT_MAIN_OWNS
            }
        }
        return if (succeeded.get()) SoftwareCanvasOutcome.SUCCESS else SoftwareCanvasOutcome.FAILED_CALLER_OWNS
    }

    private fun drawDecorViewToBitmap(
        target: WindowCaptureTarget,
        bitmap: Bitmap,
        scaled: ScaledDimensions,
    ): Boolean =
        SafeCatcher
            .runIsolated {
                val canvas = Canvas(bitmap)
                canvas.drawColor(target.baseBackgroundColor)
                canvas.save()
                val scaleX = scaled.width.toFloat() / target.screenWidth.toFloat()
                val scaleY = scaled.height.toFloat() / target.screenHeight.toFloat()
                canvas.scale(scaleX, scaleY)
                target.decorView.draw(canvas)
                canvas.restore()
                true
            }.getOrDefault(false)

    private fun resolveBaseBackgroundColor(
        activity: Activity,
        decorView: View,
    ): Int {
        val decorBg = decorView.background
        if (decorBg is ColorDrawable && Color.alpha(decorBg.color) == OPAQUE_ALPHA) {
            return decorBg.color
        }
        val typedValue = TypedValue()
        val resolved =
            SafeCatcher.runIsolatedOrDefault(false) {
                activity.theme?.resolveAttribute(android.R.attr.windowBackground, typedValue, true) == true
            }
        if (resolved && isColorType(typedValue.type) && Color.alpha(typedValue.data) == OPAQUE_ALPHA) {
            return typedValue.data
        }
        val isNightMode =
            SafeCatcher.runIsolatedOrDefault(false) {
                val uiMode = activity.resources?.configuration?.uiMode ?: 0
                (uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
            }
        return if (isNightMode) FALLBACK_DARK_BACKGROUND else FALLBACK_LIGHT_BACKGROUND
    }

    private fun isColorType(t: Int): Boolean = t in TypedValue.TYPE_FIRST_COLOR_INT..TypedValue.TYPE_LAST_COLOR_INT

    private fun encodeWebp(
        bitmap: Bitmap,
        quality: Int,
    ): ByteArray? =
        SafeCatcher.runIsolatedOrNull {
            val out = ByteArrayOutputStream(DEFAULT_ENCODE_BUFFER_BYTES)
            val compressed = bitmap.compress(webpFormat(), quality, out)
            if (compressed && out.size() > 0) out.toByteArray() else null
        }

    internal fun webpFormat(): Bitmap.CompressFormat =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Bitmap.CompressFormat.WEBP_LOSSY
        } else {
            @Suppress("DEPRECATION")
            Bitmap.CompressFormat.WEBP
        }

    private fun getPixelCopyHandler(): Handler {
        cachedPixelCopyHandler?.let { return it }
        return synchronized(pixelCopyLock) {
            cachedPixelCopyHandler ?: run {
                val thread =
                    HandlerThread(PIXEL_COPY_THREAD_NAME, Process.THREAD_PRIORITY_BACKGROUND).apply {
                        isDaemon = true
                        start()
                    }
                Handler(thread.looper).also { cachedPixelCopyHandler = it }
            }
        }
    }

    private fun awaitLatch(
        latch: CountDownLatch,
        timeoutMs: Long,
    ): Boolean =
        try {
            latch.await(timeoutMs, TimeUnit.MILLISECONDS)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
            false
        }

    private fun elapsedMillis(startNs: Long): Long = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(0L)

    private class WindowCaptureTarget(
        val window: Window,
        val decorView: View,
        val screenWidth: Int,
        val screenHeight: Int,
        val isShown: Boolean,
        val baseBackgroundColor: Int,
    )

    internal enum class SoftwareCanvasOutcome {
        SUCCESS,
        FAILED_CALLER_OWNS,
        TIMED_OUT_MAIN_OWNS,
    }
}
