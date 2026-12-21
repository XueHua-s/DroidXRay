package io.droidxray.internal.server

import io.droidxray.internal.mcp.McpOutputGuard
import io.droidxray.internal.mcp.McpSessionManager
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolRegistry
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.DroidXRayDispatchers
import io.droidxray.internal.util.JsonHelpers
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.BufferedReader
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStreamReader
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.Locale
import java.util.zip.GZIPOutputStream

class McpServerHostIntegrationTest {
    @Test
    fun `G-MCP-01 initialize issues Mcp-Session-Id, notification returns 202, and tools list exposes 14 tools`() {
        val registry = McpToolRegistry()
        for (index in 1..14) {
            registry.registerBuiltIn(
                McpTool(
                    name = "builtin_tool_$index",
                    description = "Built-in tool $index",
                    inputSchema = McpTool.emptyObjectSchema(),
                    annotations = McpToolAnnotations.READ_ONLY,
                    handler = { McpToolResult.success(JsonHelpers.obj { put("index", index) }) },
                ),
            )
        }

        val host = McpServerHost(dispatchers = DroidXRayDispatchers.createIsolated("gmcp01"))
        try {
            val port = host.start(McpServerConfig(port = 0), ConsoleAssetSource.EMPTY, registry)
            assertTrue(port > 0)
            assertTrue(host.isAlive())

            // 1. initialize -> 200 OK + Mcp-Session-Id + tool capabilities
            val initPayload =
                """{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26"}}"""
            val initResp =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/mcp",
                    body = initPayload,
                )
            assertEquals(200, initResp.statusCode)
            val sessionId = initResp.headers["mcp-session-id"]
            assertNotNull("Expected Mcp-Session-Id header", sessionId)
            val initBody = JSONObject(initResp.body)
            assertEquals("2025-03-26", initBody.getJSONObject("result").getString("protocolVersion"))
            assertTrue(
                initBody
                    .getJSONObject("result")
                    .getJSONObject("capabilities")
                    .getJSONObject("tools")
                    .getBoolean("listChanged"),
            )

            // 2. notifications/initialized (no id) -> strictly 202 Accepted with empty body
            val notifResp =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/mcp",
                    headers = mapOf(McpSessionManager.HEADER_SESSION_ID to sessionId!!),
                    body = """{"jsonrpc":"2.0","method":"notifications/initialized"}""",
                )
            assertEquals(202, notifResp.statusCode)
            assertEquals("", notifResp.body)

            // 3. tools/list returns all 14 tools
            val listResp =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/mcp",
                    headers = mapOf(McpSessionManager.HEADER_SESSION_ID to sessionId),
                    body = """{"jsonrpc":"2.0","id":2,"method":"tools/list"}""",
                )
            assertEquals(200, listResp.statusCode)
            val tools = JSONObject(listResp.body).getJSONObject("result").getJSONArray("tools")
            assertEquals(14, tools.length())

            // 4. DELETE /mcp tears down session with 204 No Content
            val deleteResp =
                sendRawHttp(
                    port = port,
                    method = "DELETE",
                    path = "/mcp",
                    headers = mapOf(McpSessionManager.HEADER_SESSION_ID to sessionId),
                )
            assertEquals(204, deleteResp.statusCode)
        } finally {
            host.stop()
        }
    }

    @Test
    fun `G-SEC-02 real socket rejects evil Origin and DNS rebinding Host with 403`() {
        val host = McpServerHost(dispatchers = DroidXRayDispatchers.createIsolated("gsec02"))
        try {
            val port = host.start(McpServerConfig(port = 0), ConsoleAssetSource.EMPTY, McpToolRegistry())
            val evilOriginResp =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/mcp",
                    headers = mapOf("Origin" to "https://evil.example.com"),
                    body = """{"jsonrpc":"2.0","id":1,"method":"ping"}""",
                )
            assertEquals(403, evilOriginResp.statusCode)

            val evilHostResp =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/mcp",
                    hostHeader = "evil.rebind.network:$port",
                    body = """{"jsonrpc":"2.0","id":1,"method":"ping"}""",
                )
            assertEquals(403, evilHostResp.statusCode)

            // Expect: 100-continue on an unauthorized request must return 403 directly without 100 Continue.
            Socket("127.0.0.1", port).use { socket ->
                socket.soTimeout = 3_000
                val rawReq =
                    "POST /mcp HTTP/1.1\r\n" +
                        "Host: evil.rebind.network:$port\r\n" +
                        "Expect: 100-continue\r\n" +
                        "Content-Length: 1024\r\n\r\n"
                socket.getOutputStream().write(rawReq.toByteArray(Charsets.US_ASCII))
                socket.getOutputStream().flush()
                val firstLine = BufferedReader(InputStreamReader(socket.getInputStream(), Charsets.UTF_8)).readLine()
                assertNotNull(firstLine)
                assertTrue("Expected 403 without 100 Continue, got '$firstLine'", firstLine.startsWith("HTTP/1.1 403"))
            }
        } finally {
            host.stop()
        }
    }

    @Test
    fun `G-SEC-03 real socket enforces LAN Bearer token on non-loopback api rpc with 401`() {
        val simulatedLanPeer = InetAddress.getByName("192.168.1.50")
        val host =
            McpServerHost(
                dispatchers = DroidXRayDispatchers.createIsolated("gsec03"),
                remoteAddressResolver = { simulatedLanPeer },
            )
        val registry = McpToolRegistry()
        registry.registerBuiltIn(
            McpTool(
                name = "app_get_overview",
                description = "Overview",
                inputSchema = McpTool.emptyObjectSchema(),
                handler = { McpToolResult.success(JsonHelpers.obj { put("ok", true) }) },
            ),
        )
        val gzippedHtml = gzip("<html><body>DroidXRay LAN Shell</body></html>".toByteArray(Charsets.UTF_8))
        val assets =
            ConsoleAssetSource { path ->
                if (path == ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH) ByteArrayInputStream(gzippedHtml) else null
            }

        try {
            val token = "lan-secret-token"
            val port =
                host.start(
                    McpServerConfig(port = 0, allowLanAccess = true, lanAuthToken = token),
                    assets,
                    registry,
                )
            assertEquals(token, host.activeAuthToken)
            assertEquals(McpServerHost.BIND_ALL_INTERFACES, host.boundHost)

            val missingToken =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/api/v1/rpc",
                    hostHeader = "192.168.1.10:$port",
                    body = """{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"app_get_overview"}}""",
                )
            assertEquals(401, missingToken.statusCode)

            val wrongToken =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/api/v1/rpc",
                    hostHeader = "192.168.1.10:$port",
                    headers = mapOf("Authorization" to "Bearer wrong-token"),
                    body = """{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"app_get_overview"}}""",
                )
            assertEquals(401, wrongToken.statusCode)

            val validToken =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/api/v1/rpc",
                    hostHeader = "192.168.1.10:$port",
                    headers = mapOf("Authorization" to "Bearer $token"),
                    body = """{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"app_get_overview"}}""",
                )
            assertEquals(200, validToken.statusCode)

            // Static Web Console shell remains reachable on GET / so LAN browser can prompt for token.
            val shellResp =
                sendRawHttp(
                    port = port,
                    method = "GET",
                    path = "/",
                    hostHeader = "192.168.1.10:$port",
                    headers = mapOf("Accept-Encoding" to "identity"),
                )
            assertEquals(200, shellResp.statusCode)
            assertTrue(shellResp.body.contains("DroidXRay LAN Shell"))
        } finally {
            host.stop()
        }
    }

    @Test
    fun `falls back to next free port when primary port is occupied and supports restart`() {
        // Default config candidate range covers 18080..18099 (20 ports).
        val defaultPorts = McpServerConfig().candidatePorts()
        assertEquals(20, defaultPorts.size)
        assertEquals(18080, defaultPorts.first())
        assertEquals(18099, defaultPorts.last())

        val occupied = ServerSocket()
        occupied.reuseAddress = true
        occupied.bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0))
        val busyPort = occupied.localPort

        val host = McpServerHost(dispatchers = DroidXRayDispatchers.createIsolated("fallback"))
        try {
            val bound =
                host.start(
                    McpServerConfig(port = busyPort, portFallbackRange = 20),
                    ConsoleAssetSource.EMPTY,
                    McpToolRegistry(),
                )
            assertTrue("Expected fallback port > $busyPort, got $bound", bound in (busyPort + 1)..(busyPort + 19))
            assertTrue(host.fallbackOccurred)
            assertEquals(bound, host.boundPort)

            val pingResp =
                sendRawHttp(
                    port = bound,
                    method = "POST",
                    path = "/mcp",
                    body = """{"jsonrpc":"2.0","id":1,"method":"ping"}""",
                )
            assertEquals(200, pingResp.statusCode)

            // Restart rebinds cleanly without losing registry or config.
            val restartedPort = host.restart()
            assertTrue(restartedPort in (busyPort + 1)..(busyPort + 19))
            assertTrue(host.isAlive())
        } finally {
            host.stop()
            occupied.close()
        }
        assertFalse(host.isAlive())
        assertEquals(McpServerHost.UNBOUND_PORT, host.boundPort)
    }

    @Test
    fun `SSE enforces max 4 connections, sends ping keepalives, and broadcasts list_changed and console events`() {
        val registry = McpToolRegistry()
        val host = McpServerHost(dispatchers = DroidXRayDispatchers.createIsolated("sse"))
        val openSockets = ArrayList<Socket>()

        try {
            val port =
                host.start(
                    McpServerConfig(
                        port = 0,
                        maxSseClients = 4,
                        sseKeepAliveIntervalMs = 60L,
                    ),
                    ConsoleAssetSource.EMPTY,
                    registry,
                )

            // Open 4 SSE clients: 1 on /mcp, 3 on /api/v1/events
            val mcpConn = openSseConnection(port, "/mcp")
            openSockets.add(mcpConn.socket)
            val consoleConns =
                (1..3).map {
                    openSseConnection(port, "/api/v1/events").also { openSockets.add(it.socket) }
                }

            waitUntil(timeoutMs = 2_000L) { host.activeSseConnectionCount == 4 }
            assertEquals(4, host.activeSseConnectionCount)

            // Verify regular RPC stays responsive while all 4 SSE streams are open (RPC pool not blocked).
            val rpcResp =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/api/v1/rpc",
                    body = """{"jsonrpc":"2.0","id":99,"method":"ping"}""",
                )
            assertEquals(200, rpcResp.statusCode)

            // Verify : ping keepalive arrives on an SSE connection.
            val pingLine = readLineMatching(consoleConns.first().reader) { it == ": ping" }
            assertEquals(": ping", pingLine)

            // Verify registry change broadcasts notifications/tools/list_changed to /mcp SSE subscriber.
            registry.registerCustom(
                McpTool(
                    name = "dynamic_custom_tool",
                    description = "Added at runtime",
                    inputSchema = McpTool.emptyObjectSchema(),
                    handler = { McpToolResult.success("ok") },
                ),
            )
            val listChangedData = readLineMatching(mcpConn.reader) { it.startsWith("data: ") }
            assertTrue(listChangedData.contains("notifications/tools/list_changed"))

            // Verify publishConsoleEvent delivers event frame to /api/v1/events subscriber.
            host.publishConsoleEvent("log_error", JsonHelpers.obj { put("tag", "Auth") })
            val consoleEventData = readLineMatching(consoleConns.first().reader) { it.startsWith("data: ") }
            assertTrue(consoleEventData.contains("\"tag\":\"Auth\""))

            // Opening a 5th SSE connection evicts the oldest (mcpConn), keeping count capped at 4.
            mcpConn.socket.soTimeout = 500
            val fifthConn = openSseConnection(port, "/api/v1/events")
            openSockets.add(fifthConn.socket)
            waitUntil(timeoutMs = 2_000L) {
                host.activeSseConnectionCount == 4 && isClosedByPeer(mcpConn.reader)
            }
            assertEquals(4, host.activeSseConnectionCount)
        } finally {
            for (socket in openSockets) {
                runCatching { socket.close() }
            }
            host.stop()
        }
    }

    @Test
    fun `tools call through HTTP enforces 32 KB output truncation guard`() {
        val registry = McpToolRegistry()
        registry.registerBuiltIn(
            McpTool(
                name = "large_payload_tool",
                description = "Emits oversized UTF-8 payload",
                inputSchema = McpTool.emptyObjectSchema(),
                handler = { McpToolResult.success("中".repeat(20_000)) },
            ),
        )
        val host = McpServerHost(dispatchers = DroidXRayDispatchers.createIsolated("trunc"))
        try {
            val port = host.start(McpServerConfig(port = 0), ConsoleAssetSource.EMPTY, registry)
            val resp =
                sendRawHttp(
                    port = port,
                    method = "POST",
                    path = "/mcp",
                    body = """{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"large_payload_tool"}}""",
                )
            assertEquals(200, resp.statusCode)
            val toolText =
                JSONObject(resp.body)
                    .getJSONObject("result")
                    .getJSONArray("content")
                    .getJSONObject(0)
                    .getString("text")
            assertTrue(toolText.toByteArray(Charsets.UTF_8).size <= McpOutputGuard.DEFAULT_MAX_BYTES)
            assertTrue(JSONObject(toolText).getBoolean("truncated"))
        } finally {
            host.stop()
        }
    }

    @Test
    fun `GET root serves raw gzip or gunzipped HTML and LAN restart preserves auto-generated token`() {
        val html = "<!doctype html><html><body>DroidXRay Live Console</body></html>"
        val gzipBytes = gzip(html.toByteArray(Charsets.UTF_8))
        val assets =
            ConsoleAssetSource { path ->
                if (path == ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH) ByteArrayInputStream(gzipBytes) else null
            }

        val host = McpServerHost(dispatchers = DroidXRayDispatchers.createIsolated("console-lan"))
        try {
            val port = host.start(McpServerConfig(port = 0, allowLanAccess = true), assets, McpToolRegistry())
            val firstToken = host.activeAuthToken
            assertNotNull(firstToken)
            assertEquals(32, firstToken!!.length)

            val gzResp =
                sendRawHttp(
                    port = port,
                    method = "GET",
                    path = "/",
                    headers = mapOf("Accept-Encoding" to "gzip"),
                )
            assertEquals(200, gzResp.statusCode)
            assertEquals("gzip", gzResp.headers["content-encoding"])

            val plainResp =
                sendRawHttp(
                    port = port,
                    method = "GET",
                    path = "/",
                    headers = mapOf("Accept-Encoding" to "identity"),
                )
            assertEquals(200, plainResp.statusCode)
            assertEquals(html, plainResp.body)

            // Self-heal restart preserves the generated LAN token so paired clients stay connected.
            val restartedPort = host.restart()
            assertTrue(restartedPort > 0)
            assertEquals(firstToken, host.activeAuthToken)
        } finally {
            host.stop()
        }
    }

    private data class RawHttpReply(
        val statusCode: Int,
        val headers: Map<String, String>,
        val body: String,
    )

    private data class SseClientConnection(
        val socket: Socket,
        val reader: BufferedReader,
    )

    private fun sendRawHttp(
        port: Int,
        method: String,
        path: String,
        hostHeader: String = "127.0.0.1:$port",
        headers: Map<String, String> = emptyMap(),
        body: String = "",
    ): RawHttpReply {
        val bodyBytes = body.toByteArray(Charsets.UTF_8)
        Socket("127.0.0.1", port).use { socket ->
            socket.soTimeout = 5_000
            val out = socket.getOutputStream()
            val req =
                buildString {
                    append("$method $path HTTP/1.1\r\n")
                    append("Host: $hostHeader\r\n")
                    append("Connection: close\r\n")
                    for ((k, v) in headers) {
                        append("$k: $v\r\n")
                    }
                    if (bodyBytes.isNotEmpty()) {
                        append("Content-Type: application/json\r\n")
                        append("Content-Length: ${bodyBytes.size}\r\n")
                    }
                    append("\r\n")
                }
            val headerBytes = req.toByteArray(Charsets.US_ASCII)
            val fullPayload = ByteArray(headerBytes.size + bodyBytes.size)
            System.arraycopy(headerBytes, 0, fullPayload, 0, headerBytes.size)
            System.arraycopy(bodyBytes, 0, fullPayload, headerBytes.size, bodyBytes.size)
            out.write(fullPayload)
            out.flush()

            val reader = BufferedReader(InputStreamReader(socket.getInputStream(), Charsets.UTF_8))
            val statusLine = reader.readLine() ?: error("Empty HTTP response")
            val statusCode = statusLine.split(' ')[1].toInt()
            val respHeaders = LinkedHashMap<String, String>()
            var line = reader.readLine()
            while (!line.isNullOrEmpty()) {
                val colon = line.indexOf(':')
                if (colon > 0) {
                    respHeaders[line.substring(0, colon).trim().lowercase(Locale.ROOT)] =
                        line.substring(colon + 1).trim()
                }
                line = reader.readLine()
            }
            val respBody = reader.readText()
            return RawHttpReply(statusCode, respHeaders, respBody)
        }
    }

    private fun openSseConnection(
        port: Int,
        path: String,
    ): SseClientConnection {
        val socket = Socket("127.0.0.1", port)
        socket.soTimeout = 3_000
        val out = socket.getOutputStream()
        val req =
            "GET $path HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Accept: text/event-stream\r\n" +
                "\r\n"
        out.write(req.toByteArray(Charsets.US_ASCII))
        out.flush()

        val reader = BufferedReader(InputStreamReader(socket.getInputStream(), Charsets.UTF_8))
        val statusLine = reader.readLine() ?: error("SSE closed before status line")
        assertTrue("Expected 200 OK for SSE, got $statusLine", statusLine.contains("200"))
        while (true) {
            val headerLine = reader.readLine() ?: error("SSE closed before headers ended")
            if (headerLine.isEmpty()) break
        }
        return SseClientConnection(socket, reader)
    }

    private fun readLineMatching(
        reader: BufferedReader,
        predicate: (String) -> Boolean,
    ): String {
        val deadline = System.currentTimeMillis() + 3_000L
        while (System.currentTimeMillis() < deadline) {
            val line = reader.readLine() ?: error("SSE stream closed before matching line arrived")
            if (predicate(line)) {
                return line
            }
        }
        error("Timed out waiting for matching SSE line")
    }

    private fun isClosedByPeer(reader: BufferedReader): Boolean =
        runCatching {
            while (true) {
                val line = reader.readLine() ?: return@runCatching true
                if (line.isNotEmpty() && line.startsWith("data:")) {
                    return@runCatching false
                }
            }
            false
        }.getOrDefault(true)

    private fun waitUntil(
        timeoutMs: Long,
        condition: () -> Boolean,
    ) {
        val deadline = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < deadline) {
            if (condition()) {
                return
            }
            Thread.sleep(20L)
        }
    }

    private fun gzip(raw: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        GZIPOutputStream(out).use { it.write(raw) }
        return out.toByteArray()
    }
}
