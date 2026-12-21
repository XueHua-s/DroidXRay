package io.droidxray.internal.server

import io.droidxray.internal.console.ConsoleDbDownloadHandler
import io.droidxray.internal.console.ConsoleFilesHttpHandler
import io.droidxray.internal.console.ConsoleUiScreenshotHandler
import io.droidxray.internal.mcp.McpJsonRpcEngine
import io.droidxray.internal.mcp.McpOutputGuard
import io.droidxray.internal.mcp.McpSessionManager
import io.droidxray.internal.mcp.McpToolRegistry
import io.droidxray.internal.util.DroidXRayDispatchers
import io.droidxray.internal.util.SafeCatcher
import io.droidxray.internal.util.ServerDispatchers
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.SecureRandom
import java.util.concurrent.Future

/**
 * Lifecycle host for the embedded DroidXRay HTTP/1.1 + SSE + MCP Streamable HTTP micro-kernel.
 *
 * Thread-safe entrypoint invoked by `DroidXRayRuntimeEngine` for startup, reconfiguration,
 * foreground socket self-healing, and real-time console event broadcasting.
 */
internal class McpServerHost(
    private val dispatchers: ServerDispatchers = DroidXRayDispatchers.shared,
    private val remoteAddressResolver: (Socket) -> InetAddress = { it.inetAddress },
) {
    private val lifecycleLock = Any()

    @Volatile
    private var activeRuntime: ActiveServerRuntime? = null

    @Volatile
    private var activeConfig: McpServerConfig? = null

    @Volatile
    private var lastAssetSource: ConsoleAssetSource? = null

    @Volatile
    private var lastRegistry: McpToolRegistry? = null

    @Volatile
    private var lastConsoleHandlers: ConsoleHttpHandlers = ConsoleHttpHandlers()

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

    internal val activeSseConnectionCount: Int
        get() = activeRuntime?.sseHub?.activeConnectionCount() ?: 0

    internal fun isAlive(): Boolean {
        val socket = activeRuntime?.serverSocket ?: return false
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
        filesHandler: ConsoleFilesHttpHandler? = null,
        dbDownloadHandler: ConsoleDbDownloadHandler? = null,
        uiScreenshotHandler: ConsoleUiScreenshotHandler? = null,
    ): Int =
        synchronized(lifecycleLock) {
            if (isAlive()) {
                return actualBoundPort
            }
            startLocked(
                config = config,
                assetSource = assetSource,
                registry = registry,
                handlers = ConsoleHttpHandlers(filesHandler, dbDownloadHandler, uiScreenshotHandler),
            )
        }

    /**
     * Stops any active listener and rebinds with [config], [assetSource], [registry], and console
     * handlers (defaulting omitted arguments to the last started values for self-healing).
     */
    internal fun restart(
        config: McpServerConfig? = null,
        assetSource: ConsoleAssetSource? = null,
        registry: McpToolRegistry? = null,
        filesHandler: ConsoleFilesHttpHandler? = lastConsoleHandlers.files,
        dbDownloadHandler: ConsoleDbDownloadHandler? = lastConsoleHandlers.dbDownload,
        uiScreenshotHandler: ConsoleUiScreenshotHandler? = lastConsoleHandlers.uiScreenshot,
    ): Int =
        synchronized(lifecycleLock) {
            val preservedToken = authToken
            val resolvedConfig = config ?: activeConfig ?: McpServerConfig()
            val resolvedAssets = assetSource ?: lastAssetSource ?: ConsoleAssetSource.EMPTY
            val resolvedRegistry = registry ?: lastRegistry ?: McpToolRegistry()
            stopLocked()
            startLocked(
                config = resolvedConfig,
                assetSource = resolvedAssets,
                registry = resolvedRegistry,
                handlers = ConsoleHttpHandlers(filesHandler, dbDownloadHandler, uiScreenshotHandler),
                preservedToken = preservedToken,
            )
        }

    internal fun stop() {
        synchronized(lifecycleLock) {
            stopLocked()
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
        activeRuntime?.sseHub?.publishConsoleEvent(topic, payload)
    }

    private fun startLocked(
        config: McpServerConfig,
        assetSource: ConsoleAssetSource,
        registry: McpToolRegistry,
        handlers: ConsoleHttpHandlers,
        preservedToken: String? = null,
    ): Int {
        activeConfig = config
        lastAssetSource = assetSource
        lastRegistry = registry
        lastConsoleHandlers = handlers

        val bindAddress = InetAddress.getByName(if (config.allowLanAccess) BIND_ALL_INTERFACES else BIND_LOOPBACK)
        val socket = bindWithFallback(bindAddress, config.candidatePorts()) ?: return UNBOUND_PORT

        val resolvedToken =
            if (config.allowLanAccess) {
                config.lanAuthToken?.takeIf { it.isNotBlank() }
                    ?: preservedToken?.takeIf { it.isNotBlank() }
                    ?: generateRandomToken()
            } else {
                null
            }

        val sessionManager = McpSessionManager()
        val outputGuard = McpOutputGuard(config.maxMcpResponseBytes)
        val rpcEngine =
            McpJsonRpcEngine(
                registry = registry,
                sessionManager = sessionManager,
                outputGuard = outputGuard,
                serverName = config.serverName,
                serverVersion = config.serverVersion,
            )
        val sseHub =
            SseEventHub(
                writerExecutor = dispatchers.sseWriter,
                maxClients = config.maxSseClients,
                keepAliveIntervalMs = config.sseKeepAliveIntervalMs,
            )
        val router =
            HttpRequestRouter(
                config = config,
                assetSource = assetSource,
                sessionManager = sessionManager,
                rpcEngine = rpcEngine,
                sseHub = sseHub,
                consoleHandlers = handlers,
            )
        val registrySubscription = registry.addChangeListener { sseHub.broadcastToolsListChanged() }

        val runtime =
            ActiveServerRuntime(
                serverSocket = socket,
                config = config,
                authToken = resolvedToken,
                sessionManager = sessionManager,
                sseHub = sseHub,
                router = router,
                registrySubscription = registrySubscription,
            )

        // Publish boundPort and authToken BEFORE the volatile activeRuntime write so any caller
        // observing isAlive() == true (DroidXRay.isRunning) is guaranteed by JMM happens-before
        // to read the populated activePort and activeAuthToken rather than UNBOUND_PORT (-1).
        actualBoundPort = socket.localPort
        authToken = resolvedToken
        activeRuntime = runtime
        sseHub.startKeepAlive()

        runtime.acceptFuture =
            SafeCatcher.runIsolatedOrNull {
                dispatchers.acceptor.submit { acceptLoop(runtime) }
            }

        return actualBoundPort
    }

    private fun stopLocked() {
        val runtime = activeRuntime
        activeRuntime = null
        actualBoundPort = UNBOUND_PORT
        authToken = null
        runtime?.shutdown()
    }

    private fun acceptLoop(runtime: ActiveServerRuntime) {
        val serverSocket = runtime.serverSocket
        while (!runtime.stopped && !serverSocket.isClosed) {
            val client = SafeCatcher.runIsolatedOrNull { serverSocket.accept() } ?: continue
            val dispatched =
                SafeCatcher
                    .runIsolated {
                        dispatchers.io.execute { handleConnection(runtime, client) }
                        true
                    }.getOrDefault(false)
            if (!dispatched) {
                SafeCatcher.runIsolated { client.close() }
            }
        }
    }

    private fun handleConnection(
        runtime: ActiveServerRuntime,
        socket: Socket,
    ) {
        var handedOffToSse = false
        try {
            socket.soTimeout = runtime.config.socketTimeoutMs
            val input = BufferedInputStream(socket.getInputStream())
            val output = socket.getOutputStream()

            val headResult = SafeCatcher.runIsolated { HttpWireCodec.readRequestHead(input) }
            val head =
                headResult.getOrElse { err ->
                    writeProtocolError(output, err)
                    return
                } ?: return

            val security =
                SecurityGuard.evaluate(
                    request = head.headerRequest,
                    remoteAddress = remoteAddressResolver(socket),
                    allowLanAccess = runtime.config.allowLanAccess,
                    expectedBearerToken = runtime.authToken,
                )
            if (security is SecurityDecision.Reject) {
                SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, security.toHttpResponse()) }
                return
            }

            handedOffToSse = dispatchAuthorizedRequest(runtime, head, input, output, socket)
        } finally {
            if (!handedOffToSse) {
                // RFC 9112 §9.6: half-close output and drain already-arrived unread bytes before
                // close() so BSD/macOS TCP does not emit RST on early 401/403/413 rejections.
                SafeCatcher.runIsolated {
                    socket.shutdownOutput()
                    val raw = socket.getInputStream()
                    val available = raw.available().coerceAtMost(MAX_GRACEFUL_DRAIN_BYTES)
                    if (available > 0) {
                        raw.skip(available.toLong())
                    }
                }
                SafeCatcher.runIsolated { socket.close() }
            }
        }
    }

    private fun dispatchAuthorizedRequest(
        runtime: ActiveServerRuntime,
        head: HttpRequestHead,
        input: BufferedInputStream,
        output: OutputStream,
        socket: Socket,
    ): Boolean {
        // Bypass in-memory body buffering for sandbox uploads so 32 MB payloads stream straight
        // from socket to disk in 16 KB chunks instead of allocating on the Android heap.
        if (head.headerRequest.path == HttpRequestRouter.PATH_API_FILES_UPLOAD) {
            runtime.router.routeStreamingUpload(head, input, output)
            return false
        }
        val bodyResult = SafeCatcher.runIsolated { HttpWireCodec.readRequestBody(head, input, output) }
        val request =
            bodyResult.getOrElse { err ->
                writeProtocolError(output, err)
                return false
            }
        return runtime.router.route(request, socket, output)
    }

    private fun writeProtocolError(
        output: OutputStream,
        err: Throwable,
    ) {
        val response =
            if (err is HttpProtocolException) {
                HttpResponse.textError(err.statusCode, err.reasonPhrase, err.message ?: err.reasonPhrase)
            } else {
                HttpResponse.textError(400, "Bad Request", "Malformed HTTP request")
            }
        SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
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

    private class ActiveServerRuntime(
        val serverSocket: ServerSocket,
        val config: McpServerConfig,
        val authToken: String?,
        val sessionManager: McpSessionManager,
        val sseHub: SseEventHub,
        val router: HttpRequestRouter,
        private val registrySubscription: AutoCloseable,
    ) {
        @Volatile
        var stopped: Boolean = false

        @Volatile
        var acceptFuture: Future<*>? = null

        fun shutdown() {
            stopped = true
            SafeCatcher.runIsolated { registrySubscription.close() }
            SafeCatcher.runIsolated { serverSocket.close() }
            acceptFuture?.cancel(true)
            sseHub.closeAll()
            sessionManager.clear()
        }
    }

    internal companion object {
        const val UNBOUND_PORT: Int = -1
        const val BIND_LOOPBACK: String = "127.0.0.1"
        const val BIND_ALL_INTERFACES: String = "0.0.0.0"

        private const val ACCEPT_BACKLOG: Int = 32
        private const val LAN_TOKEN_BYTES: Int = 16
        private const val MAX_GRACEFUL_DRAIN_BYTES: Int = 65_536
        private val HEX_CHARS: CharArray = "0123456789abcdef".toCharArray()
        private val secureRandom = SecureRandom()
    }
}
