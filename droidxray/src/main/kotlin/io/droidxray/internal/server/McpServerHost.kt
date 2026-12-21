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
 * Thread-safe entrypoint invoked by `DroidXRayRuntime` for startup, reconfiguration, foreground
 * socket self-healing, and real-time console event broadcasting.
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
    private var lastFilesHandler: ConsoleFilesHttpHandler? = null

    @Volatile
    private var lastDbDownloadHandler: ConsoleDbDownloadHandler? = null

    @Volatile
    private var lastUiScreenshotHandler: ConsoleUiScreenshotHandler? = null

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
            startLocked(config, assetSource, registry, filesHandler, dbDownloadHandler, uiScreenshotHandler)
        }

    /**
     * Stops any active listener and rebinds with [config], [assetSource], [registry],
     * [filesHandler], [dbDownloadHandler], and [uiScreenshotHandler] (defaulting omitted arguments
     * to the last started values for self-healing).
     */
    internal fun restart(
        config: McpServerConfig? = null,
        assetSource: ConsoleAssetSource? = null,
        registry: McpToolRegistry? = null,
        filesHandler: ConsoleFilesHttpHandler? = lastFilesHandler,
        dbDownloadHandler: ConsoleDbDownloadHandler? = lastDbDownloadHandler,
        uiScreenshotHandler: ConsoleUiScreenshotHandler? = lastUiScreenshotHandler,
    ): Int =
        synchronized(lifecycleLock) {
            val preservedToken = authToken
            val resolvedConfig = config ?: activeConfig ?: McpServerConfig()
            val resolvedAssets = assetSource ?: lastAssetSource ?: ConsoleAssetSource.EMPTY
            val resolvedRegistry = registry ?: lastRegistry ?: McpToolRegistry()
            stopLocked(clearLastReferences = false)
            startLocked(
                config = resolvedConfig,
                assetSource = resolvedAssets,
                registry = resolvedRegistry,
                filesHandler = filesHandler,
                dbDownloadHandler = dbDownloadHandler,
                uiScreenshotHandler = uiScreenshotHandler,
                preservedToken = preservedToken,
            )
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
        activeRuntime?.sseHub?.publishConsoleEvent(topic, payload)
    }

    private fun startLocked(
        config: McpServerConfig,
        assetSource: ConsoleAssetSource,
        registry: McpToolRegistry,
        filesHandler: ConsoleFilesHttpHandler?,
        dbDownloadHandler: ConsoleDbDownloadHandler? = null,
        uiScreenshotHandler: ConsoleUiScreenshotHandler? = null,
        preservedToken: String? = null,
    ): Int {
        activeConfig = config
        lastAssetSource = assetSource
        lastRegistry = registry
        lastFilesHandler = filesHandler
        lastDbDownloadHandler = dbDownloadHandler
        lastUiScreenshotHandler = uiScreenshotHandler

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
                filesHandler = filesHandler,
                dbDownloadHandler = dbDownloadHandler,
                uiScreenshotHandler = uiScreenshotHandler,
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
                filesHandler = filesHandler,
                registrySubscription = registrySubscription,
            )

        activeRuntime = runtime
        actualBoundPort = socket.localPort
        authToken = resolvedToken
        sseHub.startKeepAlive()

        runtime.acceptFuture =
            SafeCatcher.runIsolatedOrNull {
                dispatchers.acceptor.submit { acceptLoop(runtime) }
            }

        return actualBoundPort
    }

    private fun stopLocked(clearLastReferences: Boolean) {
        val runtime = activeRuntime
        activeRuntime = null
        actualBoundPort = UNBOUND_PORT
        authToken = null
        runtime?.shutdown()
        if (clearLastReferences) {
            activeConfig = null
            lastAssetSource = null
            lastRegistry = null
            lastFilesHandler = null
            lastDbDownloadHandler = null
            lastUiScreenshotHandler = null
        }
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
        if (head.headerRequest.path == HttpRequestRouter.PATH_API_FILES_UPLOAD) {
            handleStreamingFileUpload(runtime, head, input, output)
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

    private fun handleStreamingFileUpload(
        runtime: ActiveServerRuntime,
        head: HttpRequestHead,
        input: BufferedInputStream,
        output: OutputStream,
    ) {
        val headerRequest = head.headerRequest
        if (headerRequest.method != HttpRequestRouter.METHOD_POST) {
            val response =
                HttpResponse.textError(
                    statusCode = 405,
                    reasonPhrase = "Method Not Allowed",
                    message = "Allowed methods: POST",
                    extraHeaders = mapOf("Allow" to HttpRequestRouter.METHOD_POST),
                )
            SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
            return
        }
        val handler = runtime.filesHandler
        if (handler == null) {
            val response =
                HttpResponse.textError(503, "Service Unavailable", "Sandbox file upload is not configured")
            SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
            return
        }
        val expect100Continue =
            headerRequest.header("expect")?.equals("100-continue", ignoreCase = true) == true
        handler.streamUpload(
            queryParams = headerRequest.queryParams,
            contentLength = head.contentLength.toLong(),
            isChunked = head.isChunked,
            rawBodyStream = input,
            rawOutput = output,
            expect100Continue = expect100Continue,
        )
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
        val filesHandler: ConsoleFilesHttpHandler?,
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
        private val HEX_CHARS: CharArray = "0123456789abcdef".toCharArray()
        private val secureRandom = SecureRandom()
    }
}
