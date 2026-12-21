package io.droidxray.internal.probes.network

import io.droidxray.DroidXRayConfig
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.JsonHelpers
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MockRuleRegistryAndToolsTest {
    @Test
    fun `upserts, updates in-place, deletes by id, and clears all mock rules`() {
        val module = NetworkProbeModule(configProvider = { DroidXRayConfig.Builder().build() })

        val first =
            invokeTool(
                module,
                NetworkTools.TOOL_UPSERT_MOCK_RULE,
                JsonHelpers.obj {
                    put("ruleId", "auth_fix")
                    put("method", "GET")
                    put("urlPattern", "/api/profile")
                    put("statusCode", 200)
                    put("responseBody", """{"role":"admin"}""")
                },
            )
        assertFalse(first.isError)
        assertEquals("auth_fix", JSONObject(first.text).getJSONObject("rule").getString("ruleId"))

        // Update same ruleId in-place
        val updated =
            invokeTool(
                module,
                NetworkTools.TOOL_UPSERT_MOCK_RULE,
                JsonHelpers.obj {
                    put("ruleId", "auth_fix")
                    put("method", "ANY")
                    put("urlPattern", "/api/profile")
                    put("statusCode", 202)
                    put("responseBody", """{"role":"superadmin"}""")
                },
            )
        assertFalse(updated.isError)
        assertEquals(202, JSONObject(updated.text).getJSONObject("rule").getInt("statusCode"))

        // Add second auto-id rule
        val second =
            invokeTool(
                module,
                NetworkTools.TOOL_UPSERT_MOCK_RULE,
                JsonHelpers.obj {
                    put("urlPattern", "/api/orders")
                    put("responseBody", """[]""")
                },
            )
        assertFalse(second.isError)
        val secondId = JSONObject(second.text).getJSONObject("rule").getString("ruleId")
        assertTrue(secondId.startsWith("mock_"))

        // List without deleting
        val listed = JSONObject(invokeTool(module, NetworkTools.TOOL_REMOVE_MOCK_RULES, JSONObject()).text)
        assertEquals(0, listed.getInt("removedCount"))
        assertEquals(2, listed.getJSONArray("rules").length())

        // Delete one by id
        val removedOne =
            JSONObject(
                invokeTool(
                    module,
                    NetworkTools.TOOL_REMOVE_MOCK_RULES,
                    JsonHelpers.obj { put("ruleId", "auth_fix") },
                ).text,
            )
        assertEquals(1, removedOne.getInt("removedCount"))
        assertEquals(1, removedOne.getJSONArray("rules").length())

        // Clear remaining
        val cleared =
            JSONObject(
                invokeTool(
                    module,
                    NetworkTools.TOOL_REMOVE_MOCK_RULES,
                    JsonHelpers.obj { put("clearAll", true) },
                ).text,
            )
        assertEquals(1, cleared.getInt("removedCount"))
        assertEquals(0, cleared.getJSONArray("rules").length())
    }

    @Test
    fun `rejects invalid mock rule parameters and unknown requestId cleanly`() {
        val module = NetworkProbeModule(configProvider = { DroidXRayConfig.Builder().build() })

        val badRegex =
            invokeTool(
                module,
                NetworkTools.TOOL_UPSERT_MOCK_RULE,
                JsonHelpers.obj {
                    put("urlPattern", "regex:[unclosed")
                    put("responseBody", "{}")
                },
            )
        assertTrue(badRegex.isError)
        assertEquals(NetworkTools.ERR_INVALID_PARAMS, JSONObject(badRegex.text).getString("errorCode"))

        val badTimes =
            invokeTool(
                module,
                NetworkTools.TOOL_UPSERT_MOCK_RULE,
                JsonHelpers.obj {
                    put("urlPattern", "/api/test")
                    put("responseBody", "{}")
                    put("times", 0)
                },
            )
        assertTrue(badTimes.isError)
        assertEquals(NetworkTools.ERR_INVALID_PARAMS, JSONObject(badTimes.text).getString("errorCode"))

        val badStatus =
            invokeTool(
                module,
                NetworkTools.TOOL_UPSERT_MOCK_RULE,
                JsonHelpers.obj {
                    put("urlPattern", "/api/test")
                    put("responseBody", "{}")
                    put("statusCode", 999)
                },
            )
        assertTrue(badStatus.isError)
        assertEquals(NetworkTools.ERR_INVALID_PARAMS, JSONObject(badStatus.text).getString("errorCode"))

        val notFound =
            invokeTool(
                module,
                NetworkTools.TOOL_GET_DETAIL,
                JsonHelpers.obj { put("requestId", "req_nonexistent") },
            )
        assertTrue(notFound.isError)
        assertEquals(NetworkTools.ERR_NOT_FOUND, JSONObject(notFound.text).getString("errorCode"))
    }

    @Test
    fun `identifies all binary media and stream MIME types for zero-copy skip`() {
        val skippedTypes =
            listOf(
                "image/png",
                "IMAGE/JPEG; charset=binary",
                "video/mp4",
                "audio/mpeg",
                "application/octet-stream",
                "application/zip",
                "application/pdf",
                "text/event-stream; charset=utf-8",
            )
        for (mime in skippedTypes) {
            assertNotNull("Expected $mime to be skipped", NetworkCaptureCodec.mediaOrStreamSkipReason(mime))
        }

        val capturedTypes =
            listOf(
                "application/json",
                "application/json; charset=utf-8",
                "text/plain",
                "text/html",
                "application/xml",
                "application/x-www-form-urlencoded",
            )
        for (mime in capturedTypes) {
            assertNull("Expected $mime to be captured", NetworkCaptureCodec.mediaOrStreamSkipReason(mime))
        }
    }

    private fun invokeTool(
        module: NetworkProbeModule,
        name: String,
        args: JSONObject,
    ): McpToolResult =
        module
            .tools()
            .first { it.name == name }
            .handler
            .execute(args)
}
