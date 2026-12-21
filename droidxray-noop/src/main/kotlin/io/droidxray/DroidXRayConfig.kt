package io.droidxray

/**
 * Release no-op mirror of [DroidXRayConfig] maintaining 100% binary API parity with `:droidxray`.
 */
@Suppress("UNUSED_PARAMETER", "UnusedParameter")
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
     * Release no-op DSL builder mirroring `DroidXRayConfig.Builder`.
     */
    public class Builder {
        /** Preferred listening port (default `18080`, ignored in Release). */
        public var port: Int = 18080

        /** LAN access toggle (default `false`, ignored in Release). */
        public var allowLanAccess: Boolean = false

        /** Maximum network ring buffer entries (default `200`, ignored in Release). */
        public var maxNetworkRecords: Int = 200

        /** Maximum captured HTTP body bytes (default `262_144`, ignored in Release). */
        public var maxBodyCaptureBytes: Int = 262_144

        /** Maximum MCP tool response bytes (default `32_768`, ignored in Release). */
        public var maxMcpResponseBytes: Int = 32_768

        /** No-op in Release; returns `this`. */
        public fun redactHeaders(vararg headerNames: String): Builder = this

        /** No-op in Release; returns `this`. */
        public fun redactJsonKeys(vararg keyNames: String): Builder = this

        /** Constructs a lightweight [DroidXRayConfig] with empty redaction sets. */
        public fun build(): DroidXRayConfig =
            DroidXRayConfig(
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
