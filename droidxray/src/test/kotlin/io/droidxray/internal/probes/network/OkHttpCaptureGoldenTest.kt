package io.droidxray.internal.probes.network

import io.droidxray.DroidXRayConfig
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.JsonHelpers
import okhttp3.Call
import okhttp3.Connection
import okhttp3.Interceptor
import okhttp3.MediaType
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.ResponseBody
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import okio.BufferedSource
import okio.GzipSink
import okio.Source
import okio.Timeout
import okio.buffer
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

class OkHttpCaptureGoldenTest {
    @Test
    fun `G-MCP-02 caps 5MB JSON capture at 256KB and paginates detail under 32KB`() {
        val config = DroidXRayConfig.Builder().build()
        val module = NetworkProbeModule(configProvider = { config })
        val interceptor = module.resolveOkHttpInterceptor() as Interceptor
        assertTrue(module.isAttached())
        assertSame(interceptor, module.resolveOkHttpInterceptor())

        val fiveMbBytes = 5 * 1024 * 1024
        val fiveMbJson = buildLargeJsonPayload(fiveMbBytes)
        assertEquals(fiveMbBytes, fiveMbJson.length)

        val request =
            Request
                .Builder()
                .url("https://api.example.com/large-feed")
                .get()
                .build()
        val upstreamResponse =
            Response
                .Builder()
                .request(request)
                .protocol(Protocol.HTTP_1_1)
                .code(200)
                .message("OK")
                .addHeader("Content-Type", "application/json; charset=utf-8")
                .body(fiveMbJson.toResponseBody("application/json; charset=utf-8".toMediaType()))
                .build()

        val returnedResponse = interceptor.intercept(FakeChain(request) { upstreamResponse })

        // Downstream must receive the complete untouched 5 MB stream.
        val downstreamBody = returnedResponse.body!!.string()
        assertEquals(fiveMbBytes, downstreamBody.length)
        assertEquals(fiveMbJson, downstreamBody)

        val listResult = invokeTool(module, NetworkTools.TOOL_LIST_RECENT, JSONObject())
        assertFalse(listResult.isError)
        val listJson = JSONObject(listResult.text)
        assertTrue(listJson.getBoolean("available"))
        val records = listJson.getJSONArray("records")
        assertEquals(1, records.length())
        val requestId = records.getJSONObject(0).getString("requestId")

        // Paginate through the entire 256 KB captured prefix and verify every MCP payload <= 32 KB.
        var offset = 0
        var pageCount = 0
        val reconstructed = StringBuilder()
        while (true) {
            val detailResult =
                invokeTool(
                    module,
                    NetworkTools.TOOL_GET_DETAIL,
                    JsonHelpers.obj {
                        put("requestId", requestId)
                        put("bodyOffset", offset)
                    },
                )
            assertFalse(detailResult.isError)
            val utf8Size = detailResult.text.toByteArray(Charsets.UTF_8).size
            assertTrue("Expected MCP detail <= 32768 B, got $utf8Size", utf8Size <= 32_768)

            val detailJson = JSONObject(detailResult.text)
            assertTrue(detailJson.getInt("capturedResponseBytes") <= 262_144)
            assertEquals(fiveMbBytes.toLong(), detailJson.getLong("responseBytes"))
            assertTrue("5MB response must always report truncated=true", detailJson.getBoolean("truncated"))

            val chunk = detailJson.getString("responseBody")
            assertEquals(chunk.length, detailJson.getInt("returnedBodyLength"))
            assertEquals(offset, detailJson.getInt("bodyOffset"))
            reconstructed.append(chunk)
            pageCount += 1

            if (detailJson.isNull("nextBodyOffset")) {
                break
            }
            val nextOffset = detailJson.getInt("nextBodyOffset")
            assertTrue("nextBodyOffset must strictly advance", nextOffset > offset)
            offset = nextOffset
            assertTrue("Pagination loop safety guard", pageCount < 30)
        }

        assertTrue("256KB body should require multiple <= 32KB pages", pageCount >= 10)
        assertEquals(262_144, reconstructed.length)
        assertEquals(fiveMbJson.substring(0, 262_144), reconstructed.toString())
    }

    @Test
    fun `G-MCP-03 skips 10MB image without reading any bytes`() {
        val module = NetworkProbeModule(configProvider = { DroidXRayConfig.Builder().build() })
        val interceptor = module.resolveOkHttpInterceptor() as Interceptor

        val tenMbBytes = 10L * 1024L * 1024L
        val readCounter = AtomicLong(0L)
        val imageSource =
            object : Source {
                private var remaining = tenMbBytes

                override fun read(
                    sink: Buffer,
                    byteCount: Long,
                ): Long {
                    if (remaining <= 0L) {
                        return -1L
                    }
                    val toEmit = minOf(remaining, byteCount, 8192L)
                    sink.write(ByteArray(toEmit.toInt()) { 0x42 })
                    remaining -= toEmit
                    readCounter.addAndGet(toEmit)
                    return toEmit
                }

                override fun timeout(): Timeout = Timeout.NONE

                override fun close() = Unit
            }

        val request =
            Request
                .Builder()
                .url("https://cdn.example.com/banner.png")
                .get()
                .build()
        val mediaBody =
            object : ResponseBody() {
                private val buffered = imageSource.buffer()

                override fun contentType(): MediaType = "image/png".toMediaType()

                override fun contentLength(): Long = tenMbBytes

                override fun source(): BufferedSource = buffered
            }
        val response =
            Response
                .Builder()
                .request(request)
                .protocol(Protocol.HTTP_1_1)
                .code(200)
                .message("OK")
                .addHeader("Content-Type", "image/png")
                .body(mediaBody)
                .build()

        val returned = interceptor.intercept(FakeChain(request) { response })

        // ZERO bytes read during intercept!
        assertEquals(0L, readCounter.get())

        val listJson = JSONObject(invokeTool(module, NetworkTools.TOOL_LIST_RECENT, JSONObject()).text)
        val summary = listJson.getJSONArray("records").getJSONObject(0)
        val requestId = summary.getString("requestId")
        assertTrue(summary.getString("bodySkippedReason").contains("image/png"))

        val detailJson =
            JSONObject(
                invokeTool(module, NetworkTools.TOOL_GET_DETAIL, JsonHelpers.obj { put("requestId", requestId) }).text,
            )
        assertEquals(0, detailJson.getInt("capturedResponseBytes"))
        assertEquals(tenMbBytes, detailJson.getLong("responseBytes"))
        assertTrue(detailJson.isNull("responseBody"))

        // Downstream caller can still stream all 10 MB cleanly.
        val consumed = returned.body!!.source().readAll(okio.blackholeSink())
        assertEquals(tenMbBytes, consumed)
        assertEquals(tenMbBytes, readCounter.get())
    }

    @Test
    fun `G-MCP-03 skips infinite text event-stream without blocking`() {
        val module = NetworkProbeModule(configProvider = { DroidXRayConfig.Builder().build() })
        val interceptor = module.resolveOkHttpInterceptor() as Interceptor

        val readAttempted = AtomicInteger(0)
        val blockForever = CountDownLatch(1)
        val infiniteSseSource =
            object : Source {
                override fun read(
                    sink: Buffer,
                    byteCount: Long,
                ): Long {
                    readAttempted.incrementAndGet()
                    blockForever.await(10, TimeUnit.SECONDS)
                    return -1L
                }

                override fun timeout(): Timeout = Timeout.NONE

                override fun close() {
                    blockForever.countDown()
                }
            }

        val request =
            Request
                .Builder()
                .url("https://api.example.com/events")
                .get()
                .build()
        val sseBody =
            object : ResponseBody() {
                private val buffered = infiniteSseSource.buffer()

                override fun contentType(): MediaType = "text/event-stream; charset=utf-8".toMediaType()

                override fun contentLength(): Long = -1L

                override fun source(): BufferedSource = buffered
            }
        val response =
            Response
                .Builder()
                .request(request)
                .protocol(Protocol.HTTP_1_1)
                .code(200)
                .message("OK")
                .addHeader("Content-Type", "text/event-stream; charset=utf-8")
                .body(sseBody)
                .build()

        val executor = Executors.newSingleThreadExecutor()
        try {
            val future = executor.submit<Response> { interceptor.intercept(FakeChain(request) { response }) }
            val returned = future.get(1, TimeUnit.SECONDS)
            assertSame(response, returned)
            assertEquals("Interceptor must not read SSE stream", 0, readAttempted.get())

            val listJson = JSONObject(invokeTool(module, NetworkTools.TOOL_LIST_RECENT, JSONObject()).text)
            val record = listJson.getJSONArray("records").getJSONObject(0)
            assertTrue(record.getString("bodySkippedReason").contains("text/event-stream"))
        } finally {
            blockForever.countDown()
            executor.shutdownNow()
        }
    }

    @Test
    fun `G-MASK-01 masks captured Authorization and password while leaving wire request untouched`() {
        val config = DroidXRayConfig.Builder().redactJsonKeys("password").build()
        val module = NetworkProbeModule(configProvider = { config })
        val interceptor = module.resolveOkHttpInterceptor() as Interceptor

        val rawAuth = "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig9876"
        val rawBody = """{"username":"a","password":"mySecretPassword"}"""
        val wireAuth = AtomicReference<String>()
        val wireBody = AtomicReference<String>()

        val request =
            Request
                .Builder()
                .url("https://api.example.com/auth/login")
                .addHeader("Authorization", rawAuth)
                .post(rawBody.toRequestBody("application/json".toMediaType()))
                .build()

        interceptor.intercept(
            FakeChain(request) { req ->
                wireAuth.set(req.header("Authorization"))
                val buf = Buffer()
                req.body!!.writeTo(buf)
                wireBody.set(buf.readUtf8())
                Response
                    .Builder()
                    .request(req)
                    .protocol(Protocol.HTTP_1_1)
                    .code(401)
                    .message("Unauthorized")
                    .addHeader("Set-Cookie", "session_token=secret_cookie_1234")
                    .body(
                        """{"error":"expired","access_token":"tok_secret_value"}"""
                            .toResponseBody("application/json".toMediaType()),
                    ).build()
            },
        )

        // Downstream server received 100% untouched wire request!
        assertEquals(rawAuth, wireAuth.get())
        assertEquals(rawBody, wireBody.get())

        val listJson = JSONObject(invokeTool(module, NetworkTools.TOOL_LIST_RECENT, JSONObject()).text)
        val requestId = listJson.getJSONArray("records").getJSONObject(0).getString("requestId")
        val detailJson =
            JSONObject(
                invokeTool(module, NetworkTools.TOOL_GET_DETAIL, JsonHelpers.obj { put("requestId", requestId) }).text,
            )

        assertEquals("Bearer eyJh...9876", detailJson.getJSONObject("requestHeaders").getString("Authorization"))
        val capturedReqBody = JSONObject(detailJson.getString("requestBody"))
        assertEquals("a", capturedReqBody.getString("username"))
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, capturedReqBody.getString("password"))

        assertEquals("sess...1234", detailJson.getJSONObject("responseHeaders").getString("Set-Cookie"))
        val capturedRespBody = JSONObject(detailJson.getString("responseBody"))
        assertEquals("expired", capturedRespBody.getString("error"))
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, capturedRespBody.getString("access_token"))
    }

    @Test
    fun `transparently gunzips gzipped response preview while leaving downstream stream intact`() {
        val module = NetworkProbeModule(configProvider = { DroidXRayConfig.Builder().build() })
        val interceptor = module.resolveOkHttpInterceptor() as Interceptor

        val originalJson = """{"user":"alice","access_token":"secret_jwt_value"}"""
        val gzippedBytes =
            Buffer().let { sink ->
                GzipSink(sink).buffer().use { gz -> gz.writeUtf8(originalJson) }
                sink.readByteArray()
            }

        val request =
            Request
                .Builder()
                .url("https://api.example.com/gzip-profile")
                .get()
                .build()
        val upstream =
            Response
                .Builder()
                .request(request)
                .protocol(Protocol.HTTP_1_1)
                .code(200)
                .message("OK")
                .addHeader("Content-Encoding", "gzip")
                .addHeader("Content-Type", "application/json")
                .body(gzippedBytes.toResponseBody("application/json".toMediaType()))
                .build()

        val returned = interceptor.intercept(FakeChain(request) { upstream })
        val downstreamRaw = returned.body!!.bytes()
        assertEquals(gzippedBytes.toList(), downstreamRaw.toList())

        val listJson = JSONObject(invokeTool(module, NetworkTools.TOOL_LIST_RECENT, JSONObject()).text)
        val requestId = listJson.getJSONArray("records").getJSONObject(0).getString("requestId")
        val detailJson =
            JSONObject(
                invokeTool(module, NetworkTools.TOOL_GET_DETAIL, JsonHelpers.obj { put("requestId", requestId) }).text,
            )
        val preview = JSONObject(detailJson.getString("responseBody"))
        assertEquals("alice", preview.getString("user"))
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, preview.getString("access_token"))
    }

    @Test
    fun `mock rule supports regex matching, single-shot times=1 consumption, delay, and SSE events`() {
        val events = CopyOnWriteArrayList<Pair<String, JSONObject>>()
        val module =
            NetworkProbeModule(
                configProvider = { DroidXRayConfig.Builder().build() },
                eventPublisher = { topic, payload -> events.add(topic to payload) },
            )
        val interceptor = module.resolveOkHttpInterceptor() as Interceptor

        val upsertResult =
            invokeTool(
                module,
                NetworkTools.TOOL_UPSERT_MOCK_RULE,
                JsonHelpers.obj {
                    put("method", "POST")
                    put("urlPattern", "regex:/api/v[0-9]+/checkout$")
                    put("statusCode", 201)
                    putObject("responseHeaders") {
                        put("X-Mock-Source", "droidxray")
                    }
                    put("responseBody", """{"orderId":"ord_42"}""")
                    put("delayMs", 15)
                    put("times", 1)
                },
            )
        assertFalse(upsertResult.isError)
        val ruleJson = JSONObject(upsertResult.text).getJSONObject("rule")
        val ruleId = ruleJson.getString("ruleId")
        assertEquals(1, ruleJson.getInt("remainingTimes"))
        assertEquals(0, ruleJson.getInt("hitCount"))
        assertEquals("application/json", ruleJson.getJSONObject("responseHeaders").getString("Content-Type"))

        val upstreamHits = AtomicInteger(0)
        val request =
            Request
                .Builder()
                .url("https://shop.example.com/api/v2/checkout")
                .post("""{"item":"phone"}""".toRequestBody("application/json".toMediaType()))
                .build()

        // First call: intercepted by mock rule without hitting upstream.
        val firstResponse =
            interceptor.intercept(
                FakeChain(request) {
                    upstreamHits.incrementAndGet()
                    error("Upstream should not be called when mock matches")
                },
            )
        assertEquals(0, upstreamHits.get())
        assertEquals(201, firstResponse.code)
        assertEquals("droidxray", firstResponse.header("X-Mock-Source"))
        assertEquals("""{"orderId":"ord_42"}""", firstResponse.body!!.string())

        // Verify SSE events emitted for mock_matched and network_recorded.
        val mockEvent = events.firstOrNull { it.first == NetworkCaptureCodec.TOPIC_MOCK_MATCHED }?.second
        assertNotNull(mockEvent)
        assertEquals(ruleId, mockEvent!!.getString("ruleId"))
        assertEquals(0, mockEvent.getInt("remainingTimes"))
        assertEquals(201, mockEvent.getInt("statusCode"))
        assertTrue(events.any { it.first == NetworkCaptureCodec.TOPIC_NETWORK_RECORDED })

        // Rule auto-removed after times=1 hit; second call reaches real upstream.
        val secondResponse =
            interceptor.intercept(
                FakeChain(request) { req ->
                    upstreamHits.incrementAndGet()
                    Response
                        .Builder()
                        .request(req)
                        .protocol(Protocol.HTTP_1_1)
                        .code(503)
                        .message("Service Unavailable")
                        .body("""{"retry":true}""".toResponseBody("application/json".toMediaType()))
                        .build()
                },
            )
        assertEquals(1, upstreamHits.get())
        assertEquals(503, secondResponse.code)

        val remainingRules = JSONObject(invokeTool(module, NetworkTools.TOOL_REMOVE_MOCK_RULES, JSONObject()).text)
        assertEquals(0, remainingRules.getInt("removedCount"))
        assertEquals(0, remainingRules.getJSONArray("rules").length())
    }

    @Test
    fun `records IO exceptions and surfaces them via onlyErrors filter`() {
        val module = NetworkProbeModule(configProvider = { DroidXRayConfig.Builder().build() })
        val interceptor = module.resolveOkHttpInterceptor() as Interceptor
        val request =
            Request
                .Builder()
                .url("https://api.example.com/unstable")
                .get()
                .build()

        var thrown: IOException? = null
        try {
            interceptor.intercept(FakeChain(request) { throw IOException("Connection reset by peer") })
        } catch (ioe: IOException) {
            thrown = ioe
        }
        assertNotNull(thrown)
        assertEquals("Connection reset by peer", thrown!!.message)

        val errorsJson =
            JSONObject(
                invokeTool(
                    module,
                    NetworkTools.TOOL_LIST_RECENT,
                    JsonHelpers.obj { put("onlyErrors", true) },
                ).text,
            )
        val records = errorsJson.getJSONArray("records")
        assertEquals(1, records.length())
        val rec = records.getJSONObject(0)
        assertTrue(rec.isNull("statusCode"))
        assertTrue(rec.getString("error").contains("Connection reset by peer"))
    }

    @Test
    fun `returns structured UNAVAILABLE responses when OkHttp is absent on classpath`() {
        val module =
            NetworkProbeModule(
                configProvider = { DroidXRayConfig.Builder().build() },
                eventPublisher = { _, _ -> },
                okHttpClientPresentCheck = { false },
                okHttpInterceptorPresentCheck = { false },
                clockMs = { 1_700_000_000_000L },
            )

        assertNull(module.resolveOkHttpInterceptor())
        assertFalse(module.isAttached())
        assertEquals(4, module.tools().size)

        val listResult = invokeTool(module, NetworkTools.TOOL_LIST_RECENT, JSONObject())
        assertFalse(listResult.isError)
        val listJson = JSONObject(listResult.text)
        assertFalse(listJson.getBoolean("available"))
        assertEquals("OkHttp not found on classpath", listJson.getString("reason"))
        assertEquals(0, listJson.getJSONArray("records").length())
        assertEquals(4_194_304, listJson.getInt("bufferBytesMax"))

        val detailResult =
            invokeTool(module, NetworkTools.TOOL_GET_DETAIL, JsonHelpers.obj { put("requestId", "req_1") })
        assertTrue(detailResult.isError)
        assertEquals(NetworkTools.ERR_PROBE_UNAVAILABLE, JSONObject(detailResult.text).getString("errorCode"))

        val upsertResult =
            invokeTool(
                module,
                NetworkTools.TOOL_UPSERT_MOCK_RULE,
                JsonHelpers.obj {
                    put("urlPattern", "/login")
                    put("responseBody", "{}")
                },
            )
        assertTrue(upsertResult.isError)
        assertEquals(NetworkTools.ERR_PROBE_UNAVAILABLE, JSONObject(upsertResult.text).getString("errorCode"))

        val removeResult = invokeTool(module, NetworkTools.TOOL_REMOVE_MOCK_RULES, JSONObject())
        assertTrue(removeResult.isError)
        assertEquals(NetworkTools.ERR_PROBE_UNAVAILABLE, JSONObject(removeResult.text).getString("errorCode"))
    }

    @Test
    fun `integrates with real OkHttpClient over local loopback ServerSocket`() {
        val module = NetworkProbeModule(configProvider = { DroidXRayConfig.Builder().build() })
        val interceptor = module.resolveOkHttpInterceptor() as Interceptor
        val server = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))
        val serverExecutor = Executors.newSingleThreadExecutor()
        val responseBodyText = """{"ok":true,"token":"visible"}"""
        try {
            val serverFuture =
                serverExecutor.submit {
                    server.accept().use { socket ->
                        val reader = socket.getInputStream().bufferedReader()
                        var line = reader.readLine()
                        while (line != null && line.isNotEmpty()) {
                            line = reader.readLine()
                        }
                        val httpReply =
                            "HTTP/1.1 200 OK\r\n" +
                                "Content-Type: application/json\r\n" +
                                "Content-Length: ${responseBodyText.toByteArray().size}\r\n" +
                                "Connection: close\r\n\r\n" +
                                responseBodyText
                        socket.getOutputStream().write(httpReply.toByteArray(Charsets.UTF_8))
                        socket.getOutputStream().flush()
                    }
                }

            val client = OkHttpClient.Builder().addInterceptor(interceptor).build()
            val req =
                Request
                    .Builder()
                    .url("http://127.0.0.1:${server.localPort}/ping")
                    .addHeader("Authorization", "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig9876")
                    .get()
                    .build()
            client.newCall(req).execute().use { resp ->
                assertEquals(200, resp.code)
                assertEquals(responseBodyText, resp.body!!.string())
            }
            serverFuture.get(5, TimeUnit.SECONDS)

            val listJson = JSONObject(invokeTool(module, NetworkTools.TOOL_LIST_RECENT, JSONObject()).text)
            val records = listJson.getJSONArray("records")
            assertEquals(1, records.length())
            val reqId = records.getJSONObject(0).getString("requestId")
            val detailJson =
                JSONObject(
                    invokeTool(module, NetworkTools.TOOL_GET_DETAIL, JsonHelpers.obj { put("requestId", reqId) }).text,
                )
            assertEquals("Bearer eyJh...9876", detailJson.getJSONObject("requestHeaders").getString("Authorization"))
            assertEquals(responseBodyText, detailJson.getString("responseBody"))
        } finally {
            server.close()
            serverExecutor.shutdownNow()
        }
    }

    private fun buildLargeJsonPayload(targetBytes: Int): String {
        val prefix = """{"status":"ok","data":""""
        val suffix = """"}"""
        val fillerLength = targetBytes - prefix.length - suffix.length
        return buildString(targetBytes) {
            append(prefix)
            repeat(fillerLength) { index -> append(('a' + (index % 26))) }
            append(suffix)
        }
    }

    private fun invokeTool(
        module: NetworkProbeModule,
        name: String,
        args: JSONObject,
    ): McpToolResult {
        val tool: McpTool = module.tools().first { it.name == name }
        return tool.handler.execute(args)
    }

    private class FakeChain(
        private val initialRequest: Request,
        private val onProceed: (Request) -> Response,
    ) : Interceptor.Chain {
        override fun request(): Request = initialRequest

        override fun proceed(request: Request): Response = onProceed(request)

        override fun connection(): Connection? = null

        override fun call(): Call = throw UnsupportedOperationException("Not used in unit tests")

        override fun connectTimeoutMillis(): Int = 10_000

        override fun withConnectTimeout(
            timeout: Int,
            unit: TimeUnit,
        ): Interceptor.Chain = this

        override fun readTimeoutMillis(): Int = 10_000

        override fun withReadTimeout(
            timeout: Int,
            unit: TimeUnit,
        ): Interceptor.Chain = this

        override fun writeTimeoutMillis(): Int = 10_000

        override fun withWriteTimeout(
            timeout: Int,
            unit: TimeUnit,
        ): Interceptor.Chain = this
    }
}
