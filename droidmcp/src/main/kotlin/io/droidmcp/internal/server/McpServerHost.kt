package io.droidmcp.internal.server

import io.droidmcp.internal.mcp.McpToolRegistry
import io.droidmcp.internal.util.DroidMcpDispatchers
import io.droidmcp.internal.util.SafeCatcher
import io.droidmcp.internal.util.ServerDispatchers
import org.json.JSONObject
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.security.SecureRandom

/**
 * Lifecycle host for the embedded DroidMCP HTTP/1.1 + SSE + MCP Streamable HTTP micro-kernel.
 *
 * Thread-safe entrypoint invoked by `DroidMcpRuntime` for startup, reconfiguration, foreground
 * socket self-healing, and real-time console event broadcasting.
 */
internal class McpServerHost(
    private val dispatchers: ServerDispatchers = DroidMcpDispatchers.shared,
) {
    private val lifecycleLock = Any()

    @Volatile
    private var serverSocket: ServerSocket? = null

    @Volatile
    private var activeConfig: McpServerConfig? = null

    @Volatile
    private var lastAssetSource: ConsoleAssetSource? = null

    @Volatile
    private var lastRegistry: McpToolRegistry? = null

    @Volatile
    private var authToken: String? = null

    @Volatile
    private var actualBoundPort: Int = UNBOUND_PORT

    internal val boundPort: Int
        get() = actualBoundPort

    internal val boundHost: String
        get() = if (activeConfig?.allowLanAccess == true) BIND_ALL_INTERFACES else BIND_LOOPBACK

    internal val activeAuthToken: String?
        get() = authToken

    internal val currentConfig: McpServerConfig?
        get() = activeConfig

    internal val fallbackOccurred: Boolean
        get() {
            val config = activeConfig ?: return false
            val port = actualBoundPort
            return port != UNBOUND_PORT && config.port != 0 && port != config.port
        }

    internal fun isAlive(): Boolean {
        val socket = serverSocket ?: return false
        return !socket.isClosed && socket.isBound
    }

    /**
     * Binds and starts the server if not already alive. Idempotent when already running; use
     * [restart] to apply changed configuration or recover from a closed socket.
     *
     * @return Actual bound port on success, or [UNBOUND_PORT] (`-1`) if every candidate port failed.
     */
    internal fun start(
        config: McpServerConfig,
        assetSource: ConsoleAssetSource,
        registry: McpToolRegistry,
    ): Int =
        synchronized(lifecycleLock) {
            if (isAlive()) {
                return actualBoundPort
            }
            startLocked(config, assetSource, registry)
        }

    /**
     * Stops any active listener and rebinds with [config], [assetSource], and [registry]
     * (defaulting omitted arguments to the last started values for foreground self-healing).
     */
    internal fun restart(
        config: McpServerConfig? = null,
        assetSource: ConsoleAssetSource? = null,
        registry: McpToolRegistry? = null,
    ): Int =
        synchronized(lifecycleLock) {
            val resolvedConfig = config ?: activeConfig ?: McpServerConfig()
            val resolvedAssets = assetSource ?: lastAssetSource ?: ConsoleAssetSource.EMPTY
            val resolvedRegistry = registry ?: lastRegistry ?: McpToolRegistry()
            stopLocked(clearLastReferences = false)
            startLocked(resolvedConfig, resolvedAssets, resolvedRegistry)
        }

    internal fun stop() {
        synchronized(lifecycleLock) {
            stopLocked(clearLastReferences = false)
            dispatchers.shutdownIfIsolated()
        }
    }

    /**
     * Publishes a throttled real-time event (`network_recorded`, `log_error`, `mock_matched`) to
     * connected Web Console SSE subscribers on `GET /api/v1/events`.
     */
    internal fun publishConsoleEvent(
        topic: String,
        payload: JSONObject,
    ) {
        // Wired to SseEventHub in Phase B.
        if (topic.isBlank() || payload.length() < 0) {
            return
        }
    }

    private fun startLocked(
        config: McpServerConfig,
        assetSource: ConsoleAssetSource,
        registry: McpToolRegistry,
    ): Int {
        activeConfig = config
        lastAssetSource = assetSource
        lastRegistry = registry

        val bindAddress = InetAddress.getByName(if (config.allowLanAccess) BIND_ALL_INTERFACES else BIND_LOOPBACK)
        val socket = bindWithFallback(bindAddress, config.candidatePorts()) ?: return UNBOUND_PORT

        serverSocket = socket
        actualBoundPort = socket.localPort
        authToken =
            if (config.allowLanAccess) {
                config.lanAuthToken?.takeIf { it.isNotBlank() } ?: generateRandomToken()
            } else {
                null
            }
        return actualBoundPort
    }

    private fun stopLocked(clearLastReferences: Boolean) {
        val socket = serverSocket
        serverSocket = null
        actualBoundPort = UNBOUND_PORT
        authToken = null
        if (socket != null) {
            SafeCatcher.runIsolated { socket.close() }
        }
        if (clearLastReferences) {
            activeConfig = null
            lastAssetSource = null
            lastRegistry = null
        }
    }

    private fun bindWithFallback(
        bindAddress: InetAddress,
        candidatePorts: List<Int>,
    ): ServerSocket? {
        for (candidatePort in candidatePorts) {
            val socket = ServerSocket()
            val bindResult =
                SafeCatcher.runIsolated {
                    socket.reuseAddress = true
                    socket.bind(InetSocketAddress(bindAddress, candidatePort), ACCEPT_BACKLOG)
                    socket
                }
            val bound = bindResult.getOrNull()
            if (bound != null) {
                return bound
            }
            SafeCatcher.runIsolated { socket.close() }
        }
        return null
    }

    private fun generateRandomToken(): String {
        val bytes = ByteArray(LAN_TOKEN_BYTES)
        secureRandom.nextBytes(bytes)
        val builder = StringBuilder(bytes.size * 2)
        for (byte in bytes) {
            val unsigned = byte.toInt() and 0xFF
            builder.append(HEX_CHARS[unsigned ushr 4])
            builder.append(HEX_CHARS[unsigned and 0x0F])
        }
        return builder.toString()
    }

    internal companion object {
        const val UNBOUND_PORT: Int = -1
        const val BIND_LOOPBACK: String = "127.0.0.1"
        const val BIND_ALL_INTERFACES: String = "0.0.0.0"
        private const val ACCEPT_BACKLOG: Int = 32
        private const val LAN_TOKEN_BYTES: Int = 16
        private val HEX_CHARS: CharArray = "0123456789abcdef".toCharArray()
        private val secureRandom = SecureRandom()
    }
}
