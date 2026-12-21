package io.droidxray.internal.probes.ui

import android.app.Activity
import android.os.Handler
import android.os.Looper
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher
import io.droidxray.internal.util.optBooleanOrNull
import io.droidxray.internal.util.optIntOrNull
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicReference

/**
 * Domain 6 MCP probe module providing the `ui_dump_hierarchy` tool (docs/06 §2 tool 14).
 *
 * Enforces strict ANR discipline:
 * 1. Brief main-thread hop bounded by [captureTimeoutMs] (default 1500 ms -> `ERR_UI_CAPTURE_TIMEOUT`).
 * 2. Zero JSON serialization on the main thread; [UiSnapshotJsonSerializer] runs on the caller's
 *    background worker thread (`DroidXRayDispatchers.io`) after main-thread capture completes.
 */
internal class UiProbeModule private constructor(
    private val targetResolver: () -> Any?,
    private val targetCapturer: (Any, UiCaptureOptions) -> UiCaptureSnapshot,
    private val mainThreadRunner: (timeoutMs: Long, task: () -> UiCaptureSnapshot) -> Result<UiCaptureSnapshot>,
    private val captureTimeoutMs: Long,
    private val jsonSerializer: (UiCaptureSnapshot) -> JSONObject,
) {
    internal constructor(
        foregroundActivityProvider: () -> Activity?,
        mainThreadRunner: (timeoutMs: Long, task: () -> UiCaptureSnapshot) -> Result<UiCaptureSnapshot> =
            defaultMainThreadRunner(),
        captureTimeoutMs: Long = DEFAULT_CAPTURE_TIMEOUT_MS,
    ) : this(
        targetResolver = foregroundActivityProvider,
        targetCapturer = { target, options -> ViewHierarchyCapturer.capture(target as Activity, options) },
        mainThreadRunner = mainThreadRunner,
        captureTimeoutMs = captureTimeoutMs,
        jsonSerializer = UiSnapshotJsonSerializer::toJson,
    )

    internal fun tools(): List<McpTool> = listOf(buildDumpHierarchyTool())

    internal fun execute(arguments: JSONObject): McpToolResult {
        val parsed = parseOptions(arguments)
        val error = parsed.error
        if (error != null) {
            return error
        }
        val options = parsed.options!!

        val target = targetResolver()
        if (target == null) {
            val emptySnapshot = UiCaptureSnapshot.empty(foregroundActivity = null, options = options)
            return McpToolResult.success(jsonSerializer(emptySnapshot))
        }

        val captureResult =
            SafeCatcher
                .runIsolated {
                    mainThreadRunner(captureTimeoutMs) {
                        targetCapturer(target, options)
                    }
                }.getOrElse { err ->
                    Result.failure(err)
                }

        val snapshot =
            captureResult.getOrElse { err ->
                return if (err is TimeoutException) {
                    McpToolResult.error(
                        code = ERR_UI_CAPTURE_TIMEOUT,
                        message = "UI hierarchy capture timed out after ${captureTimeoutMs}ms.",
                    )
                } else {
                    McpToolResult.error(
                        code = ERR_UI_CAPTURE_FAILED,
                        message = err.message ?: "Failed to capture foreground UI hierarchy.",
                    )
                }
            }

        // JSON serialization always happens here on the caller's background thread, never on main.
        val payload = jsonSerializer(snapshot)
        return McpToolResult.success(payload)
    }

    private fun parseOptions(arguments: JSONObject): ParsedOptions {
        val maxDepth =
            if (!arguments.has("maxDepth") || arguments.isNull("maxDepth")) {
                UiCaptureOptions.DEFAULT_MAX_DEPTH
            } else {
                val parsed = arguments.optIntOrNull("maxDepth")
                if (parsed == null || parsed !in UiCaptureOptions.MIN_DEPTH..UiCaptureOptions.MAX_DEPTH) {
                    return ParsedOptions(
                        error =
                            McpToolResult.error(
                                code = ERR_INVALID_ARGUMENT,
                                message =
                                    "maxDepth must be an integer between " +
                                        "${UiCaptureOptions.MIN_DEPTH} and ${UiCaptureOptions.MAX_DEPTH}.",
                            ),
                    )
                }
                parsed
            }

        val onlyVisible = arguments.optBooleanOrNull("onlyVisible") ?: true
        val includeComposeUnmerged = arguments.optBooleanOrNull("includeComposeUnmerged") ?: false
        return ParsedOptions(
            options =
                UiCaptureOptions(
                    maxDepth = maxDepth,
                    onlyVisible = onlyVisible,
                    includeComposeUnmerged = includeComposeUnmerged,
                ),
        )
    }

    private fun buildDumpHierarchyTool(): McpTool =
        McpTool(
            name = TOOL_DUMP_HIERARCHY,
            description =
                "Capture a compact UI hierarchy snapshot of the foreground Activity merging Android " +
                    "Views and Jetpack Compose Semantics nodes with text, IDs, testTags, bounds, and state.",
            inputSchema = buildInputSchema(),
            annotations = McpToolAnnotations.READ_ONLY,
            handler = { args -> execute(args) },
        )

    private class ParsedOptions(
        val options: UiCaptureOptions? = null,
        val error: McpToolResult? = null,
    )

    companion object {
        const val TOOL_DUMP_HIERARCHY: String = "ui_dump_hierarchy"
        const val DEFAULT_CAPTURE_TIMEOUT_MS: Long = 1_500L

        const val ERR_INVALID_ARGUMENT: String = "ERR_INVALID_ARGUMENT"
        const val ERR_UI_CAPTURE_TIMEOUT: String = "ERR_UI_CAPTURE_TIMEOUT"
        const val ERR_UI_CAPTURE_FAILED: String = "ERR_UI_CAPTURE_FAILED"

        internal fun <T : Any> forTesting(
            targetResolver: () -> T?,
            targetCapturer: (T, UiCaptureOptions) -> UiCaptureSnapshot,
            mainThreadRunner: (timeoutMs: Long, task: () -> UiCaptureSnapshot) -> Result<UiCaptureSnapshot>,
            captureTimeoutMs: Long = DEFAULT_CAPTURE_TIMEOUT_MS,
            jsonSerializer: (UiCaptureSnapshot) -> JSONObject = UiSnapshotJsonSerializer::toJson,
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
            )

        internal fun defaultMainThreadRunner(): (Long, () -> UiCaptureSnapshot) -> Result<UiCaptureSnapshot> =
            { timeoutMs, task ->
                runOnAndroidMainThread(timeoutMs, task)
            }

        private fun runOnAndroidMainThread(
            timeoutMs: Long,
            task: () -> UiCaptureSnapshot,
        ): Result<UiCaptureSnapshot> {
            val mainLooper = Looper.getMainLooper()
            if (Looper.myLooper() === mainLooper) {
                return SafeCatcher.runIsolated(task)
            }
            val latch = CountDownLatch(1)
            val outcome = AtomicReference<Result<UiCaptureSnapshot>?>()
            val posted =
                Handler(mainLooper).post {
                    outcome.compareAndSet(null, SafeCatcher.runIsolated(task))
                    latch.countDown()
                }
            if (!posted) {
                return Result.failure(IllegalStateException("Unable to post UI capture task to main looper."))
            }
            val completed =
                try {
                    latch.await(timeoutMs, TimeUnit.MILLISECONDS)
                } catch (ie: InterruptedException) {
                    Thread.currentThread().interrupt()
                    return Result.failure(ie)
                }
            return if (!completed) {
                Result.failure(TimeoutException("UI hierarchy capture timed out after ${timeoutMs}ms"))
            } else {
                outcome.get() ?: Result.failure(IllegalStateException("UI capture produced no result"))
            }
        }

        internal fun buildInputSchema(): JSONObject =
            JsonHelpers.obj {
                put("type", "object")
                putObject("properties") {
                    putObject("maxDepth") {
                        put("type", "integer")
                        put("minimum", UiCaptureOptions.MIN_DEPTH)
                        put("maximum", UiCaptureOptions.MAX_DEPTH)
                        put("default", UiCaptureOptions.DEFAULT_MAX_DEPTH)
                    }
                    putObject("onlyVisible") {
                        put("type", "boolean")
                        put("default", true)
                    }
                    putObject("includeComposeUnmerged") {
                        put("type", "boolean")
                        put("default", false)
                    }
                }
            }
    }
}
