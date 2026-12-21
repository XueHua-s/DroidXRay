package io.droidxray.internal.probes.network

import io.droidxray.DroidXRayConfig
import java.util.concurrent.locks.ReentrantReadWriteLock
import kotlin.concurrent.read
import kotlin.concurrent.write

/**
 * Thread-safe in-memory ring buffer for captured HTTP transactions.
 *
 * Protected by [ReentrantReadWriteLock] and bounded by two independent ceilings:
 * 1. Maximum retained record count (`config.maxNetworkRecords`, default `200`).
 * 2. Hard total memory budget ([MAX_TOTAL_BYTES] = `4 MB`), evicting oldest entries first.
 */
internal class NetworkRingBuffer(
    private val configProvider: () -> DroidXRayConfig,
    internal val maxTotalBytes: Int = MAX_TOTAL_BYTES,
) {
    private val lock = ReentrantReadWriteLock()
    private val entries = ArrayDeque<NetworkTransaction>()
    private val byId = HashMap<String, NetworkTransaction>()
    private var totalBytesUsed: Int = 0

    @Volatile
    private var onRecordListener: ((NetworkTransaction) -> Unit)? = null

    internal fun setOnRecordListener(listener: ((NetworkTransaction) -> Unit)?) {
        onRecordListener = listener
    }

    internal fun record(transaction: NetworkTransaction) {
        val maxRecords = configProvider().maxNetworkRecords.coerceAtLeast(1)
        lock.write {
            val existing = byId.remove(transaction.requestId)
            if (existing != null) {
                entries.remove(existing)
                totalBytesUsed = (totalBytesUsed - existing.estimatedSizeBytes).coerceAtLeast(0)
            }
            entries.addLast(transaction)
            byId[transaction.requestId] = transaction
            totalBytesUsed += transaction.estimatedSizeBytes

            while (entries.isNotEmpty() && (entries.size > maxRecords || totalBytesUsed > maxTotalBytes)) {
                val evicted = entries.removeFirst()
                byId.remove(evicted.requestId)
                totalBytesUsed = (totalBytesUsed - evicted.estimatedSizeBytes).coerceAtLeast(0)
            }
        }
        onRecordListener?.invoke(transaction)
    }

    internal fun listRecent(
        urlContains: String? = null,
        method: String? = null,
        statusCode: Int? = null,
        onlyErrors: Boolean = false,
        limit: Int = DEFAULT_LIST_LIMIT,
    ): List<NetworkTransaction> {
        val safeLimit = limit.coerceIn(1, MAX_LIST_LIMIT)
        val urlFilter = urlContains?.takeIf { it.isNotEmpty() }
        val methodFilter = method?.takeIf { it.isNotBlank() }

        return lock.read {
            if (entries.isEmpty()) {
                return@read emptyList()
            }
            val matched = ArrayList<NetworkTransaction>(minOf(entries.size, safeLimit))
            for (index in entries.size - 1 downTo 0) {
                val tx = entries[index]
                if (matchesFilter(tx, urlFilter, methodFilter, statusCode, onlyErrors)) {
                    matched.add(tx)
                    if (matched.size >= safeLimit) {
                        break
                    }
                }
            }
            matched
        }
    }

    internal fun findById(requestId: String): NetworkTransaction? =
        lock.read {
            byId[requestId]
        }

    internal fun stats(): NetworkBufferStats =
        lock.read {
            NetworkBufferStats(
                totalBuffered = entries.size,
                bufferBytesUsed = totalBytesUsed,
                bufferBytesMax = maxTotalBytes,
            )
        }

    internal fun clear() {
        lock.write {
            entries.clear()
            byId.clear()
            totalBytesUsed = 0
        }
    }

    private fun matchesFilter(
        tx: NetworkTransaction,
        urlFilter: String?,
        methodFilter: String?,
        statusCode: Int?,
        onlyErrors: Boolean,
    ): Boolean {
        if (urlFilter != null && !tx.url.contains(urlFilter, ignoreCase = true)) {
            return false
        }
        if (methodFilter != null && !tx.method.equals(methodFilter, ignoreCase = true)) {
            return false
        }
        if (statusCode != null && tx.statusCode != statusCode) {
            return false
        }
        if (onlyErrors && !tx.isErrorTransaction()) {
            return false
        }
        return true
    }

    internal companion object {
        internal const val MAX_TOTAL_BYTES: Int = 4 * 1024 * 1024
        internal const val DEFAULT_LIST_LIMIT: Int = 20
        internal const val MAX_LIST_LIMIT: Int = 50
    }
}
