package io.droidxray.internal.probes.network

import io.droidxray.DroidXRayConfig
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.util.ClassPresenceGate
import io.droidxray.internal.util.SafeCatcher
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ExecutorService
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
    private val configProvider: () -> DroidXRayConfig,
    private val eventPublisher: (topic: String, payload: JSONObject) -> Unit,
    private val okHttpClientPresentCheck: () -> Boolean,
    private val okHttpInterceptorPresentCheck: () -> Boolean,
    private val clockMs: () -> Long,
) {
    internal constructor(
        configProvider: () -> DroidXRayConfig,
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
    private val journalLock = Any()

    @Volatile
    private var diskJournal: NetworkFailureDiskJournal? = null

    private var preloadedJournalPath: String? = null

    init {
        buffer.setOnRecordListener { tx ->
            if (!tx.fromPreviousProcess && tx.isErrorTransaction()) {
                diskJournal?.recordError(tx)
            }
        }
    }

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

    internal fun attachDiskJournal(
        cacheDir: File,
        currentPid: Int,
        ioExecutor: ExecutorService,
        debounceMs: Long = NetworkFailureDiskJournal.DEFAULT_DEBOUNCE_MS,
    ) {
        synchronized(journalLock) {
            val targetPath = File(cacheDir, NetworkFailureDiskJournal.JOURNAL_FILE_NAME).path
            if (diskJournal != null && preloadedJournalPath == targetPath) {
                return
            }
            val journal =
                NetworkFailureDiskJournal(
                    cacheDir = cacheDir,
                    currentPid = currentPid,
                    ioExecutor = ioExecutor,
                    debounceMs = debounceMs,
                    clockMs = clockMs,
                )
            diskJournal = journal
            preloadedJournalPath = targetPath
            val persisted = journal.loadPersistedTransactions()
            for (tx in persisted) {
                buffer.record(tx)
            }
        }
    }

    internal fun flushPendingDiskJournalSync() {
        diskJournal?.flushPendingSync()
    }

    internal fun hasPendingDiskJournalFlush(): Boolean = diskJournal?.hasPendingFlush() == true

    internal fun isAttached(): Boolean = attached.get()

    internal fun tools(): List<McpTool> = cachedTools

    internal fun clear(clearDisk: Boolean = false) {
        buffer.clear()
        mockRegistry.clear()
        synchronized(journalLock) {
            if (clearDisk) {
                diskJournal?.clearDisk()
            }
            preloadedJournalPath = null
        }
    }

    /**
     * ART verifier boundary: kept as a separate helper behind [ClassPresenceGate] (and pinned from
     * R8 inlining via `OkHttpCaptureBridge.<init>` in `droidxray/proguard-rules.pro`) so verifying
     * [NetworkProbeModule] never eagerly resolves [OkHttpCaptureBridge] or [OkHttpStreamPeeker]
     * when OkHttp is absent on barebone hosts.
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
