package io.droidmcp

import android.content.Context
import io.droidmcp.internal.DroidMcpRuntime

public object DroidMcp {
    public fun configure(block: DroidMcpConfig.Builder.() -> Unit) {
        val builder = DroidMcpConfig.Builder()
        builder.block()
        DroidMcpRuntime.configure(builder.build())
    }

    public fun start(context: Context) {
        DroidMcpRuntime.start(context)
    }

    public fun stop() {
        DroidMcpRuntime.stop()
    }

    public val isRunning: Boolean
        get() = DroidMcpRuntime.isRunning

    public val activePort: Int
        get() = DroidMcpRuntime.activePort

    public fun registerCustomTool(
        name: String,
        description: String,
        inputJsonSchema: String = """{"type":"object","properties":{}}""",
        handler: suspend (argumentsJson: String) -> String,
    ) {
        DroidMcpRuntime.registerCustomTool(
            name = name,
            description = description,
            inputJsonSchema = inputJsonSchema,
            handler = handler,
        )
    }
}
