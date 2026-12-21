package io.droidxray.internal.probes.logcat

import java.util.concurrent.locks.ReentrantReadWriteLock
import kotlin.concurrent.read
import kotlin.concurrent.write

internal class LogQueryResult(
    val bufferedCount: Int,
    val matchedCount: Int,
    val entries: List<LogEntry>,
)

/**
 * Thread-safe bounded ring buffer for single-process Logcat records.
 *
 * Enforces both an entry count ceiling and an approximate memory byte ceiling so noisy logging
 * never causes unbounded heap growth.
 */
internal class LogRingBuffer(
    private val maxEntries: Int = DEFAULT_MAX_ENTRIES,
    private val maxBytes: Long = DEFAULT_MAX_BYTES,
) {
    init {
        require(maxEntries > 0) { "maxEntries must be positive" }
        require(maxBytes > 0L) { "maxBytes must be positive" }
    }

    private val lock = ReentrantReadWriteLock()
    private val entries = ArrayDeque<LogEntry>(minOf(maxEntries, INITIAL_CAPACITY))
    private var currentBytes: Long = 0L

    fun append(entry: LogEntry) {
        val entryBytes = entry.estimatedBytes().toLong()
        lock.write {
            entries.addLast(entry)
            currentBytes += entryBytes
            evictIfNeeded()
        }
    }

    fun query(
        minLevel: LogLevel = LogLevel.WARN,
        tagContains: String? = null,
        messageContains: String? = null,
        limit: Int = DEFAULT_QUERY_LIMIT,
    ): LogQueryResult {
        val safeLimit = limit.coerceIn(1, MAX_QUERY_LIMIT)
        val tagFilter = tagContains?.takeIf { it.isNotEmpty() }
        val messageFilter = messageContains?.takeIf { it.isNotEmpty() }

        return lock.read {
            val buffered = entries.size
            val matched = ArrayList<LogEntry>(minOf(buffered, safeLimit))
            var totalMatched = 0
            for (entry in entries) {
                if (matches(entry, minLevel, tagFilter, messageFilter)) {
                    totalMatched += 1
                    matched.add(entry)
                }
            }
            val resultEntries =
                if (matched.size <= safeLimit) {
                    matched
                } else {
                    matched.subList(matched.size - safeLimit, matched.size).toList()
                }
            LogQueryResult(
                bufferedCount = buffered,
                matchedCount = totalMatched,
                entries = resultEntries,
            )
        }
    }

    fun recentTail(limit: Int): List<LogEntry> {
        if (limit <= 0) {
            return emptyList()
        }
        return lock.read {
            val total = entries.size
            if (total == 0) {
                return@read emptyList()
            }
            val start = (total - limit).coerceAtLeast(0)
            val result = ArrayList<LogEntry>(total - start)
            for (index in start until total) {
                result.add(entries[index])
            }
            result
        }
    }

    fun size(): Int = lock.read { entries.size }

    fun totalBytes(): Long = lock.read { currentBytes }

    fun clear() {
        lock.write {
            entries.clear()
            currentBytes = 0L
        }
    }

    private fun evictIfNeeded() {
        while (entries.size > maxEntries || (entries.size > 1 && currentBytes > maxBytes)) {
            val removed = entries.removeFirst()
            currentBytes = (currentBytes - removed.estimatedBytes().toLong()).coerceAtLeast(0L)
        }
    }

    private fun matches(
        entry: LogEntry,
        minLevel: LogLevel,
        tagFilter: String?,
        messageFilter: String?,
    ): Boolean {
        if (entry.level.priority < minLevel.priority) {
            return false
        }
        if (tagFilter != null && !entry.tag.contains(tagFilter, ignoreCase = true)) {
            return false
        }
        if (messageFilter != null && !entry.message.contains(messageFilter, ignoreCase = true)) {
            return false
        }
        return true
    }

    companion object {
        const val DEFAULT_MAX_ENTRIES: Int = 1_000
        const val DEFAULT_MAX_BYTES: Long = 1_048_576L
        const val DEFAULT_QUERY_LIMIT: Int = 80
        const val MAX_QUERY_LIMIT: Int = 200
        private const val INITIAL_CAPACITY: Int = 128
    }
}
