package io.droidxray

import okhttp3.Interceptor

/**
 * Release no-op mirror of [DroidXRayOkHttp]. Loaded only when the host references it alongside OkHttp.
 */
public object DroidXRayOkHttp {
    private val passthrough: Interceptor = Interceptor { chain -> chain.proceed(chain.request()) }

    /**
     * Returns a stateless singleton passthrough [Interceptor] that delegates straight to
     * `chain.proceed(chain.request())`.
     */
    public fun interceptor(): Interceptor = passthrough
}
