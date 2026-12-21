package io.droidxray.sample.barebone

import android.content.Context
import io.droidxray.DroidXRay

internal object BareboneBootstrap {
    fun initialize(context: Context): String {
        DroidXRay.configure {
            port = 18080
        }
        DroidXRay.start(context)
        return "running=${DroidXRay.isRunning}, port=${DroidXRay.activePort}"
    }
}
