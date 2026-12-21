package io.droidxray.internal.probes.network

import io.droidxray.DroidXRayConfig
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class NetworkFailureDiskJournalTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    private fun newModule(clock: Long = 1_766_260_000_000L): NetworkProbeModule =
        NetworkProbeModule(
            configProvider = { DroidXRayConfig.Builder().build() },
            eventPublisher = { _, _ -> },
            okHttpClientPresentCheck = { true },
            okHttpInterceptorPresentCheck = { true },
            clockMs = { clock },
        )

    private fun maskedTx(
        requestId: String,
        statusCode: Int?,
        url: String = "https://api.example.com/v1/login",
        error: String? = null,
        requestBody: String? = """{"email":"dev@example.com","password":"[REDACTED]"}""",
        responseBody: String? = """{"code":"TOKEN_EXPIRED","access_token":"[REDACTED]"}""",
    ): NetworkTransaction {
        val req =
            NetworkRequestSnapshot(
                method = "POST",
                url = url,
                headers = mapOf("Authorization" to "[REDACTED]", "Content-Type" to "application/json"),
                body = requestBody,
                bytes = NetworkTransaction.utf8ByteLength(requestBody).toLong(),
                bodyTruncated = false,
            )
        val respBytes = NetworkTransaction.utf8ByteLength(responseBody)
        val resp =
            NetworkResponseSnapshot(
                statusCode = statusCode,
                contentType = "application/json",
                headers = mapOf("Set-Cookie" to "[REDACTED]"),
                body = responseBody,
                bytes = respBytes.toLong(),
                capturedBytes = respBytes,
                bodyTruncated = false,
                bodySkippedReason = null,
            )
        return NetworkTransaction(
            requestId = requestId,
            timestampMs = 1_766_260_000_123L,
            durationMs = 84L,
            mockRuleId = null,
            error = error,
            request = req,
            response = resp,
        )
    }

    @Test
    fun `persists failed masked transactions and reloads in new process for list and detail tools`() {
        val cacheDir = tempFolder.newFolder("net_journal_cache")
        val ioExecutor = Executors.newSingleThreadExecutor()
        try {
            val oldProcess = newModule()
            oldProcess.attachDiskJournal(cacheDir, currentPid = 1001, ioExecutor = ioExecutor, debounceMs = 10L)

            // Record a 200 OK (must NOT be persisted), a 401, and a 500 error.
            oldProcess.buffer.record(maskedTx("req_1", statusCode = 200, url = "https://api.example.com/v1/ok"))
            oldProcess.buffer.record(maskedTx("req_2", statusCode = 401, url = "https://api.example.com/v1/profile"))
            oldProcess.buffer.record(
                maskedTx(
                    requestId = "req_3",
                    statusCode = 500,
                    url = "https://api.example.com/v1/checkout",
                    responseBody = """{"error":"INTERNAL_CRASH"}""",
                ),
            )
            oldProcess.flushPendingDiskJournalSync()

            val journalFile = File(cacheDir, NetworkFailureDiskJournal.JOURNAL_FILE_NAME)
            assertTrue("Expected disk journal file", journalFile.isFile)
            assertTrue("Journal must remain under 200 KB", journalFile.length() < 200 * 1024)

            // Normal stop clears memory while preserving disk forensics.
            oldProcess.clear(clearDisk = false)
            assertTrue("clear(clearDisk = false) must keep disk journal intact", journalFile.isFile)

            // Simulate process restart with new PID and brand-new NetworkProbeModule.
            val restarted = newModule()
            restarted.attachDiskJournal(cacheDir, currentPid = 2002, ioExecutor = ioExecutor, debounceMs = 10L)

            val listTool = restarted.tools().first { it.name == NetworkTools.TOOL_LIST_RECENT }
            val listResult = listTool.handler.execute(JSONObject().put("onlyErrors", true))
            assertFalse(listResult.isError)
            val listJson = JSONObject(listResult.text)
            val records = listJson.getJSONArray("records")
            assertEquals("Only failed 401 and 500 requests should be reloaded", 2, records.length())

            // Reverse chronological order: req_3 (500) first, req_2 (401) second.
            val latest = records.getJSONObject(0)
            assertEquals("prev_req_3", latest.getString("requestId"))
            assertEquals(500, latest.getInt("statusCode"))
            assertTrue(latest.getBoolean("fromPreviousProcess"))
            assertEquals(1001, latest.getInt("previousPid"))

            val earlier = records.getJSONObject(1)
            assertEquals("prev_req_2", earlier.getString("requestId"))
            assertEquals(401, earlier.getInt("statusCode"))
            assertTrue(earlier.getBoolean("fromPreviousProcess"))
            assertEquals(1001, earlier.getInt("previousPid"))

            // network_get_detail must return full masked request/response plus previous-process metadata.
            val detailTool = restarted.tools().first { it.name == NetworkTools.TOOL_GET_DETAIL }
            val detailResult = detailTool.handler.execute(JSONObject().put("requestId", "prev_req_2"))
            assertFalse(detailResult.isError)
            val detailJson = JSONObject(detailResult.text)
            assertEquals("prev_req_2", detailJson.getString("requestId"))
            assertTrue(detailJson.getBoolean("fromPreviousProcess"))
            assertEquals(1001, detailJson.getInt("previousPid"))
            assertEquals("[REDACTED]", detailJson.getJSONObject("requestHeaders").getString("Authorization"))
            assertTrue(detailJson.getString("responseBody").contains("TOKEN_EXPIRED"))

            // Explicit clear(clearDisk = true) removes disk journal.
            restarted.clear(clearDisk = true)
            assertFalse(journalFile.exists())
        } finally {
            ioExecutor.shutdownNow()
        }
    }

    @Test
    fun `bounds journal to last 12 errors and caps persisted bodies at 8192 chars`() {
        val cacheDir = tempFolder.newFolder("net_journal_bounds")
        val ioExecutor = Executors.newSingleThreadExecutor()
        try {
            val module = newModule()
            module.attachDiskJournal(cacheDir, currentPid = 3003, ioExecutor = ioExecutor, debounceMs = 10L)

            val hugeBody = "X".repeat(20_000)
            for (index in 1..16) {
                module.buffer.record(
                    maskedTx(
                        requestId = "req_$index",
                        statusCode = 500,
                        url = "https://api.example.com/fail/$index",
                        requestBody = hugeBody,
                        responseBody = hugeBody,
                    ),
                )
            }

            // Wait for all debounced async flush passes (including any stillDirty re-schedule)
            // to land without calling flushPendingDiskJournalSync().
            val journalFile = File(cacheDir, NetworkFailureDiskJournal.JOURNAL_FILE_NAME)
            val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(3L)
            val isJournalSettled = {
                journalFile.isFile && journalFile.length() > 0L && !module.hasPendingDiskJournalFlush()
            }
            while (System.nanoTime() < deadline && !isJournalSettled()) {
                Thread.sleep(15)
            }
            assertFalse("Async debounced flushes should have drained", module.hasPendingDiskJournalFlush())
            assertTrue("Async debounced write should persist journal", journalFile.isFile)
            assertTrue(
                "Persisted journal must stay <= 200 KB (was ${journalFile.length()})",
                journalFile.length() <= NetworkFailureDiskJournal.MAX_JOURNAL_BYTES,
            )

            val reloaded = newModule()
            reloaded.attachDiskJournal(cacheDir, currentPid = 4004, ioExecutor = ioExecutor)
            val loaded = reloaded.buffer.listRecent(onlyErrors = true, limit = 50)
            assertTrue("Reloaded records should not exceed 12", loaded.size <= NetworkFailureDiskJournal.MAX_ENTRIES)
            assertEquals("prev_req_16", loaded.first().requestId)
            val firstLoaded = loaded.first()
            assertNotNull(firstLoaded.request.body)
            assertNotNull(firstLoaded.response.body)
            assertEquals(NetworkFailureDiskJournal.MAX_PERSISTED_BODY_CHARS, firstLoaded.request.body!!.length)
            assertEquals(NetworkFailureDiskJournal.MAX_PERSISTED_BODY_CHARS, firstLoaded.response.body!!.length)
            assertTrue(firstLoaded.request.bodyTruncated)
            assertTrue(firstLoaded.response.bodyTruncated)
        } finally {
            ioExecutor.shutdownNow()
        }
    }
}
