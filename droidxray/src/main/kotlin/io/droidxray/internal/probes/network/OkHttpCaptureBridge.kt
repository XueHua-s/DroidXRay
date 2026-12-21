package io.droidxray.internal.probes.network

import io.droidxray.DroidXRayConfig
import io.droidxray.internal.util.SafeCatcher
import okhttp3.Headers
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONObject
import java.io.IOException

/**
 * Isolated OkHttp [Interceptor] bridge for DroidXRay network capture and live mocking.
 *
 * Together with its private collaborator [OkHttpStreamPeeker], this is the sole OkHttp/Okio
 * bytecode island inside `io.droidxray.internal.probes.network`. It is instantiated exclusively
 * behind `ClassPresenceGate` via `NetworkProbeModule.createOkHttpBridge()`, and its constructor is
 * kept from R8 inlining in `droidxray/proguard-rules.pro`.
 */
internal class OkHttpCaptureBridge(
    private val configProvider: () -> DroidXRayConfig,
    private val buffer: NetworkRingBuffer,
    private val mockRegistry: MockRuleRegistry,
    private val idGenerator: () -> String,
    private val eventPublisher: (topic: String, payload: JSONObject) -> Unit,
    private val clockMs: () -> Long = { System.currentTimeMillis() },
) : Interceptor {
    @Throws(IOException::class)
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val config = configProvider()
        val requestId = idGenerator()
        val startWallMs = clockMs()
        val startNano = System.nanoTime()
        val requestSnapshot = captureRequest(request, config)

        val mockMatch = mockRegistry.matchAndConsume(request.method, request.url.toString())
        if (mockMatch != null) {
            return executeMock(request, requestId, startWallMs, startNano, requestSnapshot, mockMatch, config)
        }

        val response =
            try {
                chain.proceed(request)
            } catch (ioe: IOException) {
                recordIoFailure(requestId, startWallMs, startNano, requestSnapshot, ioe)
                throw ioe
            }

        val responseSnapshot = captureResponse(request, response, config)
        val transaction =
            NetworkCaptureCodec.newTransaction(
                requestId = requestId,
                timestampMs = startWallMs,
                durationMs = elapsedMs(startNano),
                mockRuleId = null,
                error = null,
                request = requestSnapshot,
                response = responseSnapshot,
            )
        buffer.record(transaction)
        publishEvent(NetworkCaptureCodec.TOPIC_NETWORK_RECORDED, transaction.toSummaryJson())
        return response
    }

    private fun executeMock(
        request: Request,
        requestId: String,
        startWallMs: Long,
        startNano: Long,
        requestSnapshot: NetworkRequestSnapshot,
        match: MockMatchResult,
        config: DroidXRayConfig,
    ): Response {
        val rule = match.rule
        NetworkCaptureCodec.sleepInterruptSafe(rule.delayMs)

        val contentType =
            rule.responseHeaders.entries
                .firstOrNull { it.key.equals(MockRuleRegistry.CONTENT_TYPE_HEADER, ignoreCase = true) }
                ?.value ?: MockRuleRegistry.DEFAULT_CONTENT_TYPE

        val syntheticResponse = buildSyntheticResponse(request, rule, contentType)
        val responseSnapshot = NetworkCaptureCodec.buildMockResponseSnapshot(rule, contentType, config)
        val transaction =
            NetworkCaptureCodec.newTransaction(
                requestId = requestId,
                timestampMs = startWallMs,
                durationMs = elapsedMs(startNano),
                mockRuleId = rule.ruleId,
                error = null,
                request = requestSnapshot,
                response = responseSnapshot,
            )
        buffer.record(transaction)

        val mockEvent =
            NetworkCaptureCodec.buildMockMatchedEvent(
                rule = rule,
                requestId = requestId,
                method = request.method,
                url = request.url.toString(),
                remainingTimes = match.remainingTimes,
                timestampMs = startWallMs,
            )
        publishEvent(NetworkCaptureCodec.TOPIC_MOCK_MATCHED, mockEvent)
        publishEvent(NetworkCaptureCodec.TOPIC_NETWORK_RECORDED, transaction.toSummaryJson())
        return syntheticResponse
    }

    private fun buildSyntheticResponse(
        request: Request,
        rule: MockRule,
        contentType: String,
    ): Response {
        val builder =
            Response
                .Builder()
                .request(request)
                .protocol(Protocol.HTTP_1_1)
                .code(rule.statusCode)
                .message(NetworkCaptureCodec.httpStatusMessage(rule.statusCode))
        for ((name, value) in rule.responseHeaders) {
            builder.addHeader(name, value)
        }
        builder.body(rule.responseBody.toResponseBody(contentType.toMediaTypeOrNull()))
        return builder.build()
    }

    private fun recordIoFailure(
        requestId: String,
        startWallMs: Long,
        startNano: Long,
        requestSnapshot: NetworkRequestSnapshot,
        ioe: IOException,
    ) {
        val message = ioe.message?.takeIf { it.isNotBlank() }
        val errorSummary = if (message != null) "${ioe.javaClass.simpleName}: $message" else ioe.javaClass.simpleName
        val failedResponse =
            NetworkCaptureCodec.buildSkippedResponseSnapshot(
                statusCode = null,
                contentType = null,
                headers = emptyMap(),
                bytes = 0L,
                skipReason = null,
            )
        val transaction =
            NetworkCaptureCodec.newTransaction(
                requestId = requestId,
                timestampMs = startWallMs,
                durationMs = elapsedMs(startNano),
                mockRuleId = null,
                error = errorSummary,
                request = requestSnapshot,
                response = failedResponse,
            )
        buffer.record(transaction)
        publishEvent(NetworkCaptureCodec.TOPIC_NETWORK_RECORDED, transaction.toSummaryJson())
    }

    private fun captureRequest(
        request: Request,
        config: DroidXRayConfig,
    ): NetworkRequestSnapshot {
        val maskedHeaders = NetworkMasker.maskHeaders(headersToPairs(request.headers), config.redactedHeaders)
        val body = request.body
        if (body == null) {
            return NetworkRequestSnapshot(request.method, request.url.toString(), maskedHeaders, null, 0L, false)
        }

        val contentType = body.contentType()?.toString() ?: request.header(MockRuleRegistry.CONTENT_TYPE_HEADER)
        val declaredLen = safeContentLength { body.contentLength() }
        val skipReason = NetworkCaptureCodec.mediaOrStreamSkipReason(contentType)
        if (skipReason != null || body.isOneShot() || body.isDuplex()) {
            return NetworkRequestSnapshot(
                method = request.method,
                url = request.url.toString(),
                headers = maskedHeaders,
                body = null,
                bytes = declaredLen,
                bodyTruncated = false,
            )
        }

        val maxCapture = config.maxBodyCaptureBytes.coerceAtLeast(1)
        val isGzip = request.header(HEADER_CONTENT_ENCODING)?.trim().equals(ENCODING_GZIP, ignoreCase = true)
        val charset = body.contentType()?.charset(Charsets.UTF_8) ?: Charsets.UTF_8
        val captured =
            SafeCatcher.runIsolatedOrNull {
                val streamBytes = OkHttpStreamPeeker.captureRequestBody(body, maxCapture, isGzip)
                val text = NetworkCaptureCodec.decodeSafely(streamBytes.bytes, charset, streamBytes.truncated)
                val masked =
                    NetworkMasker.maskJsonBody(
                        body = text,
                        redactedJsonKeys = config.redactedJsonKeys,
                        allowTruncatedJsonFallback = streamBytes.truncated,
                    )
                val totalBytes = if (declaredLen > 0L) declaredLen else streamBytes.totalBytesWritten
                RequestBodyCapture(masked, totalBytes, streamBytes.truncated)
            }

        return NetworkRequestSnapshot(
            method = request.method,
            url = request.url.toString(),
            headers = maskedHeaders,
            body = captured?.body,
            bytes = captured?.totalBytes ?: declaredLen,
            bodyTruncated = captured?.truncated ?: false,
        )
    }

    private fun captureResponse(
        request: Request,
        response: Response,
        config: DroidXRayConfig,
    ): NetworkResponseSnapshot {
        val maskedHeaders = NetworkMasker.maskHeaders(headersToPairs(response.headers), config.redactedHeaders)
        val body = response.body
        val contentType = response.header(MockRuleRegistry.CONTENT_TYPE_HEADER) ?: body?.contentType()?.toString()
        val declaredLen = if (body != null) safeContentLength { body.contentLength() } else 0L

        val skipReason = NetworkCaptureCodec.mediaOrStreamSkipReason(contentType)
        if (skipReason != null) {
            // G-MCP-03: zero bytes read or copied from binary media or infinite event streams.
            return NetworkCaptureCodec.buildSkippedResponseSnapshot(
                response.code,
                contentType,
                maskedHeaders,
                declaredLen,
                skipReason,
            )
        }
        if (body == null || NetworkCaptureCodec.hasNoHttpBody(request.method, response.code)) {
            return NetworkCaptureCodec.buildSkippedResponseSnapshot(
                response.code,
                contentType,
                maskedHeaders,
                declaredLen,
                null,
            )
        }

        val maxCapture = config.maxBodyCaptureBytes.coerceAtLeast(1)
        val isGzip = response.header(HEADER_CONTENT_ENCODING)?.trim().equals(ENCODING_GZIP, ignoreCase = true)
        val charset = body.contentType()?.charset(Charsets.UTF_8) ?: Charsets.UTF_8

        val peekResult = SafeCatcher.runIsolated { OkHttpStreamPeeker.peekResponseBody(body, maxCapture, isGzip) }
        val peeked = peekResult.getOrNull()
        if (peeked == null) {
            val failure = peekResult.exceptionOrNull()?.javaClass?.simpleName ?: "IOError"
            return NetworkCaptureCodec.buildSkippedResponseSnapshot(
                response.code,
                contentType,
                maskedHeaders,
                declaredLen,
                "Body capture failed ($failure)",
            )
        }

        val totalResponseBytes = if (declaredLen > 0L) declaredLen else peeked.observedBytes
        val bodyInput =
            NetworkCaptureCodec.CapturedBodyInput(
                rawBytes = peeked.bytes,
                charset = charset,
                peekTruncated = peeked.truncated,
                totalBytes = totalResponseBytes,
            )
        return NetworkCaptureCodec.buildCapturedResponseSnapshot(
            statusCode = response.code,
            contentType = contentType,
            maskedHeaders = maskedHeaders,
            bodyInput = bodyInput,
            config = config,
        )
    }

    private fun publishEvent(
        topic: String,
        payload: JSONObject,
    ) {
        SafeCatcher.runIsolated { eventPublisher(topic, payload) }
    }

    private fun headersToPairs(headers: Headers): List<Pair<String, String>> {
        val count = headers.size
        if (count == 0) {
            return emptyList()
        }
        val list = ArrayList<Pair<String, String>>(count)
        for (index in 0 until count) {
            list.add(headers.name(index) to headers.value(index))
        }
        return list
    }

    private fun safeContentLength(provider: () -> Long): Long {
        val length = SafeCatcher.runIsolatedOrDefault(-1L, provider)
        return if (length >= 0L) length else 0L
    }

    private fun elapsedMs(startNano: Long): Long = ((System.nanoTime() - startNano) / NANOS_PER_MS).coerceAtLeast(0L)

    private class RequestBodyCapture(
        val body: String?,
        val totalBytes: Long,
        val truncated: Boolean,
    )

    internal companion object {
        private const val HEADER_CONTENT_ENCODING: String = "Content-Encoding"
        private const val ENCODING_GZIP: String = "gzip"
        private const val NANOS_PER_MS: Long = 1_000_000L
    }
}
