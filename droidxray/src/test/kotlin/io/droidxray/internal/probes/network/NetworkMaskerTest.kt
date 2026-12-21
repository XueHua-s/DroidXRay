package io.droidxray.internal.probes.network

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class NetworkMaskerTest {
    private val defaultHeaders = setOf("Authorization", "Cookie", "Set-Cookie")
    private val defaultJsonKeys = setOf("password", "access_token", "refresh_token")

    @Test
    fun `G-MASK-01 masks Bearer JWT preserving prefix and last 4 characters`() {
        val masked =
            NetworkMasker.maskHeaders(
                headers = listOf("Authorization" to "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig9876"),
                redactedHeaderNames = defaultHeaders,
            )
        assertEquals("Bearer eyJh...9876", masked["Authorization"])
    }

    @Test
    fun `masks short Bearer token and short secrets completely`() {
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, NetworkMasker.maskHeaderValue("Bearer short"))
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, NetworkMasker.maskHeaderValue("tinySecret"))
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, NetworkMasker.maskHeaderValue("   "))
    }

    @Test
    fun `masks long non-Bearer headers case-insensitively and preserves non-sensitive headers`() {
        val masked =
            NetworkMasker.maskHeaders(
                headers =
                    listOf(
                        "authorization" to "Bearer abcdefghij",
                        "COOKIE" to "session_id=1234567890",
                        "Set-Cookie" to "a=1",
                        "Set-Cookie" to "refresh=xyz123456789",
                        "Content-Type" to "application/json",
                    ),
                redactedHeaderNames = defaultHeaders,
            )
        assertEquals("Bearer abcd...ghij", masked["authorization"])
        assertEquals("sess...7890", masked["COOKIE"])
        assertEquals("${NetworkMasker.REDACTED_PLACEHOLDER}, refr...6789", masked["Set-Cookie"])
        assertEquals("application/json", masked["Content-Type"])
    }

    @Test
    fun `G-MASK-01 recursively redacts JSON object and array keys case-insensitively`() {
        val raw =
            """{"username":"a","password":"mySecretPassword",""" +
                """"nested":{"Access_Token":"tok123","items":[{"REFRESH_TOKEN":"ref999","safe":42}]}}"""
        val masked = NetworkMasker.maskJsonBody(raw, defaultJsonKeys)!!
        val parsed = JSONObject(masked)

        assertEquals("a", parsed.getString("username"))
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, parsed.getString("password"))
        val nested = parsed.getJSONObject("nested")
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, nested.getString("Access_Token"))
        val item = nested.getJSONArray("items").getJSONObject(0)
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, item.getString("REFRESH_TOKEN"))
        assertEquals(42, item.getInt("safe"))
    }

    @Test
    fun `recursively redacts root JSON array payloads`() {
        val raw = """[{"password":"p1","id":1},{"password":"p2","id":2}]"""
        val masked = NetworkMasker.maskJsonBody(raw, defaultJsonKeys)!!
        val arr = JSONArray(masked)
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, arr.getJSONObject(0).getString("password"))
        assertEquals(NetworkMasker.REDACTED_PLACEHOLDER, arr.getJSONObject(1).getString("password"))
        assertEquals(2, arr.getJSONObject(1).getInt("id"))
    }

    @Test
    fun `passes non-JSON text through unchanged`() {
        val html = "<html><body>password=mySecretPassword</body></html>"
        assertEquals(html, NetworkMasker.maskJsonBody(html, defaultJsonKeys))

        val plain = "access_token=plain_text_not_json"
        assertEquals(plain, NetworkMasker.maskJsonBody(plain, defaultJsonKeys))
    }

    @Test
    fun `truncated JSON fallback scrubs sensitive string values`() {
        val truncatedJson = """{"username":"a","password":"superSecretValue","blob":"unterminated"""
        val masked =
            NetworkMasker.maskJsonBody(
                body = truncatedJson,
                redactedJsonKeys = defaultJsonKeys,
                allowTruncatedJsonFallback = true,
            )!!
        assertEquals(
            """{"username":"a","password":"${NetworkMasker.REDACTED_PLACEHOLDER}","blob":"unterminated""",
            masked,
        )
    }
}
