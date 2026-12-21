package io.droidxray.internal.probes.logcat

import io.droidxray.internal.util.SafeCatcher
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.PrintWriter
import java.io.StringWriter
import java.nio.charset.StandardCharsets
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/**
 * Chained [Thread.UncaughtExceptionHandler] that records the latest crash synchronously to memory
 * and `cacheDir/droidxray_last_crash.json`, then unconditionally delegates to the previous handler.
 */
internal class CrashSnapshotStore(
    cacheDir: File,
    private val processNameProvider: () -> String? = { null },
    private val pidProvider: () -> Int = { -1 },
    private val clockMs: () -> Long = { System.currentTimeMillis() },
    private val recentLogsProvider: () -> List<LogEntry> = { emptyList() },
    private val onBeforeCrashDelegate: () -> Unit = {},
) {
    internal val snapshotFile: File = File(cacheDir, SNAPSHOT_FILE_NAME)

    private val installed = AtomicBoolean(false)
    private val installedHandler = AtomicReference<Thread.UncaughtExceptionHandler?>(null)

    @Volatile
    private var previousHandler: Thread.UncaughtExceptionHandler? = null

    @Volatile
    private var inMemorySnapshot: CrashSnapshot? = null

    @Volatile
    internal var lastPersistenceError: String? = null
        private set

    fun install() {
        if (!installed.compareAndSet(false, true)) {
            return
        }
        val existing = Thread.getDefaultUncaughtExceptionHandler()
        lateinit var chainedHandler: Thread.UncaughtExceptionHandler
        chainedHandler =
            Thread.UncaughtExceptionHandler { thread, throwable ->
                val isActiveInstance = installed.get() && installedHandler.get() === chainedHandler
                handleUncaughtException(
                    thread = thread,
                    throwable = throwable,
                    delegate = existing,
                    shouldCapture = isActiveInstance,
                )
            }
        previousHandler = existing
        installedHandler.set(chainedHandler)
        Thread.setDefaultUncaughtExceptionHandler(chainedHandler)
    }

    fun uninstall() {
        if (!installed.compareAndSet(true, false)) {
            return
        }
        val active = installedHandler.getAndSet(null)
        val previous = previousHandler
        previousHandler = null
        if (Thread.getDefaultUncaughtExceptionHandler() === active) {
            Thread.setDefaultUncaughtExceptionHandler(previous)
        }
    }

    fun isInstalled(): Boolean = installed.get()

    internal fun handleUncaughtException(
        thread: Thread,
        throwable: Throwable,
        delegate: Thread.UncaughtExceptionHandler?,
        shouldCapture: Boolean = true,
    ) {
        try {
            if (shouldCapture) {
                val snapshot = captureSnapshot(thread, throwable)
                inMemorySnapshot = snapshot
                persistSnapshot(snapshot)
                SafeCatcher.runIsolated { onBeforeCrashDelegate() }
            }
        } finally {
            delegate?.uncaughtException(thread, throwable)
        }
    }

    fun readLastCrash(): CrashSnapshot? {
        val cached = inMemorySnapshot
        if (cached != null) {
            return cached
        }
        if (!snapshotFile.isFile || snapshotFile.length() <= 0L) {
            return null
        }
        return readFromDisk()
    }

    fun hasLastCrash(): Boolean = inMemorySnapshot != null || (snapshotFile.isFile && snapshotFile.length() > 0L)

    fun clearInMemory() {
        inMemorySnapshot = null
    }

    private fun captureSnapshot(
        thread: Thread,
        throwable: Throwable,
    ): CrashSnapshot {
        val rawTail = SafeCatcher.runIsolatedOrDefault(emptyList()) { recentLogsProvider() }
        val boundedTail =
            if (rawTail.size <= MAX_RECENT_LOGS) {
                rawTail
            } else {
                rawTail.subList(rawTail.size - MAX_RECENT_LOGS, rawTail.size).toList()
            }
        return CrashSnapshot(
            timestampMs = clockMs(),
            threadName = thread.name,
            exceptionClass = throwable.javaClass.name,
            message = throwable.message,
            stackTrace = formatBoundedStackTrace(throwable),
            processName = processNameProvider(),
            pid = pidProvider(),
            recentLogs = boundedTail,
        )
    }

    private fun persistSnapshot(snapshot: CrashSnapshot) {
        try {
            val parent = snapshotFile.parentFile
            if (parent != null && !parent.exists()) {
                parent.mkdirs()
            }
            val payload = snapshot.toJson().toString().toByteArray(StandardCharsets.UTF_8)
            FileOutputStream(snapshotFile, false).use { output ->
                output.write(payload)
                output.flush()
            }
            lastPersistenceError = null
        } catch (io: IOException) {
            lastPersistenceError = io.message ?: io.javaClass.simpleName
        } catch (sec: SecurityException) {
            lastPersistenceError = sec.message ?: sec.javaClass.simpleName
        }
    }

    private fun readFromDisk(): CrashSnapshot? =
        try {
            val rawText = snapshotFile.readText(StandardCharsets.UTF_8)
            val parsed = CrashSnapshot.fromJson(JSONObject(rawText))
            if (parsed != null) {
                inMemorySnapshot = parsed
            }
            parsed
        } catch (_: IOException) {
            null
        } catch (_: SecurityException) {
            null
        } catch (_: JSONException) {
            null
        }

    private fun formatBoundedStackTrace(throwable: Throwable): String {
        val writer = StringWriter(INITIAL_STACK_BUFFER_CHARS)
        val printWriter = PrintWriter(writer)
        throwable.printStackTrace(printWriter)
        printWriter.flush()
        val fullTrace = writer.toString()
        if (fullTrace.length <= MAX_STACK_TRACE_CHARS) {
            return fullTrace
        }
        return fullTrace.substring(0, MAX_STACK_TRACE_CHARS) + TRUNCATION_SUFFIX
    }

    companion object {
        const val SNAPSHOT_FILE_NAME: String = "droidxray_last_crash.json"
        const val MAX_STACK_TRACE_CHARS: Int = 16_384
        const val MAX_RECENT_LOGS: Int = 20
        private const val INITIAL_STACK_BUFFER_CHARS: Int = 2_048
        private const val TRUNCATION_SUFFIX: String = "\n... [stack trace truncated]"
    }
}
