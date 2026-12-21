package io.droidxray.internal.server

import io.droidxray.internal.util.SafeCatcher
import java.net.InetAddress
import java.net.URI
import java.security.MessageDigest
import java.util.Locale

internal sealed class SecurityDecision {
    internal data object Allow : SecurityDecision()

    internal data class Reject(
        val statusCode: Int,
        val reasonPhrase: String,
        val message: String,
        val extraHeaders: Map<String, String> = emptyMap(),
    ) : SecurityDecision() {
        internal fun toHttpResponse(): HttpResponse =
            HttpResponse.textError(
                statusCode = statusCode,
                reasonPhrase = reasonPhrase,
                message = message,
                extraHeaders = extraHeaders,
            )
    }
}

/**
 * Mandatory security middleware evaluated on every inbound HTTP request before routing (docs/06 §1.2):
 *
 * 1. Host & Origin DNS-Rebinding / CSRF guard (`403 Forbidden`).
 * 2. LAN Bearer token check on non-loopback requests when `allowLanAccess = true` (`401 Unauthorized`).
 */
internal object SecurityGuard {
    private val LOOPBACK_HOSTS: Set<String> = setOf("127.0.0.1", "localhost", "[::1]")
    private const val BEARER_PREFIX: String = "bearer "
    private const val QUERY_PARAM_TOKEN: String = "token"

    internal fun evaluate(
        request: HttpRequest,
        remoteAddress: InetAddress,
        allowLanAccess: Boolean,
        expectedBearerToken: String?,
    ): SecurityDecision {
        val hostRejection = checkHostAndOrigin(request, allowLanAccess)
        if (hostRejection != null) {
            return hostRejection
        }

        val authRejection = checkLanBearerAuth(request, remoteAddress, allowLanAccess, expectedBearerToken)
        if (authRejection != null) {
            return authRejection
        }

        return SecurityDecision.Allow
    }

    private fun checkHostAndOrigin(
        request: HttpRequest,
        allowLanAccess: Boolean,
    ): SecurityDecision.Reject? {
        val rawHost = request.header("host")?.trim()
        val normalizedHost = rawHost?.let { extractHostWithoutPort(it) }
        val rawOrigin = request.header("origin")?.trim()
        return if (!allowLanAccess) {
            checkLoopbackHostAndOrigin(rawHost, normalizedHost, rawOrigin)
        } else {
            checkLanHostAndOrigin(normalizedHost, rawOrigin)
        }
    }

    private fun checkLoopbackHostAndOrigin(
        rawHost: String?,
        normalizedHost: String?,
        rawOrigin: String?,
    ): SecurityDecision.Reject? {
        if (normalizedHost == null || normalizedHost !in LOOPBACK_HOSTS) {
            return forbidden("Forbidden Host header: loopback-only mode rejects '${rawHost ?: "<missing>"}'")
        }
        if (rawOrigin.isNullOrEmpty()) {
            return null
        }
        val originHost = extractOriginHost(rawOrigin)
        return if (originHost != null && originHost in LOOPBACK_HOSTS) {
            null
        } else {
            forbidden("Forbidden Origin header: '$rawOrigin' is not a loopback origin")
        }
    }

    private fun checkLanHostAndOrigin(
        normalizedHost: String?,
        rawOrigin: String?,
    ): SecurityDecision.Reject? {
        if (normalizedHost == null) {
            return forbidden("Missing or invalid Host header")
        }
        if (rawOrigin.isNullOrEmpty()) {
            return null
        }
        val originHost = extractOriginHost(rawOrigin)
        val allowed = originHost != null && (originHost == normalizedHost || originHost in LOOPBACK_HOSTS)
        return if (allowed) null else forbidden("Forbidden cross-origin request from '$rawOrigin'")
    }

    private fun checkLanBearerAuth(
        request: HttpRequest,
        remoteAddress: InetAddress,
        allowLanAccess: Boolean,
        expectedBearerToken: String?,
    ): SecurityDecision.Reject? {
        if (!allowLanAccess || remoteAddress.isLoopbackAddress) {
            return null
        }

        // Allow loading the static Web Console shell over LAN so the browser can render the token
        // prompt before authenticating /api/v1/rpc and /api/v1/events with Bearer headers.
        if (request.method == "GET" && (request.path == "/" || request.path == "/index.html")) {
            return null
        }

        if (expectedBearerToken.isNullOrBlank()) {
            return unauthorized("LAN Bearer token is not configured")
        }

        val suppliedToken =
            extractSuppliedLanToken(request)
                ?: return unauthorized("Missing Authorization: Bearer token for non-loopback LAN request")

        val matches =
            suppliedToken.isNotEmpty() &&
                MessageDigest.isEqual(
                    suppliedToken.toByteArray(Charsets.UTF_8),
                    expectedBearerToken.toByteArray(Charsets.UTF_8),
                )
        return if (matches) {
            null
        } else {
            unauthorized("Invalid Authorization: Bearer token")
        }
    }

    private fun extractSuppliedLanToken(request: HttpRequest): String? {
        val authHeader = request.header("authorization")?.trim()
        if (authHeader != null) {
            if (!authHeader.lowercase(Locale.ROOT).startsWith(BEARER_PREFIX)) {
                return null
            }
            return authHeader.substring(BEARER_PREFIX.length).trim()
        }
        val isQueryTokenEndpoint =
            request.method == HttpRequestRouter.METHOD_GET &&
                (
                    request.path == HttpRequestRouter.PATH_API_FILES_DOWNLOAD ||
                        request.path == HttpRequestRouter.PATH_API_DB_DOWNLOAD ||
                        request.path == HttpRequestRouter.PATH_API_UI_SCREENSHOT
                )
        return if (isQueryTokenEndpoint) {
            request.queryParams[QUERY_PARAM_TOKEN]?.trim()?.takeIf { it.isNotEmpty() }
        } else {
            null
        }
    }

    internal fun extractHostWithoutPort(rawHost: String): String? {
        val trimmed = rawHost.trim()
        if (trimmed.isEmpty() || trimmed.any { it.isWhitespace() || it == '/' }) {
            return null
        }
        return if (trimmed.startsWith('[')) {
            extractBracketedIpv6Host(trimmed)
        } else {
            extractPlainHost(trimmed)
        }
    }

    private fun extractBracketedIpv6Host(trimmed: String): String? {
        val closingIdx = trimmed.indexOf(']')
        if (closingIdx <= 1) {
            return null
        }
        val suffix = trimmed.substring(closingIdx + 1)
        if (suffix.isNotEmpty() && !isValidPortSuffix(suffix)) {
            return null
        }
        return trimmed.substring(0, closingIdx + 1).lowercase(Locale.ROOT)
    }

    private fun extractPlainHost(trimmed: String): String? {
        val colonIdx = trimmed.indexOf(':')
        val hostOnly =
            if (colonIdx >= 0) {
                if (!isValidPortSuffix(trimmed.substring(colonIdx))) {
                    return null
                }
                trimmed.substring(0, colonIdx)
            } else {
                trimmed
            }
        return hostOnly.takeIf { it.isNotEmpty() }?.lowercase(Locale.ROOT)
    }

    private fun isValidPortSuffix(suffix: String): Boolean {
        if (!suffix.startsWith(':')) {
            return false
        }
        val port = suffix.substring(1).toIntOrNull() ?: return false
        return port in 1..McpServerConfig.MAX_PORT
    }

    internal fun extractOriginHost(rawOrigin: String): String? {
        if (rawOrigin.equals("null", ignoreCase = true)) {
            return null
        }
        val parsedHost =
            SafeCatcher.runIsolatedOrNull {
                val uri = URI(rawOrigin)
                val scheme = uri.scheme?.lowercase(Locale.ROOT)
                if (scheme != "http" && scheme != "https") {
                    return@runIsolatedOrNull null
                }
                uri.host?.lowercase(Locale.ROOT)
            }
        return parsedHost?.takeIf { it.isNotEmpty() }
    }

    private fun forbidden(message: String): SecurityDecision.Reject =
        SecurityDecision.Reject(
            statusCode = 403,
            reasonPhrase = "Forbidden",
            message = message,
        )

    private fun unauthorized(message: String): SecurityDecision.Reject =
        SecurityDecision.Reject(
            statusCode = 401,
            reasonPhrase = "Unauthorized",
            message = message,
            extraHeaders = mapOf("WWW-Authenticate" to """Bearer realm="DroidXRay""""),
        )
}
