package io.droidmcp

import okhttp3.Interceptor

/** Release no-op facade: returns a stateless passthrough interceptor. */
public object DroidMcpOkHttp {
    private val passthrough: Interceptor = Interceptor { chain -> chain.proceed(chain.request()) }

    public fun interceptor(): Interceptor = passthrough
}
