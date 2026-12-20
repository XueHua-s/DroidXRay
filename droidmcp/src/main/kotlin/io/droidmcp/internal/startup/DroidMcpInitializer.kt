package io.droidmcp.internal.startup

import android.content.Context
import androidx.startup.Initializer
import io.droidmcp.internal.DroidMcpRuntime

/**
 * AndroidX App Startup entry point declared in `AndroidManifest.xml`.
 *
 * Keeps main-thread work strictly under the 3ms budget:
 * 1. Immediately exits on non-main subprocesses (`:push`, `:remote`, etc.).
 * 2. Defers server startup via `Handler(Looper.getMainLooper()).post` to the end of the first
 *    startup frame so synchronous `DroidMcp.configure { ... }` calls inside `Application.onCreate()`
 *    are honored before binding a socket, with all I/O dispatched to `DroidMcpDispatchers.io`.
 */
internal class DroidMcpInitializer : Initializer<Unit> {
    override fun create(context: Context) {
        if (!ProcessDetector.isMainProcess(context)) {
            return
        }
        val appContext = context.applicationContext ?: context
        DroidMcpRuntime.scheduleAutoStart(appContext)
    }

    override fun dependencies(): List<Class<out Initializer<*>>> = emptyList()
}
