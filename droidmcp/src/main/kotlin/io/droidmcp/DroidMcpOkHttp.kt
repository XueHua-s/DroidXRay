package io.droidmcp

import io.droidmcp.internal.DroidMcpRuntime
import okhttp3.Interceptor

/**
 * Isolated OkHttp bridge facade. Loaded by the JVM only when the host includes
 * `com.squareup.okhttp3:okhttp` and explicitly calls this facade.
 */
public object DroidMcpOkHttp {
    private val passthrough: Interceptor = Interceptor { chain -> chain.proceed(chain.request()) }

    /**
     * Returns the OkHttp capture and runtime-mock interceptor.
     *
     * Attach via `OkHttpClient.Builder.addInterceptor(...)` as an Application Interceptor.
     * In `droidmcp-noop`, returns a stateless singleton passthrough interceptor (`chain.proceed(chain.request())`).
     */
    public fun interceptor(): Interceptor = (DroidMcpRuntime.resolveOkHttpInterceptor() as? Interceptor) ?: passthrough
}
