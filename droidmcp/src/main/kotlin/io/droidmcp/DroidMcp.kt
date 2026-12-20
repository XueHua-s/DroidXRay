package io.droidmcp

import android.content.Context
import io.droidmcp.internal.DroidMcpRuntime

/**
 * Primary zero-third-party-dependency entry point for DroidMCP.
 *
 * All optional ecosystem bridges (`DroidMcpOkHttp`, `DroidMcpDataStore`, `DroidMcpSqlite`) are
 * physically isolated into dedicated facades so host apps missing those libraries never encounter
 * `NoClassDefFoundError` when interacting with `DroidMcp`.
 */
public object DroidMcp {
    /**
     * Updates runtime configuration. Can be invoked at any time (for example in `Application.onCreate`).
     *
     * If the server has already started via App Startup and the bind address or port changes, the
     * runtime smoothly rebinds the socket.
     */
    public fun configure(block: DroidMcpConfig.Builder.() -> Unit) {
        val builder = DroidMcpConfig.Builder()
        builder.block()
        DroidMcpRuntime.configure(builder.build())
    }

    /**
     * Manually starts the embedded HTTP & MCP server (only needed when the host disables
     * `DroidMcpInitializer` in `AndroidManifest.xml`).
     *
     * Idempotent: repeated calls do not rebind the port or start duplicate servers.
     */
    public fun start(context: Context) {
        DroidMcpRuntime.start(context)
    }

    /**
     * Manually stops the embedded HTTP & MCP server and clears in-memory ring buffers.
     */
    public fun stop() {
        DroidMcpRuntime.stop()
    }

    /**
     * Whether the embedded debug server is currently listening. Always returns `false` in `droidmcp-noop`.
     */
    public val isRunning: Boolean
        get() = DroidMcpRuntime.isRunning

    /**
     * The actual local TCP port currently bound by the debug server, or `-1` when stopped (or in `droidmcp-noop`).
     */
    public val activePort: Int
        get() = DroidMcpRuntime.activePort

    /**
     * Registers a host-defined custom MCP tool exposed to connected AI coding assistants.
     *
     * @param name Tool identifier matching `^[a-z][a-z0-9_]{2,48}$`.
     * @param description Clear description explaining when and how an AI assistant should call this tool.
     * @param inputJsonSchema JSON Schema object string describing expected tool arguments.
     * @param handler Suspending callback receiving the raw JSON arguments object string and returning text output.
     */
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
