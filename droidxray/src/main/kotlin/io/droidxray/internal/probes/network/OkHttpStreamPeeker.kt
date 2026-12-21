package io.droidxray.internal.probes.network

import io.droidxray.internal.util.SafeCatcher
import okhttp3.RequestBody
import okhttp3.ResponseBody
import okio.Buffer
import okio.GzipSource
import okio.Sink
import okio.Timeout
import okio.buffer
import java.io.ByteArrayOutputStream
import java.io.IOException

internal class CapturedStreamBytes(
    val bytes: ByteArray,
    val totalBytesWritten: Long,
    val truncated: Boolean,
)

internal class PeekedStreamBytes(
    val bytes: ByteArray,
    val truncated: Boolean,
    val observedBytes: Long,
)

/**
 * Non-destructive Okio stream peeker and bounded Gzip decoder for OkHttp request/response bodies.
 *
 * Cross-module `compileOnly` isolation invariant: this object imports `okhttp3.*` and `okio.*`
 * types and MUST ONLY be referenced from [OkHttpCaptureBridge] (never from [NetworkProbeModule]
 * or any non-OkHttp module). `OkHttpCaptureBridge.<init>` is pinned in `droidxray/proguard-rules.pro`
 * so barebone hosts without OkHttp never trigger ART class verification on either class.
 */
internal object OkHttpStreamPeeker {
    private const val COPY_CHUNK_BYTES: Long = 8_192L
    private const val INITIAL_CAPTURE_CAPACITY: Int = 4_096
    private const val INITIAL_GZIP_CAPACITY: Int = 8_192

    /**
     * Captures up to [maxCaptureBytes] from [body] using a bounded [Sink] so large uploads never
     * expand the Android heap, optionally gunzipping the captured bytes when [isGzip] is `true`.
     */
    internal fun captureRequestBody(
        body: RequestBody,
        maxCaptureBytes: Int,
        isGzip: Boolean,
    ): CapturedStreamBytes {
        val sink = BoundedCaptureSink(maxCaptureBytes)
        val bufferedSink = sink.buffer()
        body.writeTo(bufferedSink)
        bufferedSink.flush()
        val rawBytes = sink.capturedBytes()
        val decoded =
            if (isGzip) {
                gunzipBounded(rawBytes, maxCaptureBytes, compressedWasTruncated = sink.truncated)
            } else {
                BoundedBytes(rawBytes, sink.truncated)
            }
        return CapturedStreamBytes(
            bytes = decoded.bytes,
            totalBytesWritten = sink.totalBytesWritten,
            truncated = decoded.truncated,
        )
    }

    /**
     * Non-destructively peeks at most [maxCaptureBytes] from [body] without advancing the host's
     * underlying `BufferedSource`, transparently gunzipping the cloned preview when [isGzip] is set.
     */
    internal fun peekResponseBody(
        body: ResponseBody,
        maxCaptureBytes: Int,
        isGzip: Boolean,
    ): PeekedStreamBytes {
        val source = body.source()
        // Request one sentinel byte past maxCaptureBytes so we distinguish exact-limit bodies
        // from truncated bodies without pulling multi-megabyte responses into Okio's buffer.
        source.request(maxCaptureBytes.toLong() + 1L)
        // Clone the internal segment chain so downstream OkHttp readers consume the original
        // stream from byte 0 without seeing any mutation or exhaustion.
        val cloned = source.buffer.clone()
        try {
            val observedBufferBytes = cloned.size
            if (isGzip) {
                val compressedTruncated = observedBufferBytes > maxCaptureBytes.toLong()
                val gunzipped = readGzipBounded(cloned, maxCaptureBytes, compressedTruncated)
                return PeekedStreamBytes(
                    bytes = gunzipped.bytes,
                    truncated = gunzipped.truncated,
                    observedBytes = maxOf(observedBufferBytes, gunzipped.bytes.size.toLong()),
                )
            }
            val truncated = observedBufferBytes > maxCaptureBytes.toLong()
            val takeCount = minOf(observedBufferBytes, maxCaptureBytes.toLong())
            return PeekedStreamBytes(
                bytes = cloned.readByteArray(takeCount),
                truncated = truncated,
                observedBytes = observedBufferBytes,
            )
        } finally {
            cloned.close()
        }
    }

    private fun readGzipBounded(
        compressedBuffer: Buffer,
        maxCaptureBytes: Int,
        compressedWasTruncated: Boolean,
    ): BoundedBytes {
        val output = ByteArrayOutputStream(minOf(maxCaptureBytes, INITIAL_GZIP_CAPACITY))
        val chunk = Buffer()
        val gzipSource = GzipSource(compressedBuffer)
        var truncated = compressedWasTruncated
        try {
            if (copyGzipChunks(gzipSource, chunk, output, maxCaptureBytes)) {
                truncated = true
            }
        } catch (ioe: IOException) {
            // A cloned compressed prefix capped at maxCaptureBytes often terminates mid-deflate-block
            // or before the Gzip CRC trailer. Keep the valid decompressed prefix when available.
            if (output.size() == 0) {
                throw ioe
            }
            truncated = true
        } finally {
            SafeCatcher.runIsolated { gzipSource.close() }
            chunk.clear()
        }
        return BoundedBytes(output.toByteArray(), truncated)
    }

    private fun copyGzipChunks(
        gzipSource: GzipSource,
        chunk: Buffer,
        output: ByteArrayOutputStream,
        maxCaptureBytes: Int,
    ): Boolean {
        while (output.size() <= maxCaptureBytes) {
            val remaining = (maxCaptureBytes + 1 - output.size()).toLong()
            val read = gzipSource.read(chunk, minOf(remaining, COPY_CHUNK_BYTES))
            if (read == -1L) {
                return false
            }
            val bytes = chunk.readByteArray(read)
            val writable = minOf(bytes.size, maxCaptureBytes - output.size())
            if (writable > 0) {
                output.write(bytes, 0, writable)
            }
            if (writable < bytes.size) {
                return true
            }
        }
        return true
    }

    private fun gunzipBounded(
        rawCompressed: ByteArray,
        maxCaptureBytes: Int,
        compressedWasTruncated: Boolean,
    ): BoundedBytes {
        val input = Buffer().write(rawCompressed)
        return try {
            readGzipBounded(input, maxCaptureBytes, compressedWasTruncated = compressedWasTruncated)
        } finally {
            input.clear()
        }
    }

    private class BoundedBytes(
        val bytes: ByteArray,
        val truncated: Boolean,
    )

    private class BoundedCaptureSink(
        private val limitBytes: Int,
    ) : Sink {
        private val out = ByteArrayOutputStream(minOf(limitBytes, INITIAL_CAPTURE_CAPACITY))
        var totalBytesWritten: Long = 0L
            private set
        var truncated: Boolean = false
            private set

        override fun write(
            source: Buffer,
            byteCount: Long,
        ) {
            var remaining = byteCount
            while (remaining > 0L) {
                val chunkSize = minOf(remaining, COPY_CHUNK_BYTES)
                val bytes = source.readByteArray(chunkSize)
                totalBytesWritten += bytes.size
                val spaceLeft = limitBytes - out.size()
                if (spaceLeft > 0) {
                    val toWrite = minOf(spaceLeft, bytes.size)
                    out.write(bytes, 0, toWrite)
                    if (toWrite < bytes.size) {
                        truncated = true
                    }
                } else {
                    truncated = true
                }
                remaining -= chunkSize
            }
        }

        override fun flush() = Unit

        override fun timeout(): Timeout = Timeout.NONE

        override fun close() = Unit

        fun capturedBytes(): ByteArray = out.toByteArray()
    }
}
