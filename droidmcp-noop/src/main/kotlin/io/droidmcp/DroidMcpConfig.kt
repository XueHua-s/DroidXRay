package io.droidmcp

@Suppress("UNUSED_PARAMETER", "UnusedParameter")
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

        public fun redactHeaders(vararg headerNames: String): Builder = this

        public fun redactJsonKeys(vararg keyNames: String): Builder = this

        public fun build(): DroidMcpConfig =
            DroidMcpConfig(
                port = port,
                allowLanAccess = allowLanAccess,
                maxNetworkRecords = maxNetworkRecords,
                maxBodyCaptureBytes = maxBodyCaptureBytes,
                maxMcpResponseBytes = maxMcpResponseBytes,
                redactedHeaders = emptySet(),
                redactedJsonKeys = emptySet(),
            )
    }
}
