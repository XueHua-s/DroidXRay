package io.droidmcp.sample

import android.content.Context
import io.droidmcp.DroidMcp
import io.droidmcp.DroidMcpOkHttp
import okhttp3.OkHttpClient

internal object DroidMcpSampleBootstrap {
    @Suppress("UNUSED_PARAMETER", "UnusedParameter")
    fun initialize(context: Context): String {
        DroidMcp.configure {
            port = 18080
            allowLanAccess = false
            redactHeaders("Authorization", "X-Api-Key")
            redactJsonKeys("password", "access_token")
        }
        DroidMcp.registerCustomTool(
            name = "sample_ping",
            description = "Returns sample app health status.",
        ) {
            """{"status":"ok"}"""
        }
        val client =
            OkHttpClient
                .Builder()
                .addInterceptor(DroidMcpOkHttp.interceptor())
                .build()
        return "running=${DroidMcp.isRunning}, port=${DroidMcp.activePort}, interceptors=${client.interceptors.size}"
    }
}
