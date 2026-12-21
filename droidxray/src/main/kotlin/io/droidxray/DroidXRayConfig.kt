package io.droidxray

/**
 * Immutable runtime configuration for [DroidXRay], created via [Builder] inside [DroidXRay.configure].
 *
 * @property port Preferred local TCP port (default `18080`; auto-falls back across `port..(port + 19)` if occupied).
 * @property allowLanAccess When `false` (default), binds strictly to `127.0.0.1`. When `true`, binds `0.0.0.0`
 * and requires a random Bearer token on all non-loopback requests.
 * @property maxNetworkRecords Maximum HTTP transactions retained in the in-memory network ring buffer.
 * @property maxBodyCaptureBytes Maximum bytes captured per HTTP request/response body (default `262_144` / 256 KB).
 * @property maxMcpResponseBytes Hard UTF-8 byte ceiling per MCP tool response before structured truncation
 * (default `32_768` / 32 KB).
 * @property redactedHeaders Case-insensitive HTTP header names masked in captured network traffic.
 * @property redactedJsonKeys JSON property names masked in captured network payloads.
 */
public class DroidXRayConfig private constructor(
    public val port: Int,
    public val allowLanAccess: Boolean,
    public val maxNetworkRecords: Int,
    public val maxBodyCaptureBytes: Int,
    public val maxMcpResponseBytes: Int,
    public val redactedHeaders: Set<String>,
    public val redactedJsonKeys: Set<String>,
) {
    /**
     * Mutable DSL builder for [DroidXRayConfig].
     */
    public class Builder {
        /** Preferred listening port (default `18080`, valid range `1024..65535`). */
        public var port: Int = 18080

        /** Whether to bind `0.0.0.0` with Bearer token authentication for non-loopback requests (default `false`). */
        public var allowLanAccess: Boolean = false

        /** Maximum HTTP records kept in the network ring buffer (default `200`). */
        public var maxNetworkRecords: Int = 200

        /** Maximum bytes captured per HTTP body (default `262_144` / 256 KB). */
        public var maxBodyCaptureBytes: Int = 262_144

        /** Maximum UTF-8 bytes returned by any single MCP tool call (default `32_768` / 32 KB). */
        public var maxMcpResponseBytes: Int = 32_768

        private val headers: MutableSet<String> = linkedSetOf("Authorization", "Cookie", "Set-Cookie")
        private val jsonKeys: MutableSet<String> = linkedSetOf("password", "access_token", "refresh_token")

        /** Adds HTTP header names to be redacted from captured network traffic. */
        public fun redactHeaders(vararg headerNames: String): Builder {
            headers.addAll(headerNames)
            return this
        }

        /** Adds JSON key names to be redacted from captured network payloads. */
        public fun redactJsonKeys(vararg keyNames: String): Builder {
            jsonKeys.addAll(keyNames)
            return this
        }

        /** Validates builder fields and constructs an immutable [DroidXRayConfig]. */
        public fun build(): DroidXRayConfig {
            require(port in 1024..65535) { "port must be in 1024..65535, got $port" }
            require(maxNetworkRecords > 0) { "maxNetworkRecords must be > 0, got $maxNetworkRecords" }
            require(maxBodyCaptureBytes > 0) { "maxBodyCaptureBytes must be > 0, got $maxBodyCaptureBytes" }
            require(maxMcpResponseBytes > 0) { "maxMcpResponseBytes must be > 0, got $maxMcpResponseBytes" }
            return DroidXRayConfig(
                port = port,
                allowLanAccess = allowLanAccess,
                maxNetworkRecords = maxNetworkRecords,
                maxBodyCaptureBytes = maxBodyCaptureBytes,
                maxMcpResponseBytes = maxMcpResponseBytes,
                redactedHeaders = headers.toSet(),
                redactedJsonKeys = jsonKeys.toSet(),
            )
        }
    }
}
