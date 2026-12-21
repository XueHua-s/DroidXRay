package io.droidxray.sample

import android.util.Log
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Embedded loopback-only HTTP/1.1 backend driving the DroidXRay 5-Second Hero Demo and
 * 50-concurrency stress burst without requiring any external internet connectivity.
 */
internal class DemoBackendServer {
    private val running = AtomicBoolean(false)
    private val acceptExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val workerExecutor: ExecutorService = Executors.newFixedThreadPool(WORKER_THREADS)
    private val stressBlob: ByteArray = buildStressPayload()

    @Volatile
    private var serverSocket: ServerSocket? = null

    @Volatile
    var boundPort: Int = -1
        private set

    val baseUrl: String
        get() = "http://127.0.0.1:$boundPort"

    fun start(): Int {
        if (!running.compareAndSet(false, true)) {
            return boundPort
        }
        val socket = ServerSocket()
        socket.reuseAddress = true
        socket.bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0), BACKLOG)
        serverSocket = socket
        boundPort = socket.localPort
        acceptExecutor.execute { acceptLoop(socket) }
        return boundPort
    }

    fun stop() {
        if (!running.compareAndSet(true, false)) {
            return
        }
        try {
            serverSocket?.close()
        } catch (ioe: IOException) {
            Log.d(TAG, "Backend server socket close: ${ioe.message}")
        }
        serverSocket = null
        boundPort = -1
    }

    private fun acceptLoop(socket: ServerSocket) {
        while (running.get() && !socket.isClosed) {
            val client =
                try {
                    socket.accept()
                } catch (ioe: IOException) {
                    if (running.get()) {
                        Log.w(TAG, "DemoBackendServer accept failed: ${ioe.message}")
                    }
                    break
                }
            workerExecutor.execute { handleClient(client) }
        }
    }

    private fun handleClient(client: Socket) {
        client.use { socket ->
            try {
                socket.soTimeout = SOCKET_TIMEOUT_MS
                val input = BufferedInputStream(socket.getInputStream())
                val requestLine = readLine(input) ?: return
                val parts = requestLine.split(' ')
                if (parts.size < 2) return

                val method = parts[0].uppercase(Locale.ROOT)
                val path = parts[1].substringBefore('?')
                val headers = readHeaders(input)
                val contentLength = headers["content-length"]?.toIntOrNull()?.coerceAtLeast(0) ?: 0
                if (contentLength > 0) {
                    skipExact(input, contentLength)
                }

                val reply = route(method, path, headers)
                writeHttpResponse(socket, reply)
            } catch (ioe: IOException) {
                Log.d(TAG, "DemoBackendServer client IO: ${ioe.message}")
            }
        }
    }

    private fun route(
        method: String,
        path: String,
        headers: Map<String, String>,
    ): DemoReply =
        when {
            method == "POST" && path == "/api/v1/login" ->
                DemoReply(
                    statusCode = 200,
                    reason = "OK",
                    body = """{"status":"authenticated","user":"dev@droidxray.io"}""".toByteArray(Charsets.UTF_8),
                )
            method == "GET" && path == "/api/v1/profile" -> handleProfile(headers)
            method == "POST" && path == "/api/v1/checkout" ->
                DemoReply(
                    statusCode = 500,
                    reason = "Internal Server Error",
                    body =
                        """{"code":"GATEWAY_TIMEOUT","message":"Upstream payment 500"}"""
                            .toByteArray(Charsets.UTF_8),
                )
            method == "GET" && path == "/api/v1/stress" ->
                DemoReply(statusCode = 200, reason = "OK", body = stressBlob)
            else ->
                DemoReply(
                    statusCode = 404,
                    reason = "Not Found",
                    body = """{"code":"NOT_FOUND","path":"$path"}""".toByteArray(Charsets.UTF_8),
                )
        }

    private fun handleProfile(headers: Map<String, String>): DemoReply {
        val refreshToken = headers["x-refresh-token"]?.trim().orEmpty()
        return if (refreshToken.isEmpty()) {
            DemoReply(
                statusCode = 401,
                reason = "Unauthorized",
                body =
                    """{"code":"TOKEN_EXPIRED","message":"refresh_token is empty in MMKV auth_store"}"""
                        .toByteArray(Charsets.UTF_8),
            )
        } else {
            DemoReply(
                statusCode = 200,
                reason = "OK",
                body =
                    """{"user":"dev@droidxray.io","tier":"PRO","tokenActive":true}"""
                        .toByteArray(Charsets.UTF_8),
            )
        }
    }

    private fun readHeaders(input: BufferedInputStream): Map<String, String> {
        val map = LinkedHashMap<String, String>()
        var line = readLine(input)
        while (!line.isNullOrEmpty()) {
            val colon = line.indexOf(':')
            if (colon > 0) {
                map[line.substring(0, colon).trim().lowercase(Locale.ROOT)] = line.substring(colon + 1).trim()
            }
            line = readLine(input)
        }
        return map
    }

    private fun readLine(input: BufferedInputStream): String? {
        val out = ByteArrayOutputStream(128)
        var sawByte = false
        while (true) {
            val ch = input.read()
            if (ch == -1) {
                return if (!sawByte) null else String(out.toByteArray(), Charsets.ISO_8859_1)
            }
            sawByte = true
            if (ch == '\n'.code) {
                val raw = out.toByteArray()
                val len = if (raw.isNotEmpty() && raw[raw.size - 1].toInt() == '\r'.code) raw.size - 1 else raw.size
                return String(raw, 0, len, Charsets.ISO_8859_1)
            }
            out.write(ch)
        }
    }

    private fun skipExact(
        input: BufferedInputStream,
        count: Int,
    ) {
        val buf = ByteArray(4096)
        var remaining = count
        while (remaining > 0) {
            val read = input.read(buf, 0, minOf(buf.size, remaining))
            if (read == -1) break
            remaining -= read
        }
    }

    private fun writeHttpResponse(
        socket: Socket,
        reply: DemoReply,
    ) {
        val head =
            "HTTP/1.1 ${reply.statusCode} ${reply.reason}\r\n" +
                "Content-Type: application/json; charset=utf-8\r\n" +
                "Content-Length: ${reply.body.size}\r\n" +
                "Connection: close\r\n\r\n"
        val output = socket.getOutputStream()
        output.write(head.toByteArray(Charsets.US_ASCII))
        output.write(reply.body)
        output.flush()
    }

    private fun buildStressPayload(): ByteArray {
        val padding = "x".repeat(STRESS_PAYLOAD_BYTES)
        return """{"ok":true,"sizeBytes":$STRESS_PAYLOAD_BYTES,"payload":"$padding"}""".toByteArray(Charsets.UTF_8)
    }

    private class DemoReply(
        val statusCode: Int,
        val reason: String,
        val body: ByteArray,
    )

    private companion object {
        const val TAG: String = "DemoBackendServer"
        const val BACKLOG: Int = 64
        const val WORKER_THREADS: Int = 16
        const val SOCKET_TIMEOUT_MS: Int = 10_000
        const val STRESS_PAYLOAD_BYTES: Int = 200 * 1024
    }
}
