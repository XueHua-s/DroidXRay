package io.droidxray.internal.probes.network

import io.droidxray.DroidXRayConfig
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.optBooleanOrNull
import io.droidxray.internal.util.optIntInRange
import io.droidxray.internal.util.optIntOrNull
import io.droidxray.internal.util.optObjectOrNull
import io.droidxray.internal.util.optStringOrNull
import org.json.JSONObject

/**
 * MCP tool definitions and execution handlers for Domain 2 (Network Capture & Live Mock).
 *
 * Implements the 4 frozen V1 tools (`network_list_recent`, `network_get_detail`,
 * `network_upsert_mock_rule`, `network_remove_mock_rules`) with zero `okhttp3.*` imports.
 */
internal class NetworkTools(
    private val configProvider: () -> DroidXRayConfig,
    private val buffer: NetworkRingBuffer,
    private val mockRegistry: MockRuleRegistry,
    private val okHttpPresentCheck: () -> Boolean,
) {
    internal fun createTools(): List<McpTool> =
        listOf(
            buildListRecentTool(),
            buildGetDetailTool(),
            buildUpsertMockRuleTool(),
            buildRemoveMockRulesTool(),
        )

    private fun buildListRecentTool(): McpTool =
        McpTool(
            name = TOOL_LIST_RECENT,
            description =
                "List recent captured HTTP request summaries in reverse chronological order " +
                    "(bodies omitted to conserve context). Requires DroidXRayOkHttp.interceptor().",
            inputSchema =
                JsonHelpers.obj {
                    put("type", "object")
                    putObject("properties") {
                        putObject("urlContains") {
                            put("type", "string")
                            put("description", "Case-insensitive URL substring filter.")
                        }
                        putObject("method") {
                            put("type", "string")
                            put("enum", JsonHelpers.stringArray(LIST_FILTER_METHODS))
                            put("description", "Optional HTTP verb filter.")
                        }
                        putObject("statusCode") {
                            put("type", "integer")
                            put("description", "Exact HTTP status code filter.")
                        }
                        putObject("onlyErrors") {
                            put("type", "boolean")
                            put("default", false)
                            put("description", "When true, returns only HTTP status >= 400 or IO errors.")
                        }
                        putObject("limit") {
                            put("type", "integer")
                            put("default", NetworkRingBuffer.DEFAULT_LIST_LIMIT)
                            put("minimum", 1)
                            put("maximum", NetworkRingBuffer.MAX_LIST_LIMIT)
                        }
                    }
                    put("additionalProperties", false)
                },
            annotations = McpToolAnnotations.READ_ONLY,
            handler = ::handleListRecent,
        )

    private fun buildGetDetailTool(): McpTool =
        McpTool(
            name = TOOL_GET_DETAIL,
            description =
                "Read full masked request/response headers, timing, and paginated body slice for " +
                    "a captured HTTP transaction by requestId.",
            inputSchema =
                JsonHelpers.obj {
                    put("type", "object")
                    putObject("properties") {
                        putObject("requestId") {
                            put("type", "string")
                            put("description", "Transaction requestId from network_list_recent.")
                        }
                        putObject("bodyOffset") {
                            put("type", "integer")
                            put("default", 0)
                            put("minimum", 0)
                            put("description", "Character offset into captured responseBody for pagination.")
                        }
                        putObject("maxBodyLength") {
                            put("type", "integer")
                            put("default", NetworkDetailFormatter.DEFAULT_MAX_BODY_LENGTH)
                            put("minimum", 1)
                            put("maximum", NetworkDetailFormatter.MAX_BODY_LENGTH_CEILING)
                        }
                    }
                    put("required", JsonHelpers.stringArray(listOf("requestId")))
                    put("additionalProperties", false)
                },
            annotations = McpToolAnnotations.READ_ONLY,
            handler = ::handleGetDetail,
        )

    private fun buildUpsertMockRuleTool(): McpTool =
        McpTool(
            name = TOOL_UPSERT_MOCK_RULE,
            description =
                "Create or update a runtime HTTP mock rule that short-circuits matching OkHttp " +
                    "requests with a synthetic response, optional delay, and optional hit countdown.",
            inputSchema =
                JsonHelpers.obj {
                    put("type", "object")
                    putObject("properties") {
                        putObject("ruleId") {
                            put("type", "string")
                            put("description", "Optional rule ID; updates existing rule or auto-generates.")
                        }
                        putObject("method") {
                            put("type", "string")
                            put("enum", JsonHelpers.stringArray(MockRuleRegistry.ALLOWED_METHODS))
                            put("default", MockRuleRegistry.METHOD_ANY)
                        }
                        putObject("urlPattern") {
                            put("type", "string")
                            put("description", "URL substring or regex pattern prefixed with 'regex:'.")
                        }
                        putObject("statusCode") {
                            put("type", "integer")
                            put("default", MockRuleRegistry.DEFAULT_STATUS_CODE)
                            put("minimum", MockRuleRegistry.MIN_STATUS_CODE)
                            put("maximum", MockRuleRegistry.MAX_STATUS_CODE)
                        }
                        putObject("responseHeaders") {
                            put("type", "object")
                            putObject("additionalProperties") {
                                put("type", "string")
                            }
                        }
                        putObject("responseBody") {
                            put("type", "string")
                            put("description", "Synthetic response payload text.")
                        }
                        putObject("delayMs") {
                            put("type", "integer")
                            put("default", 0)
                            put("minimum", 0)
                            put("maximum", MockRuleRegistry.MAX_DELAY_MS)
                        }
                        putObject("times") {
                            put("type", "integer")
                            put("default", MockRuleRegistry.UNLIMITED_TIMES)
                            put("description", "-1 for unlimited hits, or >= 1 for countdown auto-removal.")
                        }
                    }
                    put("required", JsonHelpers.stringArray(listOf("urlPattern", "responseBody")))
                    put("additionalProperties", false)
                },
            annotations = McpToolAnnotations.MUTATING,
            handler = ::handleUpsertMockRule,
        )

    private fun buildRemoveMockRulesTool(): McpTool =
        McpTool(
            name = TOOL_REMOVE_MOCK_RULES,
            description =
                "List active runtime HTTP mock rules, delete a specific rule by ruleId, or clear " +
                    "all mock rules when clearAll=true.",
            inputSchema =
                JsonHelpers.obj {
                    put("type", "object")
                    putObject("properties") {
                        putObject("ruleId") {
                            put("type", "string")
                            put("description", "Optional ruleId to remove.")
                        }
                        putObject("clearAll") {
                            put("type", "boolean")
                            put("default", false)
                            put("description", "When true, removes every active mock rule.")
                        }
                    }
                    put("additionalProperties", false)
                },
            annotations = McpToolAnnotations.MUTATING,
            handler = ::handleRemoveMockRules,
        )

    private fun handleListRecent(arguments: JSONObject): McpToolResult {
        if (!okHttpPresentCheck()) {
            val unavailable =
                JsonHelpers.obj {
                    put("available", false)
                    put("reason", REASON_OKHTTP_MISSING)
                    put("totalBuffered", 0)
                    put("bufferBytesUsed", 0)
                    put("bufferBytesMax", buffer.maxTotalBytes)
                    put("activeMockCount", 0)
                    putArray("records") {}
                }
            return McpToolResult.success(unavailable)
        }

        val urlContains = arguments.optStringOrNull("urlContains")
        val method = arguments.optStringOrNull("method")
        val statusCode = arguments.optIntOrNull("statusCode")
        val onlyErrors = arguments.optBooleanOrNull("onlyErrors") ?: false
        val limit =
            arguments.optIntInRange(
                key = "limit",
                default = NetworkRingBuffer.DEFAULT_LIST_LIMIT,
                min = 1,
                max = NetworkRingBuffer.MAX_LIST_LIMIT,
            )

        val stats = buffer.stats()
        val matched = buffer.listRecent(urlContains, method, statusCode, onlyErrors, limit)
        val payload =
            JsonHelpers.obj {
                put("available", true)
                put("totalBuffered", stats.totalBuffered)
                put("bufferBytesUsed", stats.bufferBytesUsed)
                put("bufferBytesMax", stats.bufferBytesMax)
                put("activeMockCount", mockRegistry.activeCount())
                putArray("records") {
                    for (tx in matched) {
                        add(tx.toSummaryJson())
                    }
                }
            }
        return McpToolResult.success(payload)
    }

    private fun handleGetDetail(arguments: JSONObject): McpToolResult {
        if (!okHttpPresentCheck()) {
            return unavailableError()
        }
        val requestId =
            arguments.optStringOrNull("requestId")?.trim()?.takeIf { it.isNotEmpty() }
                ?: return McpToolResult.error(ERR_INVALID_PARAMS, "Missing required string parameter 'requestId'")
        val tx =
            buffer.findById(requestId)
                ?: return McpToolResult.error(ERR_NOT_FOUND, "No network transaction found for requestId '$requestId'")

        val bodyOffset = (arguments.optIntOrNull("bodyOffset") ?: 0).coerceAtLeast(0)
        val maxBodyLength =
            arguments.optIntInRange(
                key = "maxBodyLength",
                default = NetworkDetailFormatter.DEFAULT_MAX_BODY_LENGTH,
                min = 1,
                max = NetworkDetailFormatter.MAX_BODY_LENGTH_CEILING,
            )
        val maxMcpBytes = configProvider().maxMcpResponseBytes
        val slice = NetworkDetailFormatter.format(tx, bodyOffset, maxBodyLength, maxMcpBytes)
        return McpToolResult(
            text = slice.json.toString(),
            isError = false,
            nextCursor = slice.nextBodyOffset?.toString(),
            cursorFieldName = "nextBodyOffset",
        )
    }

    private fun handleUpsertMockRule(arguments: JSONObject): McpToolResult {
        if (!okHttpPresentCheck()) {
            return unavailableError()
        }
        val urlPattern =
            arguments.optStringOrNull("urlPattern")?.takeIf { it.isNotEmpty() }
                ?: return McpToolResult.error(ERR_INVALID_PARAMS, "Missing required string parameter 'urlPattern'")
        val responseBody =
            arguments.optStringOrNull("responseBody")
                ?: return McpToolResult.error(ERR_INVALID_PARAMS, "Missing required string parameter 'responseBody'")

        val parsedHeaders =
            parseStringMap(arguments.optObjectOrNull("responseHeaders"))
                ?: return McpToolResult.error(
                    ERR_INVALID_PARAMS,
                    "Parameter 'responseHeaders' must map header names to string values",
                )

        val spec =
            MockRuleSpec(
                ruleId = arguments.optStringOrNull("ruleId"),
                method = arguments.optStringOrNull("method") ?: MockRuleRegistry.METHOD_ANY,
                urlPattern = urlPattern,
                statusCode = arguments.optIntOrNull("statusCode") ?: MockRuleRegistry.DEFAULT_STATUS_CODE,
                responseHeaders = parsedHeaders,
                responseBody = responseBody,
                delayMs = arguments.optIntOrNull("delayMs") ?: 0,
                times = arguments.optIntOrNull("times") ?: MockRuleRegistry.UNLIMITED_TIMES,
            )

        return try {
            val rule = mockRegistry.upsert(spec)
            McpToolResult.success(
                JsonHelpers.obj {
                    put("rule", rule.toJson())
                },
            )
        } catch (iae: IllegalArgumentException) {
            McpToolResult.error(ERR_INVALID_PARAMS, iae.message ?: "Invalid mock rule parameters")
        }
    }

    private fun handleRemoveMockRules(arguments: JSONObject): McpToolResult {
        if (!okHttpPresentCheck()) {
            return unavailableError()
        }
        val ruleId = arguments.optStringOrNull("ruleId")
        val clearAll = arguments.optBooleanOrNull("clearAll") ?: false
        val result = mockRegistry.removeOrList(ruleId = ruleId, clearAll = clearAll)
        val payload =
            JsonHelpers.obj {
                put("removedCount", result.removedCount)
                putArray("rules") {
                    for (rule in result.rules) {
                        add(rule.toJson())
                    }
                }
            }
        return McpToolResult.success(payload)
    }

    private fun parseStringMap(obj: JSONObject?): Map<String, String>? {
        if (obj == null) {
            return emptyMap()
        }
        val map = LinkedHashMap<String, String>(obj.length())
        val keys = obj.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            val value = obj.opt(key) as? String ?: return null
            map[key] = value
        }
        return map
    }

    private fun unavailableError(): McpToolResult = McpToolResult.error(ERR_PROBE_UNAVAILABLE, MSG_OKHTTP_UNAVAILABLE)

    internal companion object {
        internal const val TOOL_LIST_RECENT: String = "network_list_recent"
        internal const val TOOL_GET_DETAIL: String = "network_get_detail"
        internal const val TOOL_UPSERT_MOCK_RULE: String = "network_upsert_mock_rule"
        internal const val TOOL_REMOVE_MOCK_RULES: String = "network_remove_mock_rules"

        internal const val ERR_PROBE_UNAVAILABLE: String = "ERR_PROBE_UNAVAILABLE"
        internal const val ERR_INVALID_PARAMS: String = "ERR_INVALID_PARAMS"
        internal const val ERR_NOT_FOUND: String = "ERR_NOT_FOUND"

        internal const val REASON_OKHTTP_MISSING: String = "OkHttp not found on classpath"
        internal const val MSG_OKHTTP_UNAVAILABLE: String = "OkHttp is not present in host app"

        private val LIST_FILTER_METHODS: List<String> = listOf("GET", "POST", "PUT", "DELETE", "PATCH")
    }
}
