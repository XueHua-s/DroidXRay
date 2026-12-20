package io.droidmcp.internal

import android.content.Context
import io.droidmcp.DroidMcpConfig

/**
 * Minimal runtime seam stubbed in Wave 2 (`api-parity`) and implemented by `runtime-probes`.
 * Intentionally references zero `compileOnly` third-party types to preserve classpath isolation.
 */
@Suppress("UNUSED_PARAMETER", "UnusedParameter", "FunctionOnlyReturningConstant")
internal object DroidMcpRuntime {
    val isRunning: Boolean
        get() = false

    val activePort: Int
        get() = -1

    fun configure(config: DroidMcpConfig) = Unit

    fun start(context: Context) = Unit

    fun stop() = Unit

    fun registerCustomTool(
        name: String,
        description: String,
        inputJsonSchema: String,
        handler: suspend (argumentsJson: String) -> String,
    ) = Unit

    fun resolveOkHttpInterceptor(): Any? = null

    fun registerDataStore(
        name: String,
        dataStore: Any,
    ) = Unit

    fun unregisterDataStore(name: String) = Unit

    fun registerSqliteDatabase(
        name: String,
        database: Any,
    ) = Unit

    fun unregisterSqliteDatabase(name: String) = Unit
}
