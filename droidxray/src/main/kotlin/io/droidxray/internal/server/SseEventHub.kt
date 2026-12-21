package io.droidxray.internal.server

import io.droidxray.internal.mcp.McpJsonRpcEngine
import io.droidxray.internal.util.SafeCatcher
import org.json.JSONObject
import java.io.OutputStream
import java.net.Socket
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

internal enum class SseChannel {
    MCP,
    CONSOLE,
}

/**
 * Single-writer SSE multiplexer managing both `GET /mcp` and `GET /api/v1/events` subscribers
 * outside the 4-thread RPC worker pool (docs/04 §2.3 & §4).
 *
 * Guarantees:
 * - Active SSE client count is strictly bounded by [maxClients] (default 4); opening a new stream
 *   at capacity evicts and closes the oldest connection.
 * - All socket writes (`: ping\n\n` keepalives, `notifications/tools/list_changed`, and throttled
 *   console events) serialize onto [writerExecutor] so frames never interleave.
 * - Console event topics throttle/coalesce at [consoleThrottleMs] (100ms per docs/06 §3.4).
 */
internal class SseEventHub(
    private val writerExecutor: ScheduledExecutorService,
    private val maxClients: Int = McpServerConfig.DEFAULT_MAX_SSE_CLIENTS,
    private val keepAliveIntervalMs: Long = McpServerConfig.DEFAULT_SSE_KEEPALIVE_MS,
    private val consoleThrottleMs: Long = DEFAULT_CONSOLE_THROTTLE_MS,
) {
    private val clients = ArrayDeque<SseSubscriber>()
    private val activeCount = AtomicInteger(0)
    private val closed = AtomicBoolean(false)

    // Accessed exclusively on writerExecutor.
    private val lastConsoleEmitMs = HashMap<String, Long>()
    private val pendingCoalescedEvents = HashMap<String, String>()
    private val scheduledFlushes = HashMap<String, ScheduledFuture<*>>()

    @Volatile
    private var keepAliveTask: ScheduledFuture<*>? = null

    internal fun startKeepAlive() {
        if (closed.get()) {
            return
        }
        keepAliveTask?.cancel(false)
        keepAliveTask =
            SafeCatcher.runIsolatedOrNull {
                writerExecutor.scheduleAtFixedRate(
                    { sendKeepAlivePingsOnWriter() },
                    keepAliveIntervalMs,
                    keepAliveIntervalMs,
                    TimeUnit.MILLISECONDS,
                )
            }
    }

    internal fun register(
        channel: SseChannel,
        socket: Socket,
        outputStream: OutputStream,
        sessionId: String? = null,
    ) {
        if (closed.get()) {
            SafeCatcher.runIsolated { socket.close() }
            return
        }
        val subscriber = SseSubscriber(channel, socket, outputStream, sessionId)
        val submitted =
            SafeCatcher
                .runIsolated {
                    writerExecutor.execute { addSubscriberOnWriter(subscriber) }
                    true
                }.getOrDefault(false)
        if (!submitted) {
            subscriber.closeQuietly()
        }
    }

    internal fun broadcastToolsListChanged() {
        if (closed.get()) {
            return
        }
        val payload = McpJsonRpcEngine.toolsListChangedNotificationJson()
        val frame = formatSseFrame(eventName = "message", data = payload)
        SafeCatcher.runIsolated {
            writerExecutor.execute { broadcastFrameOnWriter(SseChannel.MCP, frame) }
        }
    }

    internal fun publishConsoleEvent(
        topic: String,
        payload: JSONObject,
    ) {
        if (closed.get() || topic.isBlank()) {
            return
        }
        SafeCatcher.runIsolated {
            writerExecutor.execute { enqueueConsoleEventOnWriter(topic, payload.toString()) }
        }
    }

    internal fun closeSession(sessionId: String) {
        if (closed.get() || sessionId.isBlank()) {
            return
        }
        SafeCatcher.runIsolated {
            writerExecutor.execute { closeSessionOnWriter(sessionId) }
        }
    }

    internal fun activeConnectionCount(): Int = activeCount.get()

    internal fun closeAll() {
        if (!closed.compareAndSet(false, true)) {
            return
        }
        keepAliveTask?.cancel(false)
        keepAliveTask = null
        val scheduled =
            SafeCatcher
                .runIsolated {
                    writerExecutor.submit { closeAllOnWriter() }.get(CLOSE_WAIT_MS, TimeUnit.MILLISECONDS)
                    true
                }.getOrDefault(false)
        if (!scheduled) {
            activeCount.set(0)
        }
    }

    private fun addSubscriberOnWriter(subscriber: SseSubscriber) {
        if (closed.get()) {
            subscriber.closeQuietly()
            return
        }
        while (clients.size >= maxClients) {
            val evicted = clients.removeFirst()
            evicted.closeQuietly()
        }
        clients.addLast(subscriber)
        activeCount.set(clients.size)
    }

    private fun sendKeepAlivePingsOnWriter() {
        if (closed.get() || clients.isEmpty()) {
            return
        }
        writeToMatchingSubscribers(channel = null, frameBytes = PING_FRAME_BYTES)
    }

    private fun broadcastFrameOnWriter(
        channel: SseChannel,
        frame: String,
    ) {
        if (closed.get() || clients.isEmpty()) {
            return
        }
        writeToMatchingSubscribers(channel = channel, frameBytes = frame.toByteArray(Charsets.UTF_8))
    }

    private fun enqueueConsoleEventOnWriter(
        topic: String,
        dataJson: String,
    ) {
        if (closed.get()) {
            return
        }
        val now = System.currentTimeMillis()
        val lastEmit = lastConsoleEmitMs[topic] ?: 0L
        val elapsed = now - lastEmit
        if (elapsed >= consoleThrottleMs || consoleThrottleMs <= 0L) {
            scheduledFlushes.remove(topic)?.cancel(false)
            pendingCoalescedEvents.remove(topic)
            lastConsoleEmitMs[topic] = now
            broadcastFrameOnWriter(SseChannel.CONSOLE, formatSseFrame(topic, dataJson))
            return
        }

        pendingCoalescedEvents[topic] = dataJson
        if (!scheduledFlushes.containsKey(topic)) {
            val delayMs = (consoleThrottleMs - elapsed).coerceAtLeast(1L)
            val future =
                SafeCatcher.runIsolatedOrNull {
                    writerExecutor.schedule(
                        { flushCoalescedTopicOnWriter(topic) },
                        delayMs,
                        TimeUnit.MILLISECONDS,
                    )
                }
            if (future != null) {
                scheduledFlushes[topic] = future
            }
        }
    }

    private fun flushCoalescedTopicOnWriter(topic: String) {
        scheduledFlushes.remove(topic)
        val pending = pendingCoalescedEvents.remove(topic) ?: return
        if (closed.get()) {
            return
        }
        lastConsoleEmitMs[topic] = System.currentTimeMillis()
        broadcastFrameOnWriter(SseChannel.CONSOLE, formatSseFrame(topic, pending))
    }

    private fun closeSessionOnWriter(sessionId: String) {
        val iterator = clients.iterator()
        while (iterator.hasNext()) {
            val client = iterator.next()
            if (client.channel == SseChannel.MCP && client.sessionId == sessionId) {
                iterator.remove()
                client.closeQuietly()
            }
        }
        activeCount.set(clients.size)
    }

    private fun closeAllOnWriter() {
        for (future in scheduledFlushes.values) {
            future.cancel(false)
        }
        scheduledFlushes.clear()
        pendingCoalescedEvents.clear()
        while (clients.isNotEmpty()) {
            clients.removeFirst().closeQuietly()
        }
        activeCount.set(0)
    }

    private fun writeToMatchingSubscribers(
        channel: SseChannel?,
        frameBytes: ByteArray,
    ) {
        val iterator = clients.iterator()
        while (iterator.hasNext()) {
            val subscriber = iterator.next()
            if (channel != null && subscriber.channel != channel) {
                continue
            }
            val ok = subscriber.writeAndFlush(frameBytes)
            if (!ok) {
                iterator.remove()
                subscriber.closeQuietly()
            }
        }
        activeCount.set(clients.size)
    }

    private fun formatSseFrame(
        eventName: String,
        data: String,
    ): String {
        val builder = StringBuilder(eventName.length + data.length + 24)
        builder.append("event: ").append(eventName).append('\n')
        for (line in data.split('\n')) {
            builder.append("data: ").append(line.trimEnd('\r')).append('\n')
        }
        builder.append('\n')
        return builder.toString()
    }

    private class SseSubscriber(
        val channel: SseChannel,
        private val socket: Socket,
        private val outputStream: OutputStream,
        val sessionId: String?,
    ) {
        fun writeAndFlush(bytes: ByteArray): Boolean {
            if (socket.isClosed || socket.isOutputShutdown) {
                return false
            }
            return SafeCatcher
                .runIsolated {
                    outputStream.write(bytes)
                    outputStream.flush()
                    true
                }.getOrDefault(false)
        }

        fun closeQuietly() {
            SafeCatcher.runIsolated { socket.close() }
        }
    }

    internal companion object {
        const val DEFAULT_CONSOLE_THROTTLE_MS: Long = 100L
        private const val CLOSE_WAIT_MS: Long = 1_000L
        private val PING_FRAME_BYTES: ByteArray = ": ping\n\n".toByteArray(Charsets.UTF_8)
    }
}
