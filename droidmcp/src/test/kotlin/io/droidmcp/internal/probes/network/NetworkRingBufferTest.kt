package io.droidmcp.internal.probes.network

import io.droidmcp.DroidMcpConfig
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class NetworkRingBufferTest {
    @Test
    fun `evicts oldest entries to enforce hard 4MB byte ceiling`() {
        val config = DroidMcpConfig.Builder().apply { maxNetworkRecords = 200 }.build()
        val buffer = NetworkRingBuffer(configProvider = { config })
        val chunk256Kb = "x".repeat(256 * 1024)

        for (index in 1..25) {
            buffer.record(
                createTransaction(
                    requestId = "req_$index",
                    url = "https://api.example.com/items/$index",
                    statusCode = 200,
                    responseBody = chunk256Kb,
                ),
            )
            val stats = buffer.stats()
            assertTrue(
                "Expected bufferBytesUsed <= 4MB, got ${stats.bufferBytesUsed}",
                stats.bufferBytesUsed <= NetworkRingBuffer.MAX_TOTAL_BYTES,
            )
        }

        val finalStats = buffer.stats()
        assertEquals(NetworkRingBuffer.MAX_TOTAL_BYTES, finalStats.bufferBytesMax)
        assertTrue(finalStats.totalBuffered in 1..16)
        assertNull("Oldest transaction should have been evicted", buffer.findById("req_1"))
        assertNotNull("Newest transaction should remain retained", buffer.findById("req_25"))
    }

    @Test
    fun `evicts oldest entries when maxNetworkRecords is exceeded`() {
        val config = DroidMcpConfig.Builder().apply { maxNetworkRecords = 3 }.build()
        val buffer = NetworkRingBuffer(configProvider = { config })

        for (index in 1..5) {
            buffer.record(createTransaction(requestId = "req_$index", url = "https://api.example.com/$index"))
        }

        assertEquals(3, buffer.stats().totalBuffered)
        assertNull(buffer.findById("req_1"))
        assertNull(buffer.findById("req_2"))
        val listed = buffer.listRecent(limit = 10)
        assertEquals(listOf("req_5", "req_4", "req_3"), listed.map { it.requestId })
    }

    @Test
    fun `filters by urlContains, method, statusCode, and onlyErrors`() {
        val config = DroidMcpConfig.Builder().build()
        val buffer = NetworkRingBuffer(configProvider = { config })

        buffer.record(createTransaction("req_1", "https://api.example.com/users", method = "GET", statusCode = 200))
        buffer.record(createTransaction("req_2", "https://api.example.com/login", method = "POST", statusCode = 401))
        buffer.record(createTransaction("req_3", "https://api.example.com/login", method = "POST", statusCode = 500))
        buffer.record(
            createTransaction(
                requestId = "req_4",
                url = "https://api.example.com/timeout",
                method = "GET",
                statusCode = null,
                error = "SocketTimeoutException: timeout",
            ),
        )

        assertEquals(
            listOf("req_3", "req_2"),
            buffer.listRecent(urlContains = "LOGIN", method = "POST").map { it.requestId },
        )
        assertEquals(
            listOf("req_2"),
            buffer.listRecent(statusCode = 401).map { it.requestId },
        )
        assertEquals(
            listOf("req_4", "req_3", "req_2"),
            buffer.listRecent(onlyErrors = true).map { it.requestId },
        )

        buffer.clear()
        assertEquals(0, buffer.stats().totalBuffered)
        assertEquals(0, buffer.stats().bufferBytesUsed)
    }

    @Test
    fun `supports concurrent writers and readers safely`() {
        val config = DroidMcpConfig.Builder().apply { maxNetworkRecords = 50 }.build()
        val buffer = NetworkRingBuffer(configProvider = { config })
        val executor = Executors.newFixedThreadPool(6)
        val latch = CountDownLatch(6)

        repeat(4) { worker ->
            executor.submit {
                try {
                    for (step in 1..100) {
                        buffer.record(
                            createTransaction(
                                requestId = "w${worker}_$step",
                                url = "https://api.example.com/w$worker/$step",
                                responseBody = "payload-$step",
                            ),
                        )
                    }
                } finally {
                    latch.countDown()
                }
            }
        }
        repeat(2) {
            executor.submit {
                try {
                    repeat(100) {
                        val stats = buffer.stats()
                        assertTrue(stats.totalBuffered <= 50)
                        assertTrue(stats.bufferBytesUsed <= NetworkRingBuffer.MAX_TOTAL_BYTES)
                        buffer.listRecent(limit = 20)
                    }
                } finally {
                    latch.countDown()
                }
            }
        }

        assertTrue(latch.await(10, TimeUnit.SECONDS))
        executor.shutdownNow()
        assertEquals(50, buffer.stats().totalBuffered)
    }

    private fun createTransaction(
        requestId: String,
        url: String,
        method: String = "GET",
        statusCode: Int? = 200,
        error: String? = null,
        responseBody: String? = """{"ok":true}""",
    ): NetworkTransaction {
        val req = NetworkRequestSnapshot(method, url, emptyMap(), null, 0L, false)
        val bodyBytes = NetworkTransaction.utf8ByteLength(responseBody)
        val resp =
            NetworkResponseSnapshot(
                statusCode = statusCode,
                contentType = "application/json",
                headers = emptyMap(),
                body = responseBody,
                bytes = bodyBytes.toLong(),
                capturedBytes = bodyBytes,
                bodyTruncated = false,
                bodySkippedReason = null,
            )
        return NetworkTransaction(
            requestId = requestId,
            timestampMs = 1_700_000_000_000L,
            durationMs = 12L,
            mocked = false,
            mockRuleId = null,
            error = error,
            request = req,
            response = resp,
            estimatedSizeBytes = NetworkTransaction.estimateSizeBytes(req, resp, error),
        )
    }
}
