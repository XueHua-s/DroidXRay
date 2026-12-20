package io.droidmcp

public class DroidMcpConfig private constructor(
    public val port: Int,
    public val allowLanAccess: Boolean,
    public val maxNetworkRecords: Int,
    public val maxBodyCaptureBytes: Int,
    public val maxMcpResponseBytes: Int,
    public val redactedHeaders: Set<String>,
    public val redactedJsonKeys: Set<String>,
) {
    public class Builder {
        public var port: Int = 18080
        public var allowLanAccess: Boolean = false
        public var maxNetworkRecords: Int = 200
        public var maxBodyCaptureBytes: Int = 262_144
        public var maxMcpResponseBytes: Int = 32_768

        private val headers: MutableSet<String> = linkedSetOf("Authorization", "Cookie", "Set-Cookie")
        private val jsonKeys: MutableSet<String> = linkedSetOf("password", "access_token", "refresh_token")

        public fun redactHeaders(vararg headerNames: String): Builder {
            headers.addAll(headerNames)
            return this
        }

        public fun redactJsonKeys(vararg keyNames: String): Builder {
            jsonKeys.addAll(keyNames)
            return this
        }

        public fun build(): DroidMcpConfig {
            require(port in 1024..65535) { "port must be in 1024..65535, got $port" }
            require(maxNetworkRecords > 0) { "maxNetworkRecords must be > 0, got $maxNetworkRecords" }
            require(maxBodyCaptureBytes > 0) { "maxBodyCaptureBytes must be > 0, got $maxBodyCaptureBytes" }
            require(maxMcpResponseBytes > 0) { "maxMcpResponseBytes must be > 0, got $maxMcpResponseBytes" }
            return DroidMcpConfig(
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
