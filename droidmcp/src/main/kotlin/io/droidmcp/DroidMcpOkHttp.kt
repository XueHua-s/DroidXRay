package io.droidmcp

import io.droidmcp.internal.DroidMcpRuntime
import okhttp3.Interceptor

/** Loaded by the JVM only when the host includes OkHttp and explicitly calls this facade. */
public object DroidMcpOkHttp {
    private val passthrough: Interceptor = Interceptor { chain -> chain.proceed(chain.request()) }

    public fun interceptor(): Interceptor = (DroidMcpRuntime.resolveOkHttpInterceptor() as? Interceptor) ?: passthrough
}
