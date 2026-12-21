package io.droidxray.internal.server

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

class HttpWireCodecTest {
    @Test
    fun `parses chunked transfer encoding and URL query parameters`() {
        val raw =
            buildString {
                append("POST /mcp?foo=bar%20baz&n=1 HTTP/1.1\r\n")
                append("Host: 127.0.0.1:18080\r\n")
                append("Transfer-Encoding: chunked\r\n")
                append("Expect: 100-continue\r\n")
                append("\r\n")
                append("5\r\nhello\r\n")
                append("6\r\n world\r\n")
                append("0\r\n\r\n")
            }

        val out = ByteArrayOutputStream()
        val request = HttpWireCodec.readRequest(ByteArrayInputStream(raw.toByteArray(Charsets.UTF_8)), out)
        assertNotNull(request)
        assertEquals("POST", request!!.method)
        assertEquals("/mcp", request.path)
        assertEquals("bar baz", request.queryParams["foo"])
        assertEquals("1", request.queryParams["n"])
        assertEquals("hello world", request.bodyAsUtf8())
        assertTrue(String(out.toByteArray(), Charsets.US_ASCII).startsWith("HTTP/1.1 100 Continue"))
    }

    @Test
    fun `rejects oversized Content-Length including above Int MAX_VALUE with 413 before 100-continue`() {
        for (contentLength in listOf("1000", "5000000000", "99999999999999999999999")) {
            val raw =
                "POST /mcp HTTP/1.1\r\n" +
                    "Host: localhost\r\n" +
                    "Expect: 100-continue\r\n" +
                    "Content-Length: $contentLength\r\n\r\n"
            val out = ByteArrayOutputStream()
            try {
                HttpWireCodec.readRequest(
                    ByteArrayInputStream(raw.toByteArray(Charsets.UTF_8)),
                    out,
                    maxBodyBytes = 100,
                )
                fail("Expected HttpProtocolException 413 for Content-Length=$contentLength")
            } catch (expected: HttpProtocolException) {
                assertEquals(413, expected.statusCode)
                assertEquals("Must not emit 100 Continue on oversized request", 0, out.size())
            }
        }
    }

    @Test
    fun `rejects chunked Int overflow and Long overflow sizes with 413 without allocating`() {
        for (secondChunkHex in listOf("7fffffff", "ffffffffffffffff", "ffffffffffffffffffff")) {
            val raw =
                "POST /mcp HTTP/1.1\r\n" +
                    "Host: 127.0.0.1:18080\r\n" +
                    "Transfer-Encoding: chunked\r\n\r\n" +
                    "5\r\nhello\r\n" +
                    "$secondChunkHex\r\n"
            try {
                HttpWireCodec.readRequest(
                    ByteArrayInputStream(raw.toByteArray(Charsets.UTF_8)),
                    ByteArrayOutputStream(),
                    maxBodyBytes = 1024,
                )
                fail("Expected HttpProtocolException 413 for chunk size 0x$secondChunkHex")
            } catch (expected: HttpProtocolException) {
                assertEquals(413, expected.statusCode)
            }
        }
    }
}
