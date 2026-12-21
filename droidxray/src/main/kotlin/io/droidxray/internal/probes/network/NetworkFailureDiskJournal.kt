package io.droidxray.internal.probes.network

import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher
import io.droidxray.internal.util.optArrayOrNull
import io.droidxray.internal.util.optBooleanOrNull
import io.droidxray.internal.util.optIntOrNull
import io.droidxray.internal.util.optLongOrNull
import io.droidxray.internal.util.optObjectOrNull
import io.droidxray.internal.util.optStringOrNull
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.nio.charset.StandardCharsets
import java.util.concurrent.ExecutorService
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Bounded disk ring journal persisting the latest [MAX_ENTRIES] masked failed HTTP transactions
 * to `cacheDir/droidxray_last_failed_network.json` so AI agents can inspect pre-crash network
 * errors after the app restarts.
 */
internal class NetworkFailureDiskJournal(
    cacheDir: File,
    private val currentPid: Int,
    private val ioExecutor: ExecutorService,
    private val debounceMs: Long = DEFAULT_DEBOUNCE_MS,
    private val clockMs: () -> Long = { System.currentTimeMillis() },
) {
    internal val journalFile: File = File(cacheDir, JOURNAL_FILE_NAME)
    private val tempJournalFile: File = File(cacheDir, "$JOURNAL_FILE_NAME.tmp")

    private val stateLock = Any()
    private val writeLock = Any()
    private val writeScheduled = AtomicBoolean(false)
    private val recentErrors = ArrayDeque<NetworkTransaction>(MAX_ENTRIES)
    private var pendingVersion: Long = 0L
    private var flushedVersion: Long = 0L

    internal fun recordError(transaction: NetworkTransaction) {
        if (transaction.fromPreviousProcess || !transaction.isErrorTransaction()) {
            return
        }
        synchronized(stateLock) {
            if (recentErrors.size >= MAX_ENTRIES) {
                recentErrors.removeFirst()
            }
            recentErrors.addLast(transaction)
            pendingVersion += 1L
        }
        scheduleAsyncFlush()
    }

    /**
     * Synchronously flushes any pending failed transactions to disk. Safe to call from an
     * uncaught-exception hook before delegating to the system crash handler.
     */
    internal fun flushPendingSync() {
        SafeCatcher.runIsolated {
            synchronized(writeLock) {
                val snapshot = snapshotIfDirty() ?: return@synchronized
                val payload = serializeBoundedPayload(snapshot.records)
                writeBytes(payload)
                synchronized(stateLock) {
                    if (snapshot.version > flushedVersion) {
                        flushedVersion = snapshot.version
                    }
                }
            }
        }
    }

    /**
     * Reports whether any recorded error transaction has not yet completed disk persistence or
     * has a debounced flush task still scheduled on [ioExecutor].
     */
    internal fun hasPendingFlush(): Boolean {
        val dirty = synchronized(stateLock) { pendingVersion > flushedVersion }
        return dirty || writeScheduled.get()
    }

    /**
     * Loads previously persisted failed transactions from [journalFile] and tags each record
     * with `fromPreviousProcess = true` and `previousPid = savedPid`.
     */
    internal fun loadPersistedTransactions(): List<NetworkTransaction> {
        if (!journalFile.isFile || journalFile.length() <= 0L) {
            return emptyList()
        }
        return SafeCatcher.runIsolatedOrDefault(emptyList()) {
            val root = JSONObject(journalFile.readText(StandardCharsets.UTF_8))
            val savedPid = root.optIntOrNull("pid")
            val array = root.optArrayOrNull("records") ?: return@runIsolatedOrDefault emptyList()
            val count = minOf(array.length(), MAX_ENTRIES)
            val loaded = ArrayList<NetworkTransaction>(count)
            val start = (array.length() - count).coerceAtLeast(0)
            for (index in start until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                val tx = deserializeTransaction(item, savedPid)
                if (tx != null) {
                    loaded.add(tx)
                }
            }
            loaded
        }
    }

    internal fun clearDisk() {
        synchronized(stateLock) {
            recentErrors.clear()
            pendingVersion = flushedVersion
        }
        SafeCatcher.runIsolated {
            synchronized(writeLock) {
                if (journalFile.exists()) {
                    journalFile.delete()
                }
                if (tempJournalFile.exists()) {
                    tempJournalFile.delete()
                }
            }
        }
    }

    private fun scheduleAsyncFlush() {
        if (!writeScheduled.compareAndSet(false, true)) {
            return
        }
        val submitted =
            SafeCatcher
                .runIsolated {
                    ioExecutor.execute { runDebouncedWrite() }
                    true
                }.getOrDefault(false)
        if (!submitted) {
            writeScheduled.set(false)
        }
    }

    private fun runDebouncedWrite() {
        if (debounceMs > 0L) {
            try {
                Thread.sleep(debounceMs)
            } catch (_: InterruptedException) {
                Thread.currentThread().interrupt()
            }
        }
        writeScheduled.set(false)
        flushPendingSync()
        val stillDirty = synchronized(stateLock) { pendingVersion > flushedVersion }
        if (stillDirty) {
            scheduleAsyncFlush()
        }
    }

    private fun snapshotIfDirty(): PendingSnapshot? =
        synchronized(stateLock) {
            if (pendingVersion <= flushedVersion || recentErrors.isEmpty()) {
                null
            } else {
                PendingSnapshot(version = pendingVersion, records = ArrayList(recentErrors))
            }
        }

    private fun serializeBoundedPayload(records: List<NetworkTransaction>): ByteArray {
        var startIndex = 0
        var payload = buildJournalJson(records, startIndex).toString().toByteArray(StandardCharsets.UTF_8)
        while (payload.size > MAX_JOURNAL_BYTES && startIndex < records.size - 1) {
            startIndex += 1
            payload = buildJournalJson(records, startIndex).toString().toByteArray(StandardCharsets.UTF_8)
        }
        return payload
    }

    private fun buildJournalJson(
        records: List<NetworkTransaction>,
        startIndex: Int,
    ): JSONObject =
        JsonHelpers.obj {
            put("version", JOURNAL_SCHEMA_VERSION)
            put("pid", currentPid)
            put("savedAtMs", clockMs())
            putArray("records") {
                for (index in startIndex until records.size) {
                    add(serializeTransaction(records[index]))
                }
            }
        }

    private fun serializeTransaction(tx: NetworkTransaction): JSONObject {
        val reqBody = capBody(tx.request.body)
        val respBody = capBody(tx.response.body)
        return JsonHelpers.obj {
            put("requestId", tx.requestId)
            put("timestampMs", tx.timestampMs)
            put("durationMs", tx.durationMs)
            put("mocked", tx.mocked)
            put("mockRuleId", tx.mockRuleId)
            put("error", tx.error)
            putObject("request") {
                put("method", tx.request.method)
                put("url", tx.request.url)
                put("headers", mapToJson(tx.request.headers))
                put("body", reqBody)
                put("bytes", tx.request.bytes)
                put("bodyTruncated", tx.request.bodyTruncated || wasCapped(tx.request.body, reqBody))
            }
            putObject("response") {
                put("statusCode", tx.response.statusCode)
                put("contentType", tx.response.contentType)
                put("headers", mapToJson(tx.response.headers))
                put("body", respBody)
                put("bytes", tx.response.bytes)
                put("capturedBytes", NetworkTransaction.utf8ByteLength(respBody))
                put("bodyTruncated", tx.response.bodyTruncated || wasCapped(tx.response.body, respBody))
                put("bodySkippedReason", tx.response.bodySkippedReason)
            }
        }
    }

    private fun deserializeTransaction(
        item: JSONObject,
        savedPid: Int?,
    ): NetworkTransaction? {
        val rawId = item.optStringOrNull("requestId")?.takeIf { it.isNotBlank() } ?: return null
        val request = deserializeRequest(item.optObjectOrNull("request") ?: return null) ?: return null
        val response = deserializeResponse(item.optObjectOrNull("response") ?: return null)
        val prefixedId = if (rawId.startsWith(PREV_ID_PREFIX)) rawId else "$PREV_ID_PREFIX$rawId"
        return NetworkTransaction(
            requestId = prefixedId,
            timestampMs = item.optLongOrNull("timestampMs") ?: 0L,
            durationMs = item.optLongOrNull("durationMs") ?: 0L,
            mockRuleId = item.optStringOrNull("mockRuleId"),
            error = item.optStringOrNull("error"),
            request = request,
            response = response,
            fromPreviousProcess = true,
            previousPid = savedPid,
        )
    }

    private fun deserializeRequest(reqJson: JSONObject): NetworkRequestSnapshot? {
        val method = reqJson.optStringOrNull("method")?.takeIf { it.isNotBlank() } ?: return null
        val url = reqJson.optStringOrNull("url")?.takeIf { it.isNotBlank() } ?: return null
        return NetworkRequestSnapshot(
            method = method,
            url = url,
            headers = jsonToMap(reqJson.optObjectOrNull("headers")),
            body = capBody(reqJson.optStringOrNull("body")),
            bytes = reqJson.optLongOrNull("bytes") ?: 0L,
            bodyTruncated = reqJson.optBooleanOrNull("bodyTruncated") ?: false,
        )
    }

    private fun deserializeResponse(respJson: JSONObject): NetworkResponseSnapshot {
        val respBody = capBody(respJson.optStringOrNull("body"))
        return NetworkResponseSnapshot(
            statusCode = respJson.optIntOrNull("statusCode"),
            contentType = respJson.optStringOrNull("contentType"),
            headers = jsonToMap(respJson.optObjectOrNull("headers")),
            body = respBody,
            bytes = respJson.optLongOrNull("bytes") ?: 0L,
            capturedBytes = respJson.optIntOrNull("capturedBytes") ?: NetworkTransaction.utf8ByteLength(respBody),
            bodyTruncated = respJson.optBooleanOrNull("bodyTruncated") ?: false,
            bodySkippedReason = respJson.optStringOrNull("bodySkippedReason"),
        )
    }

    private fun writeBytes(payload: ByteArray) {
        val parent = journalFile.parentFile
        if (parent != null && !parent.exists()) {
            parent.mkdirs()
        }
        // Write to a sibling temp file and atomically swap into place so concurrent readers or
        // mid-flush process crashes never observe a truncated or 0-byte JSON journal.
        FileOutputStream(tempJournalFile, false).use { output ->
            output.write(payload)
            output.flush()
        }
        if (tempJournalFile.renameTo(journalFile)) {
            return
        }
        if (journalFile.exists() && journalFile.delete() && tempJournalFile.renameTo(journalFile)) {
            return
        }
        // Final fallback for filesystems where renameTo fails across existing targets.
        FileOutputStream(journalFile, false).use { output ->
            output.write(payload)
            output.flush()
        }
        SafeCatcher.runIsolated { tempJournalFile.delete() }
    }

    private fun capBody(raw: String?): String? {
        if (raw == null || raw.length <= MAX_PERSISTED_BODY_CHARS) {
            return raw
        }
        var end = MAX_PERSISTED_BODY_CHARS
        if (end > 0 && raw[end - 1].isHighSurrogate()) {
            end -= 1
        }
        return raw.substring(0, end)
    }

    private fun wasCapped(
        original: String?,
        capped: String?,
    ): Boolean = original != null && capped != null && capped.length < original.length

    private fun mapToJson(headers: Map<String, String>): JSONObject =
        JsonHelpers.obj {
            for ((k, v) in headers) {
                put(k, v)
            }
        }

    private fun jsonToMap(json: JSONObject?): Map<String, String> {
        if (json == null || json.length() == 0) {
            return emptyMap()
        }
        val map = LinkedHashMap<String, String>(json.length())
        val keys = json.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            val value = json.optStringOrNull(key)
            if (value != null) {
                map[key] = value
            }
        }
        return map
    }

    private class PendingSnapshot(
        val version: Long,
        val records: List<NetworkTransaction>,
    )

    internal companion object {
        internal const val JOURNAL_FILE_NAME: String = "droidxray_last_failed_network.json"
        internal const val MAX_ENTRIES: Int = 12
        internal const val MAX_PERSISTED_BODY_CHARS: Int = 8_192
        internal const val MAX_JOURNAL_BYTES: Int = 200 * 1024
        internal const val PREV_ID_PREFIX: String = "prev_"
        internal const val DEFAULT_DEBOUNCE_MS: Long = 100L
        private const val JOURNAL_SCHEMA_VERSION: Int = 1
    }
}
