package io.droidmcp

import android.content.Context

@Suppress("UNUSED_PARAMETER", "UnusedParameter")
public object DroidMcp {
    public fun configure(block: DroidMcpConfig.Builder.() -> Unit) {
        // Release no-op: erased by R8 via consumer-rules.pro.
    }

    public fun start(context: Context) {
        // Release no-op: erased by R8 via consumer-rules.pro.
    }

    public fun stop() {
        // Release no-op: erased by R8 via consumer-rules.pro.
    }

    public val isRunning: Boolean
        get() = false

    public val activePort: Int
        get() = -1

    public fun registerCustomTool(
        name: String,
        description: String,
        inputJsonSchema: String = """{"type":"object","properties":{}}""",
        handler: suspend (argumentsJson: String) -> String,
    ) {
        // Release no-op: erased by R8 via consumer-rules.pro.
    }
}
