package io.droidxray.internal.mcp

import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher
import io.droidxray.internal.util.optObjectOrNull
import io.droidxray.internal.util.optStringOrNull
import org.json.JSONArray
import org.json.JSONObject

internal sealed class JsonRpcDispatchOutcome {
    internal data object Accepted : JsonRpcDispatchOutcome()

    internal data class JsonResponse(
        val bodyJson: String,
        val issuedSessionId: String? = null,
    ) : JsonRpcDispatchOutcome()
}

/**
 * Transport-agnostic MCP JSON-RPC 2.0 protocol engine supporting single and batch payloads.
 *
 * Shared by `POST /mcp` (Streamable HTTP) and `POST /api/v1/rpc` (Web Console).
 * Enforces JSON-RPC 2.0 error codes, MCP `initialize` negotiation, `202 Accepted` for
 * notifications, tool dispatch via [McpToolRegistry], and UTF-8 response caps via [McpOutputGuard].
 */
internal class McpJsonRpcEngine(
    private val registry: McpToolRegistry,
    private val sessionManager: McpSessionManager,
    private val outputGuard: McpOutputGuard,
    private val serverName: String = DEFAULT_SERVER_NAME,
    private val serverVersion: String = DEFAULT_SERVER_VERSION,
    private val serverInstructions: String = DEFAULT_SERVER_INSTRUCTIONS,
) {
    internal fun handle(
        rawBody: String,
        sessionId: String?,
        applyOutputGuard: Boolean = true,
    ): JsonRpcDispatchOutcome {
        val parsedResult = JsonHelpers.parseValue(rawBody)
        val parsed =
            parsedResult.getOrElse { err ->
                val body = errorEnvelope(JSONObject.NULL, CODE_PARSE_ERROR, "Parse error: ${err.message}").toString()
                return JsonRpcDispatchOutcome.JsonResponse(bodyJson = body)
            }

        return when (parsed) {
            is JSONObject -> handleSingle(parsed, sessionId, applyOutputGuard)
            is JSONArray -> handleBatch(parsed, sessionId, applyOutputGuard)
            else ->
                JsonRpcDispatchOutcome.JsonResponse(
                    bodyJson = errorEnvelope(JSONObject.NULL, CODE_INVALID_REQUEST, "Invalid Request").toString(),
                )
        }
    }

    private fun handleSingle(
        message: JSONObject,
        sessionId: String?,
        applyOutputGuard: Boolean,
    ): JsonRpcDispatchOutcome {
        val single = processMessage(message, sessionId, applyOutputGuard)
        return when (single) {
            is SingleMessageOutcome.NotificationHandled -> JsonRpcDispatchOutcome.Accepted
            is SingleMessageOutcome.Reply ->
                JsonRpcDispatchOutcome.JsonResponse(
                    bodyJson = single.envelope.toString(),
                    issuedSessionId = single.issuedSessionId,
                )
        }
    }

    private fun handleBatch(
        batch: JSONArray,
        sessionId: String?,
        applyOutputGuard: Boolean,
    ): JsonRpcDispatchOutcome {
        if (batch.length() == 0) {
            return JsonRpcDispatchOutcome.JsonResponse(
                bodyJson =
                    errorEnvelope(
                        JSONObject.NULL,
                        CODE_INVALID_REQUEST,
                        "Invalid Request: empty batch",
                    ).toString(),
            )
        }

        val responses = JSONArray()
        var issuedSessionId: String? = null
        for (index in 0 until batch.length()) {
            val item = batch.opt(index)
            if (item !is JSONObject) {
                responses.put(errorEnvelope(JSONObject.NULL, CODE_INVALID_REQUEST, "Invalid Request"))
                continue
            }
            when (val result = processMessage(item, sessionId, applyOutputGuard)) {
                is SingleMessageOutcome.NotificationHandled -> Unit
                is SingleMessageOutcome.Reply -> {
                    responses.put(result.envelope)
                    if (result.issuedSessionId != null) {
                        issuedSessionId = result.issuedSessionId
                    }
                }
            }
        }

        return if (responses.length() == 0) {
            JsonRpcDispatchOutcome.Accepted
        } else {
            JsonRpcDispatchOutcome.JsonResponse(
                bodyJson = responses.toString(),
                issuedSessionId = issuedSessionId,
            )
        }
    }

    private fun processMessage(
        message: JSONObject,
        sessionId: String?,
        applyOutputGuard: Boolean,
    ): SingleMessageOutcome {
        val hasId = message.has("id")
        val rawId = if (hasId) message.opt("id") else null
        val jsonrpc = message.optStringOrNull("jsonrpc")
        val method = message.optStringOrNull("method")

        if (jsonrpc != JSON_RPC_VERSION || method.isNullOrBlank()) {
            val errorId = normalizeValidIdOrNull(rawId)
            return SingleMessageOutcome.Reply(
                errorEnvelope(errorId, CODE_INVALID_REQUEST, "Invalid Request: expected jsonrpc '2.0' and method"),
            )
        }

        if (!hasId) {
            handleNotification(method, sessionId)
            return SingleMessageOutcome.NotificationHandled
        }

        if (!isValidJsonRpcId(rawId)) {
            val invalidIdError =
                errorEnvelope(
                    JSONObject.NULL,
                    CODE_INVALID_REQUEST,
                    "Invalid Request: id must be string, number, or null",
                )
            return SingleMessageOutcome.Reply(invalidIdError)
        }

        val idValue = rawId ?: JSONObject.NULL
        return when (val params = extractParams(message)) {
            is ParamsParseResult.Invalid ->
                SingleMessageOutcome.Reply(errorEnvelope(idValue, CODE_INVALID_PARAMS, params.reason))
            is ParamsParseResult.Valid ->
                dispatchRequest(idValue, method, params.value, applyOutputGuard)
        }
    }

    private fun dispatchRequest(
        idValue: Any,
        method: String,
        params: JSONObject,
        applyOutputGuard: Boolean,
    ): SingleMessageOutcome.Reply =
        when (method) {
            METHOD_INITIALIZE -> handleInitialize(idValue, params)
            METHOD_PING -> SingleMessageOutcome.Reply(resultEnvelope(idValue, JSONObject()))
            METHOD_TOOLS_LIST -> handleToolsList(idValue)
            METHOD_TOOLS_CALL -> handleToolsCall(idValue, params, applyOutputGuard)
            else ->
                SingleMessageOutcome.Reply(
                    errorEnvelope(idValue, CODE_METHOD_NOT_FOUND, "Method not found: $method"),
                )
        }

    private fun handleNotification(
        method: String,
        sessionId: String?,
    ) {
        if (method == METHOD_NOTIFICATIONS_INITIALIZED) {
            sessionManager.markInitialized(sessionId)
        }
    }

    private fun handleInitialize(
        idValue: Any,
        params: JSONObject,
    ): SingleMessageOutcome.Reply {
        val requestedVersion = params.optStringOrNull("protocolVersion")
        val negotiatedVersion = sessionManager.negotiateProtocolVersion(requestedVersion)
        val session = sessionManager.createSession(negotiatedVersion)

        val result =
            JsonHelpers.obj {
                put("protocolVersion", negotiatedVersion)
                putObject("capabilities") {
                    putObject("tools") {
                        put("listChanged", true)
                    }
                }
                putObject("serverInfo") {
                    put("name", serverName)
                    put("version", serverVersion)
                }
                if (serverInstructions.isNotBlank()) {
                    put("instructions", serverInstructions)
                }
            }
        return SingleMessageOutcome.Reply(
            envelope = resultEnvelope(idValue, result),
            issuedSessionId = session.id,
        )
    }

    private fun handleToolsList(idValue: Any): SingleMessageOutcome.Reply {
        val tools = registry.listTools()
        val result =
            JsonHelpers.obj {
                putArray("tools") {
                    for (tool in tools) {
                        add(tool.toListEntryJson())
                    }
                }
            }
        return SingleMessageOutcome.Reply(resultEnvelope(idValue, result))
    }

    private fun handleToolsCall(
        idValue: Any,
        params: JSONObject,
        applyOutputGuard: Boolean,
    ): SingleMessageOutcome.Reply {
        val toolName = params.optStringOrNull("name")
        if (toolName.isNullOrBlank()) {
            return SingleMessageOutcome.Reply(
                errorEnvelope(idValue, CODE_INVALID_PARAMS, "Missing required tool parameter 'name'"),
            )
        }

        val arguments =
            when {
                !params.has("arguments") || params.isNull("arguments") -> JSONObject()
                else ->
                    params.optObjectOrNull("arguments")
                        ?: return SingleMessageOutcome.Reply(
                            errorEnvelope(idValue, CODE_INVALID_PARAMS, "Parameter 'arguments' must be a JSON object"),
                        )
            }

        val tool =
            registry.get(toolName)
                ?: return SingleMessageOutcome.Reply(
                    errorEnvelope(idValue, CODE_INVALID_PARAMS, "Unknown tool: $toolName"),
                )

        val rawResult = executeToolSafely(tool, arguments)
        val finalResult = if (applyOutputGuard) outputGuard.guard(rawResult) else rawResult
        val callToolResult =
            JsonHelpers.obj {
                putArray("content") {
                    addObject {
                        put("type", "text")
                        put("text", finalResult.text)
                    }
                }
                put("isError", finalResult.isError)
            }
        return SingleMessageOutcome.Reply(resultEnvelope(idValue, callToolResult))
    }

    private fun executeToolSafely(
        tool: McpTool,
        arguments: JSONObject,
    ): McpToolResult {
        val execution = SafeCatcher.runIsolated { tool.handler.execute(arguments) }
        return execution.getOrElse { failure ->
            if (SafeCatcher.isUnavailableError(failure)) {
                McpToolResult.error(
                    code = "UNAVAILABLE",
                    message = "Probe dependency unavailable for tool '${tool.name}'",
                    detail = failure.message,
                )
            } else if (failure is IllegalArgumentException) {
                McpToolResult.error(
                    code = "ERR_INVALID_ARGUMENT",
                    message = failure.message ?: "Invalid arguments for tool '${tool.name}'",
                )
            } else {
                McpToolResult.error(
                    code = "ERR_TOOL_EXECUTION",
                    message = "Tool '${tool.name}' failed: ${failure.message ?: failure.javaClass.simpleName}",
                )
            }
        }
    }

    private fun extractParams(message: JSONObject): ParamsParseResult {
        if (!message.has("params") || message.isNull("params")) {
            return ParamsParseResult.Valid(JSONObject())
        }
        val obj = message.optObjectOrNull("params")
        return if (obj != null) {
            ParamsParseResult.Valid(obj)
        } else {
            ParamsParseResult.Invalid("Invalid params: expected JSON object")
        }
    }

    private fun isValidJsonRpcId(rawId: Any?): Boolean {
        val isNullId = rawId == null || rawId === JSONObject.NULL
        return isNullId || rawId is String || rawId is Number
    }

    private fun normalizeValidIdOrNull(rawId: Any?): Any {
        val isScalar = rawId is String || rawId is Number
        return if (isScalar) rawId else JSONObject.NULL
    }

    private fun resultEnvelope(
        id: Any,
        result: JSONObject,
    ): JSONObject =
        JsonHelpers.obj {
            put("jsonrpc", JSON_RPC_VERSION)
            put("id", id)
            put("result", result)
        }

    private fun errorEnvelope(
        id: Any,
        code: Int,
        message: String,
    ): JSONObject =
        JsonHelpers.obj {
            put("jsonrpc", JSON_RPC_VERSION)
            put("id", id)
            putObject("error") {
                put("code", code)
                put("message", message)
            }
        }

    private sealed class SingleMessageOutcome {
        data object NotificationHandled : SingleMessageOutcome()

        data class Reply(
            val envelope: JSONObject,
            val issuedSessionId: String? = null,
        ) : SingleMessageOutcome()
    }

    private sealed class ParamsParseResult {
        data class Valid(
            val value: JSONObject,
        ) : ParamsParseResult()

        data class Invalid(
            val reason: String,
        ) : ParamsParseResult()
    }

    internal companion object {
        const val JSON_RPC_VERSION: String = "2.0"
        const val DEFAULT_SERVER_NAME: String = "DroidXRay"
        const val DEFAULT_SERVER_VERSION: String = "0.1.2"
        const val DEFAULT_SERVER_INSTRUCTIONS: String =
            "DroidXRay in-process Android debugger. " +
                "Start with app_get_overview for foreground Activity, DB/KV stores, active probes, " +
                "and crash status. " +
                "For API/login bugs, call network_list_recent(onlyErrors=true) then " +
                "network_get_detail(requestId), and network_upsert_mock_rule to mock fixes or errors " +
                "live without rebuilding. " +
                "After a crash/restart, call logs_query_recent(includeLastCrash=true) for the fatal " +
                "stack trace and last 20 logs, plus network_list_recent(onlyErrors=true) for the " +
                "last 12 failed requests. " +
                "Use db_inspect_schema before db_execute_query/db_execute_mutation, " +
                "kv_list_stores_and_keys/kv_mutate_entry for SP/DataStore/MMKV, and " +
                "ui_dump_hierarchy for View + Compose UI."

        const val METHOD_INITIALIZE: String = "initialize"
        const val METHOD_NOTIFICATIONS_INITIALIZED: String = "notifications/initialized"
        const val METHOD_PING: String = "ping"
        const val METHOD_TOOLS_LIST: String = "tools/list"
        const val METHOD_TOOLS_CALL: String = "tools/call"

        const val CODE_PARSE_ERROR: Int = -32700
        const val CODE_INVALID_REQUEST: Int = -32600
        const val CODE_METHOD_NOT_FOUND: Int = -32601
        const val CODE_INVALID_PARAMS: Int = -32602
        const val CODE_INTERNAL_ERROR: Int = -32603

        private const val TOOLS_LIST_CHANGED_JSON: String =
            """{"jsonrpc":"2.0","method":"notifications/tools/list_changed"}"""

        internal fun toolsListChangedNotificationJson(): String = TOOLS_LIST_CHANGED_JSON
    }
}
