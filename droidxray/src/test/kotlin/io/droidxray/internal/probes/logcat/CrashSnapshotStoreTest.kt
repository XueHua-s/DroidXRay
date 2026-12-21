package io.droidxray.internal.probes.logcat

import io.droidxray.DroidXRayConfig
import io.droidxray.internal.probes.network.NetworkFailureDiskJournal
import io.droidxray.internal.probes.network.NetworkProbeModule
import io.droidxray.internal.probes.network.NetworkRequestSnapshot
import io.droidxray.internal.probes.network.NetworkResponseSnapshot
import io.droidxray.internal.probes.network.NetworkTransaction
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.util.concurrent.Executors

class CrashSnapshotStoreTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    @Test
    fun `chains previous UncaughtExceptionHandler and persists snapshot to cacheDir`() {
        val cacheDir = tempFolder.newFolder("cache")
        val store =
            CrashSnapshotStore(
                cacheDir = cacheDir,
                processNameProvider = { "io.droidxray.sample" },
                pidProvider = { 4242 },
                clockMs = { 1_766_260_000_000L },
            )

        var delegatedThread: Thread? = null
        var delegatedThrowable: Throwable? = null
        val previous =
            Thread.UncaughtExceptionHandler { thread, throwable ->
                delegatedThread = thread
                delegatedThrowable = throwable
            }

        val originalSystemDefault = Thread.getDefaultUncaughtExceptionHandler()
        try {
            Thread.setDefaultUncaughtExceptionHandler(previous)
            store.install()
            assertTrue(store.isInstalled())

            val boom = IllegalStateException("Login token null")
            val activeHandler = Thread.getDefaultUncaughtExceptionHandler()
            assertNotNull(activeHandler)
            activeHandler!!.uncaughtException(Thread.currentThread(), boom)

            // Previous handler MUST be invoked unconditionally.
            assertSame(Thread.currentThread(), delegatedThread)
            assertSame(boom, delegatedThrowable)

            // Snapshot file must exist at cacheDir/droidxray_last_crash.json.
            val file = File(cacheDir, CrashSnapshotStore.SNAPSHOT_FILE_NAME)
            assertTrue(file.isFile)
            assertTrue(store.hasLastCrash())

            // Simulate process restart with a brand-new store reading from disk only.
            val restartedStore = CrashSnapshotStore(cacheDir = cacheDir)
            val persisted = restartedStore.readLastCrash()
            assertNotNull(persisted)
            assertEquals(1_766_260_000_000L, persisted!!.timestampMs)
            assertEquals("java.lang.IllegalStateException", persisted.exceptionClass)
            assertEquals("Login token null", persisted.message)
            assertEquals("io.droidxray.sample", persisted.processName)
            assertEquals(4242, persisted.pid)
            assertTrue(persisted.stackTrace.contains("IllegalStateException: Login token null"))
        } finally {
            store.uninstall()
            assertFalse(store.isInstalled())
            assertSame(previous, Thread.getDefaultUncaughtExceptionHandler())
            Thread.setDefaultUncaughtExceptionHandler(originalSystemDefault)
        }
    }

    @Test
    fun `still delegates to previous handler when disk persistence fails`() {
        // Use a regular file as "cacheDir" so writing a child file fails with IOException.
        val invalidCacheDir = tempFolder.newFile("not-a-directory")
        val store = CrashSnapshotStore(cacheDir = invalidCacheDir)

        var delegated = false
        val previous =
            Thread.UncaughtExceptionHandler { _, _ ->
                delegated = true
            }

        store.handleUncaughtException(
            thread = Thread.currentThread(),
            throwable = RuntimeException("disk blocked"),
            delegate = previous,
        )

        assertTrue("Previous handler must still run when disk write fails", delegated)
        assertNotNull(store.lastPersistenceError)
        assertNotNull("In-memory snapshot should still be captured", store.readLastCrash())
    }

    @Test
    fun `does not persist after uninstall when wrapped by a third-party crash SDK`() {
        val cacheDir = tempFolder.newFolder("cache-wrapped")
        val store = CrashSnapshotStore(cacheDir = cacheDir, pidProvider = { 909 })
        val originalDefault = Thread.getDefaultUncaughtExceptionHandler()
        var previousInvocations = 0
        val previous =
            Thread.UncaughtExceptionHandler { _, _ ->
                previousInvocations += 1
            }

        try {
            Thread.setDefaultUncaughtExceptionHandler(previous)
            store.install()
            val droidXRayHandler = Thread.getDefaultUncaughtExceptionHandler()!!

            // Simulate a 3rd-party crash SDK wrapping DroidXRay's handler.
            val sdkWrapper =
                Thread.UncaughtExceptionHandler { thread, throwable ->
                    droidXRayHandler.uncaughtException(thread, throwable)
                }
            Thread.setDefaultUncaughtExceptionHandler(sdkWrapper)

            // Uninstall must NOT clobber sdkWrapper, and stale DroidXRay closure must stop persisting.
            store.uninstall()
            assertSame(sdkWrapper, Thread.getDefaultUncaughtExceptionHandler())

            sdkWrapper.uncaughtException(Thread.currentThread(), RuntimeException("after uninstall"))
            assertEquals(1, previousInvocations)
            assertFalse("Uninstalled handler must not write crash file", store.snapshotFile.exists())
            assertFalse(store.hasLastCrash())
        } finally {
            store.uninstall()
            Thread.setDefaultUncaughtExceptionHandler(originalDefault)
        }
    }

    @Test
    fun `persists final 20 recentLogs and flushes pending network disk journal on uncaught crash`() {
        val cacheDir = tempFolder.newFolder("cache-forensics")
        val logRing = populateSampleLogs(count = 25, pid = 7777)
        val ioExec = Executors.newSingleThreadExecutor()
        val networkModule =
            NetworkProbeModule(
                configProvider = { DroidXRayConfig.Builder().build() },
                eventPublisher = { _, _ -> },
                okHttpClientPresentCheck = { true },
                okHttpInterceptorPresentCheck = { true },
                clockMs = { 1_766_260_500_000L },
            )
        try {
            // Very long debounce guarantees only the synchronous crash hook flushes to disk.
            networkModule.attachDiskJournal(cacheDir, currentPid = 7777, ioExecutor = ioExec, debounceMs = 60_000L)
            networkModule.buffer.record(sampleFatalTransaction())

            val store =
                CrashSnapshotStore(
                    cacheDir = cacheDir,
                    processNameProvider = { "io.droidxray.sample" },
                    pidProvider = { 7777 },
                    clockMs = { 1_766_260_500_000L },
                    recentLogsProvider = { logRing.recentTail(CrashSnapshotStore.MAX_RECENT_LOGS) },
                    onBeforeCrashDelegate = { networkModule.flushPendingDiskJournalSync() },
                )

            var delegated = false
            store.handleUncaughtException(
                thread = Thread.currentThread(),
                throwable = IllegalStateException("Null response body after 500"),
                delegate = Thread.UncaughtExceptionHandler { _, _ -> delegated = true },
            )

            assertTrue(delegated)
            val journalFile = File(cacheDir, NetworkFailureDiskJournal.JOURNAL_FILE_NAME)
            assertTrue("Crash hook must synchronously flush pending network failure journal", journalFile.isFile)

            // Restarted process reads crash snapshot + recentLogs through LogsQueryRecentTool.
            val restartedStore = CrashSnapshotStore(cacheDir = cacheDir)
            val persisted = restartedStore.readLastCrash()
            assertNotNull(persisted)
            assertEquals(20, persisted!!.recentLogs.size)
            assertEquals("step-6", persisted.recentLogs.first().message)
            assertEquals("step-25", persisted.recentLogs.last().message)

            val logsTool = LogsQueryRecentTool(LogRingBuffer(), restartedStore) { 8888 }
            val result = logsTool.execute(JSONObject().put("includeLastCrash", true))
            assertFalse(result.isError)
            val lastCrashJson = JSONObject(result.text).getJSONObject("lastCrash")
            assertTrue(lastCrashJson.getString("stackTrace").contains("Null response body after 500"))
            val recentLogsJson = lastCrashJson.getJSONArray("recentLogs")
            assertEquals(20, recentLogsJson.length())
            assertEquals("step-6", recentLogsJson.getJSONObject(0).getString("message"))
            assertEquals("step-25", recentLogsJson.getJSONObject(19).getString("message"))
        } finally {
            ioExec.shutdownNow()
        }
    }

    private fun populateSampleLogs(
        count: Int,
        pid: Int,
    ): LogRingBuffer {
        val logRing = LogRingBuffer()
        for (i in 1..count) {
            val sec = i.toString().padStart(2, '0')
            logRing.append(
                LogEntry(
                    timestamp = "12-21 09:00:$sec.000",
                    pid = pid,
                    tid = pid,
                    level = if (i % 5 == 0) LogLevel.ERROR else LogLevel.INFO,
                    tag = "AuthFlow",
                    message = "step-$i",
                ),
            )
        }
        return logRing
    }

    private fun sampleFatalTransaction(): NetworkTransaction {
        val req =
            NetworkRequestSnapshot(
                method = "POST",
                url = "https://api.example.com/login",
                headers = emptyMap(),
                body = null,
                bytes = 0L,
                bodyTruncated = false,
            )
        val resp =
            NetworkResponseSnapshot(
                statusCode = 500,
                contentType = "application/json",
                headers = emptyMap(),
                body = """{"error":"fatal"}""",
                bytes = 17L,
                capturedBytes = 17,
                bodyTruncated = false,
                bodySkippedReason = null,
            )
        return NetworkTransaction(
            requestId = "req_fatal",
            timestampMs = 1_766_260_499_999L,
            durationMs = 15L,
            mockRuleId = null,
            error = null,
            request = req,
            response = resp,
        )
    }
}
