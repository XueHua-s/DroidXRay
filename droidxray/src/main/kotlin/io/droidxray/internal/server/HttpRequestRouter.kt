package io.droidxray.internal.server

import io.droidxray.internal.console.ConsoleDbDownloadHandler
import io.droidxray.internal.console.ConsoleFilesHttpHandler
import io.droidxray.internal.console.ConsoleStaticHandler
import io.droidxray.internal.console.ConsoleUiScreenshotHandler
import io.droidxray.internal.mcp.JsonRpcDispatchOutcome
import io.droidxray.internal.mcp.McpJsonRpcEngine
import io.droidxray.internal.mcp.McpSessionManager
import io.droidxray.internal.util.SafeCatcher
import java.io.BufferedInputStream
import java.io.OutputStream
import java.net.Socket

/**
 * Optional Web Console binary/media HTTP handlers mounted alongside the core MCP & RPC endpoints.
 */
internal class ConsoleHttpHandlers(
    val files: ConsoleFilesHttpHandler? = null,
    val dbDownload: ConsoleDbDownloadHandler? = null,
    val uiScreenshot: ConsoleUiScreenshotHandler? = null,
)

/**
 * HTTP endpoint router for DroidXRay's single-port server (docs/06 §1.1):
 * - `POST /mcp`, `GET /mcp`, `DELETE /mcp` (MCP Streamable HTTP)
 * - `GET /` (embedded single-file Web Console gzip/gunzip)
 * - `POST /api/v1/rpc` (Web Console JSON-RPC endpoint)
 * - `GET /api/v1/events` (Web Console real-time SSE stream)
 * - `GET /api/v1/files/download` (streaming binary download)
 * - `POST /api/v1/files/upload` (streaming binary upload handled before body buffering)
 */
internal class HttpRequestRouter(
    private val config: McpServerConfig,
    private val assetSource: ConsoleAssetSource,
    private val sessionManager: McpSessionManager,
    private val rpcEngine: McpJsonRpcEngine,
    private val sseHub: SseEventHub,
    private val consoleHandlers: ConsoleHttpHandlers = ConsoleHttpHandlers(),
) {
    /**
     * Handles `POST /api/v1/files/upload` directly from the parsed [HttpRequestHead] BEFORE body
     * buffering so up to 32 MB uploads stream directly from the socket to disk in 16 KB chunks.
     */
    internal fun routeStreamingUpload(
        head: HttpRequestHead,
        input: BufferedInputStream,
        output: OutputStream,
    ) {
        val headerRequest = head.headerRequest
        if (headerRequest.method != METHOD_POST) {
            SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, methodNotAllowed(METHOD_POST)) }
            return
        }
        val handler = consoleHandlers.files
        if (handler == null) {
            val unavailable =
                HttpResponse.textError(503, "Service Unavailable", "Sandbox file upload is not configured")
            SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, unavailable) }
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

    /**
     * Dispatches [request] and writes the HTTP response to [output].
     *
     * @return `true` if [socket] was handed off to [SseEventHub] and must remain open;
     *         `false` if the caller should close [socket].
     */
    internal fun route(
        request: HttpRequest,
        socket: Socket,
        output: OutputStream,
    ): Boolean =
        when (request.path) {
            PATH_MCP -> handleMcpRoute(request, socket, output)
            PATH_ROOT, PATH_INDEX_HTML -> handleConsoleRoot(request, output)
            PATH_API_RPC -> handleConsoleRpc(request, output)
            PATH_API_EVENTS -> handleConsoleEvents(request, socket, output)
            PATH_API_FILES_DOWNLOAD -> handleConsoleFilesDownload(request, output)
            PATH_API_FILES_UPLOAD -> handleConsoleFilesUploadFallback(request, output)
            PATH_API_DB_DOWNLOAD -> handleConsoleDbDownload(request, output)
            PATH_API_UI_SCREENSHOT -> handleConsoleUiScreenshot(request, output)
            else -> {
                val notFound = HttpResponse.textError(404, "Not Found", "Unknown endpoint '${request.path}'")
                SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, notFound) }
                false
            }
        }

    private fun handleConsoleFilesDownload(
        request: HttpRequest,
        output: OutputStream,
    ): Boolean {
        if (request.method != METHOD_GET) {
            SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, methodNotAllowed(METHOD_GET)) }
            return false
        }
        val handler = consoleHandlers.files
        if (handler == null) {
            val unavailable =
                HttpResponse.textError(503, "Service Unavailable", "Sandbox file download is not configured")
            SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, unavailable) }
            return false
        }
        handler.streamDownload(request.queryParams, output)
        return false
    }

    private fun handleConsoleDbDownload(
        request: HttpRequest,
        output: OutputStream,
    ): Boolean {
        if (request.method != METHOD_GET) {
            SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, methodNotAllowed(METHOD_GET)) }
            return false
        }
        val handler = consoleHandlers.dbDownload
        if (handler == null) {
            val unavailable =
                HttpResponse.textError(503, "Service Unavailable", "Database download is not configured")
            SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, unavailable) }
            return false
        }
        handler.streamDownload(request.queryParams, output)
        return false
    }

    private fun handleConsoleUiScreenshot(
        request: HttpRequest,
        output: OutputStream,
    ): Boolean {
        val response =
            when {
                request.method != METHOD_GET -> methodNotAllowed(METHOD_GET)
                consoleHandlers.uiScreenshot == null ->
                    HttpResponse.textError(503, "Service Unavailable", "UI screenshot capture is not configured")
                else -> consoleHandlers.uiScreenshot.handle(request)
            }
        SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
        return false
    }

    private fun handleConsoleFilesUploadFallback(
        request: HttpRequest,
        output: OutputStream,
    ): Boolean {
        val response =
            if (request.method != METHOD_POST) {
                methodNotAllowed(METHOD_POST)
            } else {
                HttpResponse.textError(503, "Service Unavailable", "Sandbox file upload is not configured")
            }
        SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
        return false
    }

    private fun handleConsoleRoot(
        request: HttpRequest,
        output: OutputStream,
    ): Boolean {
        val response =
            if (request.method == METHOD_GET) {
                ConsoleStaticHandler.handle(request, assetSource, config.consoleAssetPath)
            } else {
                methodNotAllowed("GET")
            }
        SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
        return false
    }

    private fun handleConsoleRpc(
        request: HttpRequest,
        output: OutputStream,
    ): Boolean {
        val response =
            if (request.method == METHOD_POST) {
                dispatchJsonRpc(request)
            } else {
                methodNotAllowed("POST")
            }
        SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
        return false
    }

    private fun handleConsoleEvents(
        request: HttpRequest,
        socket: Socket,
        output: OutputStream,
    ): Boolean {
        if (request.method != METHOD_GET) {
            SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, methodNotAllowed("GET")) }
            return false
        }
        return openSseStream(SseChannel.CONSOLE, socket, output, sessionId = null)
    }

    private fun handleMcpRoute(
        request: HttpRequest,
        socket: Socket,
        output: OutputStream,
    ): Boolean =
        when (request.method) {
            METHOD_POST -> {
                val response = dispatchJsonRpc(request)
                SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, response) }
                false
            }
            METHOD_GET -> {
                val sessionId = request.header(McpSessionManager.HEADER_SESSION_ID)
                openSseStream(SseChannel.MCP, socket, output, sessionId = sessionId)
            }
            METHOD_DELETE -> {
                val sessionId = request.header(McpSessionManager.HEADER_SESSION_ID)
                if (!sessionId.isNullOrBlank()) {
                    sessionManager.deleteSession(sessionId)
                    sseHub.closeSession(sessionId)
                }
                SafeCatcher.runIsolated {
                    HttpWireCodec.writeResponse(output, HttpResponse.empty(204, "No Content"))
                }
                false
            }
            else -> {
                SafeCatcher.runIsolated { HttpWireCodec.writeResponse(output, methodNotAllowed("GET, POST, DELETE")) }
                false
            }
        }

    private fun dispatchJsonRpc(request: HttpRequest): HttpResponse {
        val sessionId = request.header(McpSessionManager.HEADER_SESSION_ID)
        return when (val outcome = rpcEngine.handle(request.bodyAsUtf8(), sessionId)) {
            is JsonRpcDispatchOutcome.Accepted -> HttpResponse.empty(202, "Accepted")
            is JsonRpcDispatchOutcome.JsonResponse -> {
                val headers =
                    if (outcome.issuedSessionId != null) {
                        mapOf(McpSessionManager.HEADER_SESSION_ID to outcome.issuedSessionId)
                    } else {
                        emptyMap()
                    }
                HttpResponse.json(bodyJson = outcome.bodyJson, extraHeaders = headers)
            }
        }
    }

    private fun openSseStream(
        channel: SseChannel,
        socket: Socket,
        output: OutputStream,
        sessionId: String?,
    ): Boolean {
        val extraHeaders =
            if (!sessionId.isNullOrBlank()) {
                mapOf(McpSessionManager.HEADER_SESSION_ID to sessionId)
            } else {
                emptyMap()
            }
        val wroteHeaders =
            SafeCatcher
                .runIsolated {
                    HttpWireCodec.writeSseHandshakeHeaders(output, extraHeaders)
                    true
                }.getOrDefault(false)
        if (!wroteHeaders) {
            return false
        }
        sseHub.register(channel = channel, socket = socket, outputStream = output, sessionId = sessionId)
        return true
    }

    private fun methodNotAllowed(allowed: String): HttpResponse =
        HttpResponse.textError(
            statusCode = 405,
            reasonPhrase = "Method Not Allowed",
            message = "Allowed methods: $allowed",
            extraHeaders = mapOf("Allow" to allowed),
        )

    internal companion object {
        const val PATH_ROOT: String = "/"
        const val PATH_INDEX_HTML: String = "/index.html"
        const val PATH_MCP: String = "/mcp"
        const val PATH_API_RPC: String = "/api/v1/rpc"
        const val PATH_API_EVENTS: String = "/api/v1/events"
        const val PATH_API_FILES_DOWNLOAD: String = "/api/v1/files/download"
        const val PATH_API_FILES_UPLOAD: String = "/api/v1/files/upload"
        const val PATH_API_DB_DOWNLOAD: String = "/api/v1/db/download"
        const val PATH_API_UI_SCREENSHOT: String = "/api/v1/ui/screenshot"

        const val METHOD_GET: String = "GET"
        const val METHOD_POST: String = "POST"
        const val METHOD_DELETE: String = "DELETE"
    }
}
