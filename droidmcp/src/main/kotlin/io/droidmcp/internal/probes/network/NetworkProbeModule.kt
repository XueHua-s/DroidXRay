package io.droidmcp.internal.probes.network

import io.droidmcp.DroidMcpConfig
import io.droidmcp.internal.mcp.McpTool
import io.droidmcp.internal.util.ClassPresenceGate
import io.droidmcp.internal.util.SafeCatcher
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

/**
 * Entry facade for Domain 2 (OkHttp Capture, Masking & Live Mock).
 *
 * Exposes ZERO `okhttp3.*` types in its signatures so the runtime engine and `:sample-barebone`
 * hosts can load and register all 4 network MCP tools safely even when OkHttp is absent.
 */
internal class NetworkProbeModule internal constructor(
    private val configProvider: () -> DroidMcpConfig,
    private val eventPublisher: (topic: String, payload: JSONObject) -> Unit,
    private val okHttpClientPresentCheck: () -> Boolean,
    private val okHttpInterceptorPresentCheck: () -> Boolean,
    private val clockMs: () -> Long,
) {
    internal constructor(
        configProvider: () -> DroidMcpConfig,
        eventPublisher: (topic: String, payload: JSONObject) -> Unit = { _, _ -> },
    ) : this(
        configProvider = configProvider,
        eventPublisher = eventPublisher,
        okHttpClientPresentCheck = { ClassPresenceGate.isPresent(OKHTTP_CLIENT_CLASS) },
        okHttpInterceptorPresentCheck = { ClassPresenceGate.isPresent(OKHTTP_INTERCEPTOR_CLASS) },
        clockMs = { System.currentTimeMillis() },
    )

    internal val buffer: NetworkRingBuffer = NetworkRingBuffer(configProvider)
    internal val mockRegistry: MockRuleRegistry = MockRuleRegistry(clockMs)

    private val requestSequence = AtomicLong(0L)
    private val attached = AtomicBoolean(false)
    private val interceptorRef = AtomicReference<Any?>(null)
    private val interceptorLock = Any()

    private val toolFactory =
        NetworkTools(
            configProvider = configProvider,
            buffer = buffer,
            mockRegistry = mockRegistry,
            okHttpPresentCheck = okHttpClientPresentCheck,
        )

    private val cachedTools: List<McpTool> = toolFactory.createTools()

    /**
     * Resolves a singleton `okhttp3.Interceptor` instance backed by [OkHttpCaptureBridge] when
     * `okhttp3.Interceptor` is present on the classpath; returns `null` otherwise.
     */
    internal fun resolveOkHttpInterceptor(): Any? {
        if (!okHttpInterceptorPresentCheck()) {
            return null
        }
        val existing = interceptorRef.get()
        if (existing != null) {
            attached.set(true)
            return existing
        }
        synchronized(interceptorLock) {
            val cached = interceptorRef.get()
            if (cached != null) {
                attached.set(true)
                return cached
            }
            val created =
                SafeCatcher.runIsolatedOrNull {
                    createOkHttpBridge()
                } ?: return null
            interceptorRef.set(created)
            attached.set(true)
            return created
        }
    }

    internal fun isAttached(): Boolean = attached.get()

    internal fun tools(): List<McpTool> = cachedTools

    internal fun clear() {
        buffer.clear()
        mockRegistry.clear()
    }

    /**
     * Separate helper method so class verification of [NetworkProbeModule] never eagerly resolves
     * [OkHttpCaptureBridge] when OkHttp is absent.
     */
    private fun createOkHttpBridge(): Any =
        OkHttpCaptureBridge(
            configProvider = configProvider,
            buffer = buffer,
            mockRegistry = mockRegistry,
            idGenerator = { "req_${requestSequence.incrementAndGet()}" },
            eventPublisher = eventPublisher,
            clockMs = clockMs,
        )

    internal companion object {
        internal const val OKHTTP_CLIENT_CLASS: String = "okhttp3.OkHttpClient"
        internal const val OKHTTP_INTERCEPTOR_CLASS: String = "okhttp3.Interceptor"
    }
}
