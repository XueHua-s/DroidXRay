package io.droidxray.internal.startup

import android.content.Context
import androidx.startup.Initializer
import io.droidxray.internal.DroidXRayRuntime

/**
 * AndroidX App Startup entry point declared in `AndroidManifest.xml`.
 *
 * Keeps main-thread work strictly under the 3ms budget:
 * 1. Immediately exits on non-main subprocesses (`:push`, `:remote`, etc.).
 * 2. Defers server startup via `Handler(Looper.getMainLooper()).post` to the end of the first
 *    startup frame so synchronous `DroidXRay.configure { ... }` calls inside `Application.onCreate()`
 *    are honored before binding a socket, with all I/O dispatched to `DroidXRayDispatchers.io`.
 */
internal class DroidXRayInitializer : Initializer<Unit> {
    override fun create(context: Context) {
        if (!ProcessDetector.isMainProcess(context)) {
            return
        }
        val appContext = context.applicationContext ?: context
        DroidXRayRuntime.scheduleAutoStart(appContext)
    }

    override fun dependencies(): List<Class<out Initializer<*>>> = emptyList()
}
