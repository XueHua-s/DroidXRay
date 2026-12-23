package io.droidxray.internal.probes.ui

import android.app.Activity
import android.os.Handler
import android.os.Looper
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.SafeCatcher
import io.droidxray.internal.util.optBooleanOrNull
import io.droidxray.internal.util.optIntOrNull
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicReference

/**
 * Domain 6 MCP probe module providing `ui_dump_hierarchy` and `ui_perform_action`
 * (docs/06 §2 tools 14–15).
 *
 * Enforces strict ANR discipline:
 * 1. Brief main-thread hop bounded by [captureTimeoutMs] (default 1500 ms -> `ERR_UI_CAPTURE_TIMEOUT`).
 * 2. Cold-start Flutter semantics retry waits strictly OFF the main thread (`DroidXRayDispatchers.io`).
 * 3. Zero JSON serialization on the main thread; [UiSnapshotJsonSerializer] runs on the caller's
 *    background worker thread after capture completes.
 */
internal class UiProbeModule private constructor(
    private val targetResolver: () -> Any?,
    private val targetCapturer: ((Any, UiCaptureOptions) -> UiCaptureSnapshot)?,
    private val mainThreadRunner: ((timeoutMs: Long, task: () -> UiCaptureSnapshot) -> Result<UiCaptureSnapshot>)?,
    private val captureTimeoutMs: Long,
    private val jsonSerializer: ((UiCaptureSnapshot) -> JSONObject)?,
    private val actionRunnerFactory: ((Any) -> UiActionExecutor)?,
    private val flutterRetryDelayMs: Long,
) {
    private val latestTargets: AtomicReference<Map<String, UiTargetEntry>> = AtomicReference(emptyMap())

    internal constructor(
        foregroundActivityProvider: () -> Activity?,
        mainThreadRunner: ((timeoutMs: Long, task: () -> UiCaptureSnapshot) -> Result<UiCaptureSnapshot>)? = null,
        captureTimeoutMs: Long = DEFAULT_CAPTURE_TIMEOUT_MS,
    ) : this(
        targetResolver = foregroundActivityProvider,
        targetCapturer = null,
        mainThreadRunner = mainThreadRunner,
        captureTimeoutMs = captureTimeoutMs,
        jsonSerializer = null,
        actionRunnerFactory = null,
        flutterRetryDelayMs = DEFAULT_FLUTTER_RETRY_DELAY_MS,
    )

    internal fun tools(): List<McpTool> =
        listOf(
            McpTool(
                name = TOOL_DUMP_HIERARCHY,
                description =
                    "Capture UI hierarchy of foreground Activity merging Android Views, Compose, and Flutter.",
                inputSchema = buildInputSchema(),
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { args -> execute(args) },
            ),
            McpTool(
                name = TOOL_PERFORM_ACTION,
                description =
                    "Perform in-process UI action (tap, long_press, swipe, input_text, key_event) by nodeId or coords.",
                inputSchema = JSONObject(ACTION_SCHEMA_JSON),
                annotations = McpToolAnnotations.MUTATING,
                handler = { args -> executeAction(args) },
            ),
        )

    internal fun execute(arguments: JSONObject): McpToolResult {
        val options =
            parseOptions(arguments)
                ?: return McpToolResult.error(ERR_INVALID_ARGUMENT, "maxDepth must be between 1 and 40.")
        val target = targetResolver()
        if (target == null) {
            latestTargets.set(emptyMap())
            return McpToolResult.success(serialize(UiCaptureSnapshot.empty(null, options)))
        }
        val captureStartNs = System.nanoTime()
        var snapshot =
            runCaptureOnMain(target, options, captureTimeoutMs).getOrElse { err ->
                val code = if (err is TimeoutException) ERR_UI_CAPTURE_TIMEOUT else ERR_UI_CAPTURE_FAILED
                return McpToolResult.error(code, err.message ?: "Failed to capture UI hierarchy.")
            }
        snapshot = retryFlutterSemanticsIfNeeded(target, options, snapshot, captureStartNs)
        latestTargets.set(snapshot.targets)
        return McpToolResult.success(serialize(snapshot))
    }

    internal fun executeAction(arguments: JSONObject): McpToolResult {
        val active =
            targetResolver()
                ?: return McpToolResult.error(UiActionExecutor.ERR_NO_FOREGROUND_ACTIVITY, "No foreground Activity.")
        val executor = actionRunnerFactory?.invoke(active) ?: UiActionExecutor(active as Activity)
        return executor.perform(arguments, latestTargets.get())
    }

    internal fun serialize(snapshot: UiCaptureSnapshot): JSONObject {
        val custom = jsonSerializer
        return if (custom != null) custom(snapshot) else snapshot.toJson()
    }

    private fun retryFlutterSemanticsIfNeeded(
        target: Any,
        options: UiCaptureOptions,
        initial: UiCaptureSnapshot,
        captureStartNs: Long,
    ): UiCaptureSnapshot {
        val onMain =
            try {
                Looper.myLooper() === Looper.getMainLooper()
            } catch (_: Exception) {
                false
            }
        if (onMain) return initial
        var current = initial
        var attempts = 0
        var keepRetrying = true
        while (keepRetrying && current.needsFlutterSemanticsRetry && attempts < FLUTTER_RETRY_MAX_ATTEMPTS) {
            val elapsedMs = (System.nanoTime() - captureStartNs) / 1_000_000L
            val hasBudget = captureTimeoutMs - elapsedMs > flutterRetryDelayMs + MIN_RETRY_CAPTURE_BUDGET_MS
            val slept = hasBudget && sleepOffMain(flutterRetryDelayMs)
            val next =
                if (slept) {
                    val budget =
                        (captureTimeoutMs - (System.nanoTime() - captureStartNs) / 1_000_000L)
                            .coerceAtLeast(MIN_RETRY_CAPTURE_BUDGET_MS)
                    runCaptureOnMain(target, options, budget).getOrNull()
                } else {
                    null
                }
            if (next != null) {
                current = next
                attempts++
            } else {
                keepRetrying = false
            }
        }
        return current
    }

    private fun runCaptureOnMain(
        target: Any,
        options: UiCaptureOptions,
        timeoutMs: Long,
    ): Result<UiCaptureSnapshot> =
        try {
            val runner = mainThreadRunner
            if (runner != null) {
                runner(timeoutMs) {
                    targetCapturer?.invoke(target, options)
                        ?: ViewHierarchyCapturer.capture(target as Activity, options)
                }
            } else {
                runOnAndroidMainThread(target as Activity, options, timeoutMs)
            }
        } catch (err: Exception) {
            Result.failure(err)
        }

    private fun runOnAndroidMainThread(
        activity: Activity,
        options: UiCaptureOptions,
        timeoutMs: Long,
    ): Result<UiCaptureSnapshot> {
        val mainLooper = Looper.getMainLooper()
        if (Looper.myLooper() === mainLooper) return captureIsolated(activity, options)
        val latch = CountDownLatch(1)
        val outcome = AtomicReference<Result<UiCaptureSnapshot>?>()
        val posted =
            Handler(mainLooper).post {
                outcome.compareAndSet(null, captureIsolated(activity, options))
                latch.countDown()
            }
        if (!posted) return Result.failure(IllegalStateException("Unable to post UI capture task."))
        val completed =
            try {
                latch.await(timeoutMs, TimeUnit.MILLISECONDS)
            } catch (ie: InterruptedException) {
                Thread.currentThread().interrupt()
                return Result.failure(ie)
            }
        return if (!completed) {
            Result.failure(TimeoutException("UI hierarchy capture timed out."))
        } else {
            outcome.get() ?: Result.failure(IllegalStateException("UI capture produced no result."))
        }
    }

    private fun captureIsolated(
        activity: Activity,
        options: UiCaptureOptions,
    ): Result<UiCaptureSnapshot> = SafeCatcher.runIsolated { ViewHierarchyCapturer.capture(activity, options) }

    private fun sleepOffMain(delayMs: Long): Boolean {
        if (delayMs <= 0L) return true
        return try {
            Thread.sleep(delayMs)
            true
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
            false
        }
    }

    private fun parseOptions(arguments: JSONObject): UiCaptureOptions? {
        val maxDepth =
            if (!arguments.has("maxDepth") || arguments.isNull("maxDepth")) {
                UiCaptureOptions.DEFAULT_MAX_DEPTH
            } else {
                val parsed = arguments.optIntOrNull("maxDepth")
                if (parsed == null || parsed !in UiCaptureOptions.MIN_DEPTH..UiCaptureOptions.MAX_DEPTH) return null
                parsed
            }
        return UiCaptureOptions(
            maxDepth = maxDepth,
            onlyVisible = arguments.optBooleanOrNull("onlyVisible") ?: true,
            includeComposeUnmerged = arguments.optBooleanOrNull("includeComposeUnmerged") ?: false,
        )
    }

    companion object {
        const val TOOL_DUMP_HIERARCHY: String = "ui_dump_hierarchy"
        const val TOOL_PERFORM_ACTION: String = "ui_perform_action"
        const val DEFAULT_CAPTURE_TIMEOUT_MS: Long = 1_500L
        internal const val DEFAULT_FLUTTER_RETRY_DELAY_MS: Long = 120L
        private const val FLUTTER_RETRY_MAX_ATTEMPTS: Int = 2
        private const val MIN_RETRY_CAPTURE_BUDGET_MS: Long = 100L

        const val ERR_INVALID_ARGUMENT: String = "ERR_INVALID_ARGUMENT"
        const val ERR_UI_CAPTURE_TIMEOUT: String = "ERR_UI_CAPTURE_TIMEOUT"
        const val ERR_UI_CAPTURE_FAILED: String = "ERR_UI_CAPTURE_FAILED"

        private const val DUMP_SCHEMA_JSON: String =
            "{\"type\":\"object\",\"properties\":{" +
                "\"maxDepth\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":40,\"default\":18}," +
                "\"onlyVisible\":{\"type\":\"boolean\",\"default\":true}," +
                "\"includeComposeUnmerged\":{\"type\":\"boolean\",\"default\":false}}}"

        private const val ACTION_SCHEMA_JSON: String =
            "{\"type\":\"object\",\"required\":[\"action\"],\"properties\":{" +
                "\"action\":{\"type\":\"string\",\"enum\":[\"tap\",\"long_press\",\"swipe\"," +
                "\"input_text\",\"key_event\"]}," +
                "\"nodeId\":{\"type\":\"string\"},\"x\":{\"type\":\"integer\"},\"y\":{\"type\":\"integer\"}," +
                "\"endX\":{\"type\":\"integer\"},\"endY\":{\"type\":\"integer\"}," +
                "\"direction\":{\"type\":\"string\",\"enum\":[\"up\",\"down\",\"left\",\"right\"]}," +
                "\"durationMs\":{\"type\":\"integer\",\"minimum\":50,\"maximum\":2000}," +
                "\"text\":{\"type\":\"string\"}," +
                "\"key\":{\"type\":\"string\",\"enum\":[\"back\",\"enter\",\"delete\",\"tab\",\"escape\"," +
                "\"dpad_up\",\"dpad_down\",\"dpad_left\",\"dpad_right\"]}}}"

        internal fun <T : Any> forTesting(
            targetResolver: () -> T?,
            targetCapturer: (T, UiCaptureOptions) -> UiCaptureSnapshot,
            mainThreadRunner: (timeoutMs: Long, task: () -> UiCaptureSnapshot) -> Result<UiCaptureSnapshot>,
            captureTimeoutMs: Long = DEFAULT_CAPTURE_TIMEOUT_MS,
            jsonSerializer: (UiCaptureSnapshot) -> JSONObject = UiSnapshotJsonSerializer::toJson,
            actionDriverFactory: ((T) -> UiActionExecutor)? = null,
            flutterRetryDelayMs: Long = 0L,
        ): UiProbeModule =
            UiProbeModule(
                targetResolver = targetResolver,
                targetCapturer = { target, options ->
                    @Suppress("UNCHECKED_CAST")
                    targetCapturer(target as T, options)
                },
                mainThreadRunner = mainThreadRunner,
                captureTimeoutMs = captureTimeoutMs,
                jsonSerializer = jsonSerializer,
                actionRunnerFactory =
                    actionDriverFactory?.let { factory ->
                        { target ->
                            @Suppress("UNCHECKED_CAST")
                            factory(target as T)
                        }
                    },
                flutterRetryDelayMs = flutterRetryDelayMs,
            )

        internal fun buildInputSchema(): JSONObject = JSONObject(DUMP_SCHEMA_JSON)
    }
}
