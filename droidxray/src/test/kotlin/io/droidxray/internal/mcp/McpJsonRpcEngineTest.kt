package io.droidxray.internal.mcp

import io.droidxray.internal.util.JsonHelpers
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class McpJsonRpcEngineTest {
    @Test
    fun `handles initialize, notifications, and tools call lifecycle`() {
        val registry = createSampleRegistry()
        val sessions = McpSessionManager()
        val engine = McpJsonRpcEngine(registry, sessions, McpOutputGuard())

        val initOutcome =
            engine.handle(
                """{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26"}}""",
                sessionId = null,
            ) as JsonRpcDispatchOutcome.JsonResponse
        assertNotNull(initOutcome.issuedSessionId)
        val initJson = JSONObject(initOutcome.bodyJson)
        val initResult = initJson.getJSONObject("result")
        assertEquals("2025-03-26", initResult.getString("protocolVersion"))
        assertTrue(
            initResult
                .getJSONObject("capabilities")
                .getJSONObject("tools")
                .getBoolean("listChanged"),
        )
        val instructions = initResult.optString("instructions", "")
        assertTrue("Expected non-blank MCP initialize instructions", instructions.isNotBlank())
        assertTrue(
            "Expected concise instructions (~400-700 chars), got ${instructions.length}",
            instructions.length in 400..700,
        )

        val notifOutcome =
            engine.handle(
                """{"jsonrpc":"2.0","method":"notifications/initialized"}""",
                sessionId = initOutcome.issuedSessionId,
            )
        assertEquals(JsonRpcDispatchOutcome.Accepted, notifOutcome)
        assertTrue(sessions.getSession(initOutcome.issuedSessionId)!!.initialized.get())

        val callPayload =
            """{"jsonrpc":"2.0","id":"req-2","method":"tools/call",""" +
                """"params":{"name":"app_get_overview","arguments":{"suffix":"v1"}}}"""
        val callOutcome =
            engine.handle(
                callPayload,
                sessionId = initOutcome.issuedSessionId,
            ) as JsonRpcDispatchOutcome.JsonResponse
        val callResult = JSONObject(callOutcome.bodyJson).getJSONObject("result")
        assertFalse(callResult.getBoolean("isError"))
        val text = callResult.getJSONArray("content").getJSONObject(0).getString("text")
        assertEquals("ok:v1", JSONObject(text).getString("status"))
    }

    @Test
    fun `isolates optional probe linkage errors and returns spec-correct JSON-RPC error codes`() {
        val engine = McpJsonRpcEngine(createSampleRegistry(), McpSessionManager(), McpOutputGuard())

        val unavailOutcome =
            engine.handle(
                """{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"missing_probe_tool"}}""",
                sessionId = null,
            ) as JsonRpcDispatchOutcome.JsonResponse
        val unavailResult = JSONObject(unavailOutcome.bodyJson).getJSONObject("result")
        assertTrue(unavailResult.getBoolean("isError"))
        val unavailText = unavailResult.getJSONArray("content").getJSONObject(0).getString("text")
        assertEquals("UNAVAILABLE", JSONObject(unavailText).getString("errorCode"))

        assertErrorCode(engine.handle("{not-json", null), McpJsonRpcEngine.CODE_PARSE_ERROR)
        assertErrorCode(
            engine.handle("""{"jsonrpc":"1.0","id":1,"method":"ping"}""", null),
            McpJsonRpcEngine.CODE_INVALID_REQUEST,
        )
        assertErrorCode(
            engine.handle("""{"jsonrpc":"2.0","id":1,"method":"unknown/op"}""", null),
            McpJsonRpcEngine.CODE_METHOD_NOT_FOUND,
        )
        assertErrorCode(
            engine.handle(
                """{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"no_such_tool"}}""",
                null,
            ),
            McpJsonRpcEngine.CODE_INVALID_PARAMS,
        )
    }

    private fun createSampleRegistry(): McpToolRegistry {
        val registry = McpToolRegistry()
        registry.registerBuiltIn(
            McpTool(
                name = "app_get_overview",
                description = "App overview",
                inputSchema = McpTool.emptyObjectSchema(),
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { args ->
                    val suffix = args.optString("suffix", "default")
                    McpToolResult.success(JsonHelpers.obj { put("status", "ok:$suffix") })
                },
            ),
        )
        registry.registerBuiltIn(
            McpTool(
                name = "missing_probe_tool",
                description = "Simulates missing optional dependency",
                inputSchema = McpTool.emptyObjectSchema(),
                handler = { throw NoClassDefFoundError("com/tencent/mmkv/MMKV") },
            ),
        )
        return registry
    }

    @Test
    fun `handles JSON-RPC batch requests and notification-only batches`() {
        val engine = McpJsonRpcEngine(McpToolRegistry(), McpSessionManager(), McpOutputGuard())

        val notifBatch =
            engine.handle(
                """[{"jsonrpc":"2.0","method":"notifications/initialized"}]""",
                sessionId = null,
            )
        assertEquals(JsonRpcDispatchOutcome.Accepted, notifBatch)

        val mixedBatchPayload =
            """[{"jsonrpc":"2.0","id":1,"method":"ping"},""" +
                """{"jsonrpc":"2.0","method":"notifications/initialized"},""" +
                """{"jsonrpc":"2.0","id":2,"method":"tools/list"}]"""
        val mixedBatch =
            engine.handle(
                mixedBatchPayload,
                sessionId = null,
            ) as JsonRpcDispatchOutcome.JsonResponse
        val replies = JSONArray(mixedBatch.bodyJson)
        assertEquals(2, replies.length())
        assertEquals(1, replies.getJSONObject(0).getInt("id"))
        assertEquals(2, replies.getJSONObject(1).getInt("id"))
    }

    @Test
    fun `initialize exposes workflow instructions covering core debugging tools`() {
        val engine = McpJsonRpcEngine(McpToolRegistry(), McpSessionManager(), McpOutputGuard())

        val outcome =
            engine.handle(
                """{"jsonrpc":"2.0","id":10,"method":"initialize","params":{"protocolVersion":"2025-03-26"}}""",
                sessionId = null,
            ) as JsonRpcDispatchOutcome.JsonResponse
        val result = JSONObject(outcome.bodyJson).getJSONObject("result")
        val serverInfo = result.getJSONObject("serverInfo")
        assertEquals(McpJsonRpcEngine.DEFAULT_SERVER_NAME, serverInfo.getString("name"))
        assertEquals(McpJsonRpcEngine.DEFAULT_SERVER_VERSION, serverInfo.getString("version"))

        val instructions = result.getString("instructions")
        assertEquals(McpJsonRpcEngine.DEFAULT_SERVER_INSTRUCTIONS, instructions)
        val expectedToolMentions =
            listOf(
                "app_get_overview",
                "network_list_recent",
                "network_get_detail",
                "network_upsert_mock_rule",
                "logs_query_recent",
                "db_inspect_schema",
                "db_execute_query",
                "db_execute_mutation",
                "kv_list_stores_and_keys",
                "kv_mutate_entry",
                "ui_dump_hierarchy",
            )
        for (toolName in expectedToolMentions) {
            assertTrue("Expected instructions to mention '$toolName'", instructions.contains(toolName))
        }
    }

    private fun assertErrorCode(
        outcome: JsonRpcDispatchOutcome,
        expectedCode: Int,
    ) {
        val response = outcome as JsonRpcDispatchOutcome.JsonResponse
        val json = JSONObject(response.bodyJson)
        assertEquals(expectedCode, json.getJSONObject("error").getInt("code"))
    }
}
