package io.droidxray.internal.server

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.InetAddress

class SecurityGuardTest {
    @Test
    fun `G-SEC-02 blocks evil Origin and DNS rebinding Host headers with 403`() {
        val loopback = InetAddress.getByName("127.0.0.1")

        val evilOrigin =
            sampleRequest(
                path = "/mcp",
                headers = mapOf("host" to "127.0.0.1:18080", "origin" to "https://evil.example.com"),
            )
        val originDecision =
            SecurityGuard.evaluate(evilOrigin, loopback, allowLanAccess = false, expectedBearerToken = null)
        assertEquals(403, (originDecision as SecurityDecision.Reject).statusCode)

        val evilHost =
            sampleRequest(
                path = "/mcp",
                headers = mapOf("host" to "evil.rebind.network:18080"),
            )
        val hostDecision =
            SecurityGuard.evaluate(evilHost, loopback, allowLanAccess = false, expectedBearerToken = null)
        assertEquals(403, (hostDecision as SecurityDecision.Reject).statusCode)

        val nullOrigin =
            sampleRequest(
                path = "/mcp",
                headers = mapOf("host" to "localhost:18080", "origin" to "null"),
            )
        val nullDecision = SecurityGuard.evaluate(nullOrigin, loopback, false, null) as SecurityDecision.Reject
        assertEquals(403, nullDecision.statusCode)

        val validCurl = sampleRequest(path = "/mcp", headers = mapOf("host" to "127.0.0.1:18080"))
        assertTrue(SecurityGuard.evaluate(validCurl, loopback, false, null) is SecurityDecision.Allow)

        val validIpv6 =
            sampleRequest(
                path = "/mcp",
                headers = mapOf("host" to "[::1]:18080", "origin" to "http://[::1]:18080"),
            )
        assertTrue(SecurityGuard.evaluate(validIpv6, loopback, false, null) is SecurityDecision.Allow)

        val badPortHost = sampleRequest(path = "/mcp", headers = mapOf("host" to "127.0.0.1:notaport"))
        val badPortReject = SecurityGuard.evaluate(badPortHost, loopback, false, null) as SecurityDecision.Reject
        assertEquals(403, badPortReject.statusCode)

        val userinfoOrigin =
            sampleRequest(
                path = "/mcp",
                headers = mapOf("host" to "127.0.0.1:18080", "origin" to "http://localhost@evil.com"),
            )
        val userinfoReject = SecurityGuard.evaluate(userinfoOrigin, loopback, false, null) as SecurityDecision.Reject
        assertEquals(403, userinfoReject.statusCode)
    }

    @Test
    fun `G-SEC-03 enforces Bearer token for non-loopback LAN clients with 401`() {
        val lanPeer = InetAddress.getByName("192.168.1.50")
        val loopback = InetAddress.getByName("127.0.0.1")
        val token = "test-lan-token-123"

        val noAuth =
            sampleRequest(
                method = "POST",
                path = "/api/v1/rpc",
                headers = mapOf("host" to "192.168.1.10:18080"),
            )
        assertEquals(401, (SecurityGuard.evaluate(noAuth, lanPeer, true, token) as SecurityDecision.Reject).statusCode)

        val wrongAuth =
            sampleRequest(
                method = "POST",
                path = "/api/v1/rpc",
                headers = mapOf("host" to "192.168.1.10:18080", "authorization" to "Bearer wrong-token"),
            )
        val wrongDecision = SecurityGuard.evaluate(wrongAuth, lanPeer, true, token) as SecurityDecision.Reject
        assertEquals(401, wrongDecision.statusCode)

        val validAuth =
            sampleRequest(
                method = "POST",
                path = "/api/v1/rpc",
                headers = mapOf("host" to "192.168.1.10:18080", "authorization" to "Bearer $token"),
            )
        assertTrue(SecurityGuard.evaluate(validAuth, lanPeer, true, token) is SecurityDecision.Allow)

        // Loopback remains exempt even when allowLanAccess is enabled.
        assertTrue(SecurityGuard.evaluate(noAuth, loopback, true, token) is SecurityDecision.Allow)

        // Cross-origin evil Origin is still blocked in LAN mode.
        val crossOriginLan =
            sampleRequest(
                method = "POST",
                path = "/api/v1/rpc",
                headers =
                    mapOf(
                        "host" to "192.168.1.10:18080",
                        "origin" to "https://evil.example.com",
                        "authorization" to "Bearer $token",
                    ),
            )
        val crossDecision = SecurityGuard.evaluate(crossOriginLan, lanPeer, true, token) as SecurityDecision.Reject
        assertEquals(403, crossDecision.statusCode)

        val mcpNoAuth =
            sampleRequest(method = "POST", path = "/mcp", headers = mapOf("host" to "192.168.1.10:18080"))
        val mcpReject = SecurityGuard.evaluate(mcpNoAuth, lanPeer, true, token) as SecurityDecision.Reject
        assertEquals(401, mcpReject.statusCode)

        val sseNoAuth =
            sampleRequest(method = "GET", path = "/api/v1/events", headers = mapOf("host" to "192.168.1.10:18080"))
        val sseReject = SecurityGuard.evaluate(sseNoAuth, lanPeer, true, token) as SecurityDecision.Reject
        assertEquals(401, sseReject.statusCode)

        // GET /api/v1/files/download accepts ?token=<lanAuthToken> for browser downloads in LAN mode.
        val downloadValidQuery =
            sampleRequest(
                method = "GET",
                path = "/api/v1/files/download",
                headers = mapOf("host" to "192.168.1.10:18080"),
                queryParams = mapOf("root" to "files", "path" to "a.txt", "token" to token),
            )
        assertTrue(SecurityGuard.evaluate(downloadValidQuery, lanPeer, true, token) is SecurityDecision.Allow)

        val downloadWrongQuery =
            sampleRequest(
                method = "GET",
                path = "/api/v1/files/download",
                headers = mapOf("host" to "192.168.1.10:18080"),
                queryParams = mapOf("root" to "files", "path" to "a.txt", "token" to "wrong"),
            )
        assertEquals(
            401,
            (SecurityGuard.evaluate(downloadWrongQuery, lanPeer, true, token) as SecurityDecision.Reject).statusCode,
        )

        // ?token= MUST NOT be accepted on non-download endpoints such as upload or rpc.
        val uploadQueryOnly =
            sampleRequest(
                method = "POST",
                path = "/api/v1/files/upload",
                headers = mapOf("host" to "192.168.1.10:18080"),
                queryParams = mapOf("root" to "files", "path" to "a.txt", "token" to token),
            )
        assertEquals(
            401,
            (SecurityGuard.evaluate(uploadQueryOnly, lanPeer, true, token) as SecurityDecision.Reject).statusCode,
        )
    }

    @Test
    fun `allows query token on GET db download in LAN mode and rejects invalid token`() {
        val lanPeer = InetAddress.getByName("192.168.1.50")
        val token = "test-lan-token-123"

        val dbDownloadValidQuery =
            sampleRequest(
                method = "GET",
                path = "/api/v1/db/download",
                headers = mapOf("host" to "192.168.1.10:18080"),
                queryParams = mapOf("dbName" to "app.db", "token" to token),
            )
        assertTrue(SecurityGuard.evaluate(dbDownloadValidQuery, lanPeer, true, token) is SecurityDecision.Allow)

        val dbDownloadWrongQuery =
            sampleRequest(
                method = "GET",
                path = "/api/v1/db/download",
                headers = mapOf("host" to "192.168.1.10:18080"),
                queryParams = mapOf("dbName" to "app.db", "token" to "wrong"),
            )
        assertEquals(
            401,
            (SecurityGuard.evaluate(dbDownloadWrongQuery, lanPeer, true, token) as SecurityDecision.Reject).statusCode,
        )

        val dbDownloadPostQuery =
            sampleRequest(
                method = "POST",
                path = "/api/v1/db/download",
                headers = mapOf("host" to "192.168.1.10:18080"),
                queryParams = mapOf("dbName" to "app.db", "token" to token),
            )
        assertEquals(
            401,
            (SecurityGuard.evaluate(dbDownloadPostQuery, lanPeer, true, token) as SecurityDecision.Reject).statusCode,
        )
    }

    @Test
    fun `allows query token and bearer auth on GET ui screenshot in LAN mode and rejects invalid requests`() {
        val lanPeer = InetAddress.getByName("192.168.1.50")
        val token = "test-lan-token-123"

        val validQuery =
            sampleRequest(
                method = "GET",
                path = "/api/v1/ui/screenshot",
                headers = mapOf("host" to "192.168.1.10:18080"),
                queryParams = mapOf("maxWidth" to "540", "token" to token),
            )
        assertTrue(SecurityGuard.evaluate(validQuery, lanPeer, true, token) is SecurityDecision.Allow)

        val validBearer =
            sampleRequest(
                method = "GET",
                path = "/api/v1/ui/screenshot",
                headers = mapOf("host" to "192.168.1.10:18080", "authorization" to "Bearer $token"),
            )
        assertTrue(SecurityGuard.evaluate(validBearer, lanPeer, true, token) is SecurityDecision.Allow)

        val wrongQuery =
            sampleRequest(
                method = "GET",
                path = "/api/v1/ui/screenshot",
                headers = mapOf("host" to "192.168.1.10:18080"),
                queryParams = mapOf("token" to "wrong"),
            )
        assertEquals(
            401,
            (SecurityGuard.evaluate(wrongQuery, lanPeer, true, token) as SecurityDecision.Reject).statusCode,
        )

        val postWithQueryToken =
            sampleRequest(
                method = "POST",
                path = "/api/v1/ui/screenshot",
                headers = mapOf("host" to "192.168.1.10:18080"),
                queryParams = mapOf("token" to token),
            )
        assertEquals(
            401,
            (SecurityGuard.evaluate(postWithQueryToken, lanPeer, true, token) as SecurityDecision.Reject).statusCode,
        )
    }

    private fun sampleRequest(
        method: String = "POST",
        path: String,
        headers: Map<String, String>,
        queryParams: Map<String, String> = emptyMap(),
    ): HttpRequest =
        HttpRequest(
            method = method,
            rawTarget = path,
            path = path,
            queryParams = queryParams,
            httpVersion = "HTTP/1.1",
            headers = headers,
            body = ByteArray(0),
        )
}
