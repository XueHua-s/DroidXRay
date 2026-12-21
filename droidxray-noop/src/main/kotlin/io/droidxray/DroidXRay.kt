package io.droidxray

import android.content.Context

/**
 * Release no-op mirror of [DroidXRay]. Performs zero I/O, socket, reflection, or thread work.
 *
 * `Unit`-returning methods are stripped by R8 via `consumer-rules.pro`.
 */
@Suppress("UNUSED_PARAMETER", "UnusedParameter")
public object DroidXRay {
    /** No-op in Release builds (erased by R8). */
    public fun configure(block: DroidXRayConfig.Builder.() -> Unit) {
        // Release no-op: erased by R8 via consumer-rules.pro.
    }

    /** Idempotent no-op in Release builds (erased by R8). */
    public fun start(context: Context) {
        // Release no-op: erased by R8 via consumer-rules.pro.
    }

    /** No-op in Release builds (erased by R8). */
    public fun stop() {
        // Release no-op: erased by R8 via consumer-rules.pro.
    }

    /** Always returns `false` in `droidxray-noop`. */
    public val isRunning: Boolean
        get() = false

    /** Always returns `-1` in `droidxray-noop`. */
    public val activePort: Int
        get() = -1

    /**
     * No-op in Release builds (erased by R8).
     *
     * @param name Tool identifier matching `^[a-z][a-z0-9_]{2,48}$`.
     * @param description Tool description (ignored in Release).
     * @param inputJsonSchema JSON Schema string (ignored in Release).
     * @param handler Suspending handler (never invoked in Release).
     */
    public fun registerCustomTool(
        name: String,
        description: String,
        inputJsonSchema: String = """{"type":"object","properties":{}}""",
        handler: suspend (argumentsJson: String) -> String,
    ) {
        // Release no-op: erased by R8 via consumer-rules.pro.
    }
}
