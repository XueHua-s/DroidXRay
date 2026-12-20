package io.droidmcp.sample

import android.content.Context
import okhttp3.OkHttpClient

internal object DroidMcpSampleBootstrap {
    @Suppress("UNUSED_PARAMETER", "UnusedParameter")
    fun initialize(context: Context): String {
        val client = OkHttpClient.Builder().build()
        return "running=false, port=-1, interceptors=${client.interceptors.size}"
    }
}
