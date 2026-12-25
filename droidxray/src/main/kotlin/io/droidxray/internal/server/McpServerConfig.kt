package io.droidxray.internal.server

/**
 * Immutable server configuration consumed by [McpServerHost].
 *
 * Intentionally decoupled from public `DroidXRayConfig` so the embedded kernel compiles and runs
 * independently of Android/public facade layers and allows tight deterministic timings in tests.
 */
internal data class McpServerConfig(
    val port: Int = DEFAULT_PORT,
    val portFallbackRange: Int = DEFAULT_PORT_FALLBACK_RANGE,
    val allowLanAccess: Boolean = false,
    val lanAuthToken: String? = null,
    val maxMcpResponseBytes: Int = DEFAULT_MAX_MCP_RESPONSE_BYTES,
    val socketTimeoutMs: Int = DEFAULT_SOCKET_TIMEOUT_MS,
    val sseKeepAliveIntervalMs: Long = DEFAULT_SSE_KEEPALIVE_MS,
    val maxSseClients: Int = DEFAULT_MAX_SSE_CLIENTS,
    val consoleAssetPath: String = ConsoleAssetSource.DEFAULT_CONSOLE_ASSET_PATH,
    val serverName: String = DEFAULT_SERVER_NAME,
    val serverVersion: String = DEFAULT_SERVER_VERSION,
) {
    init {
        require(port in 0..MAX_PORT) { "port must be in 0..$MAX_PORT, got $port" }
        require(portFallbackRange >= 1) { "portFallbackRange must be >= 1, got $portFallbackRange" }
        require(maxMcpResponseBytes >= MIN_MCP_RESPONSE_BYTES) {
            "maxMcpResponseBytes must be >= $MIN_MCP_RESPONSE_BYTES, got $maxMcpResponseBytes"
        }
        require(socketTimeoutMs > 0) { "socketTimeoutMs must be > 0, got $socketTimeoutMs" }
        require(sseKeepAliveIntervalMs > 0L) {
            "sseKeepAliveIntervalMs must be > 0, got $sseKeepAliveIntervalMs"
        }
        require(maxSseClients >= 1) { "maxSseClients must be >= 1, got $maxSseClients" }
    }

    internal fun candidatePorts(): List<Int> {
        if (port == 0) {
            return listOf(0)
        }
        val endExclusive = minOf(port + portFallbackRange, MAX_PORT + 1)
        return (port until endExclusive).toList()
    }

    internal companion object {
        const val DEFAULT_PORT: Int = 18080
        const val DEFAULT_PORT_FALLBACK_RANGE: Int = 20
        const val MAX_PORT: Int = 65_535
        const val DEFAULT_MAX_MCP_RESPONSE_BYTES: Int = 32_768
        const val MIN_MCP_RESPONSE_BYTES: Int = 256
        const val DEFAULT_SOCKET_TIMEOUT_MS: Int = 15_000
        const val DEFAULT_SSE_KEEPALIVE_MS: Long = 15_000L
        const val DEFAULT_MAX_SSE_CLIENTS: Int = 4
        const val DEFAULT_SERVER_NAME: String = "DroidXRay"
        const val DEFAULT_SERVER_VERSION: String = "0.1.3"
    }
}
