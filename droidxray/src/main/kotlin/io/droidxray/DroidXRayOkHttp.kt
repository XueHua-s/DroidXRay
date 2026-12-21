package io.droidxray

import io.droidxray.internal.DroidXRayRuntime
import okhttp3.Interceptor

/**
 * Isolated OkHttp bridge facade. Loaded by the JVM only when the host includes
 * `com.squareup.okhttp3:okhttp` and explicitly calls this facade.
 */
public object DroidXRayOkHttp {
    private val passthrough: Interceptor = Interceptor { chain -> chain.proceed(chain.request()) }

    /**
     * Returns the OkHttp capture and runtime-mock interceptor.
     *
     * Attach via `OkHttpClient.Builder.addInterceptor(...)` as an Application Interceptor.
     * In `droidxray-noop`, returns a stateless singleton passthrough interceptor (`chain.proceed(chain.request())`).
     */
    public fun interceptor(): Interceptor = (DroidXRayRuntime.resolveOkHttpInterceptor() as? Interceptor) ?: passthrough
}
