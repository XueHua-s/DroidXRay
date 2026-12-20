package io.droidmcp.sample.barebone

import android.content.Context
import io.droidmcp.DroidMcp

internal object BareboneBootstrap {
    fun initialize(context: Context): String {
        DroidMcp.configure {
            port = 18080
        }
        DroidMcp.start(context)
        return "running=${DroidMcp.isRunning}, port=${DroidMcp.activePort}"
    }
}
