package io.droidmcp.internal.probes.logcat

import io.droidmcp.internal.mcp.McpTool
import io.droidmcp.internal.mcp.McpToolAnnotations
import io.droidmcp.internal.mcp.McpToolResult
import io.droidmcp.internal.util.JsonHelpers
import io.droidmcp.internal.util.optBooleanOrNull
import io.droidmcp.internal.util.optIntOrNull
import io.droidmcp.internal.util.optStringOrNull
import org.json.JSONArray
import org.json.JSONObject

/**
 * Factory and execution logic for the `logs_query_recent` MCP tool (docs/06 §2).
 *
 * Queries the single-PID [LogRingBuffer] and prepends the latest persisted [CrashSnapshot]
 * when `includeLastCrash` is enabled.
 */
internal class LogsQueryRecentTool(
    private val ringBuffer: LogRingBuffer,
    private val crashSnapshotStore: CrashSnapshotStore,
    private val pidProvider: () -> Int,
) {
    fun toMcpTool(): McpTool =
        McpTool(
            name = TOOL_NAME,
            description = TOOL_DESCRIPTION,
            inputSchema = buildInputSchema(),
            annotations = McpToolAnnotations.READ_ONLY,
            handler = { arguments -> execute(arguments) },
        )

    internal fun execute(arguments: JSONObject): McpToolResult {
        val parsed = parseArguments(arguments)
        val error = parsed.error
        if (error != null) {
            return error
        }
        val query = parsed.query!!

        val queryResult =
            ringBuffer.query(
                minLevel = query.minLevel,
                tagContains = query.tagContains,
                messageContains = query.messageContains,
                limit = query.limit,
            )

        val lastCrash = if (query.includeLastCrash) crashSnapshotStore.readLastCrash() else null
        val entriesJson = JSONArray()
        for (entry in queryResult.entries) {
            entriesJson.put(entry.toJson())
        }

        val payload =
            JsonHelpers.obj {
                if (query.includeLastCrash) {
                    put("hasLastCrash", lastCrash != null)
                    put("lastCrash", lastCrash?.toJson())
                }
                put("pid", pidProvider())
                put("minLevel", query.minLevel.code)
                put("bufferedCount", queryResult.bufferedCount)
                put("matchedCount", queryResult.matchedCount)
                put("returnedCount", queryResult.entries.size)
                put("entries", entriesJson)
            }
        return McpToolResult.success(payload)
    }

    private fun parseArguments(arguments: JSONObject): ParsedArgs {
        val rawMinLevel = arguments.optStringOrNull("minLevel") ?: DEFAULT_MIN_LEVEL
        val minLevel =
            LogLevel.fromQueryParam(rawMinLevel)
                ?: return ParsedArgs(
                    error =
                        McpToolResult.error(
                            code = ERR_INVALID_ARGUMENT,
                            message = "Invalid minLevel '$rawMinLevel'. Expected one of: V, D, I, W, E.",
                        ),
                )

        val limit = parseLimitOrError(arguments)
        if (limit.error != null) {
            return ParsedArgs(error = limit.error)
        }

        val tagContains = arguments.optStringOrNull("tagContains")?.takeIf { it.isNotEmpty() }
        val messageContains = arguments.optStringOrNull("messageContains")?.takeIf { it.isNotEmpty() }
        val includeLastCrash = arguments.optBooleanOrNull("includeLastCrash") ?: true

        return ParsedArgs(
            query =
                QueryParams(
                    minLevel = minLevel,
                    tagContains = tagContains,
                    messageContains = messageContains,
                    includeLastCrash = includeLastCrash,
                    limit = limit.value,
                ),
        )
    }

    private fun parseLimitOrError(arguments: JSONObject): LimitParseResult {
        if (!arguments.has("limit") || arguments.isNull("limit")) {
            return LimitParseResult(value = LogRingBuffer.DEFAULT_QUERY_LIMIT)
        }
        val parsed = arguments.optIntOrNull("limit")
        if (parsed == null || parsed !in 1..LogRingBuffer.MAX_QUERY_LIMIT) {
            return LimitParseResult(
                value = LogRingBuffer.DEFAULT_QUERY_LIMIT,
                error =
                    McpToolResult.error(
                        code = ERR_INVALID_ARGUMENT,
                        message = "limit must be an integer between 1 and ${LogRingBuffer.MAX_QUERY_LIMIT}.",
                    ),
            )
        }
        return LimitParseResult(value = parsed)
    }

    private data class QueryParams(
        val minLevel: LogLevel,
        val tagContains: String?,
        val messageContains: String?,
        val includeLastCrash: Boolean,
        val limit: Int,
    )

    private data class ParsedArgs(
        val query: QueryParams? = null,
        val error: McpToolResult? = null,
    )

    private data class LimitParseResult(
        val value: Int,
        val error: McpToolResult? = null,
    )

    companion object {
        const val TOOL_NAME: String = "logs_query_recent"
        const val TOOL_DESCRIPTION: String =
            "Query recent single-PID Logcat entries from the in-process ring buffer and optionally " +
                "include the latest persisted uncaught crash stack trace."
        const val DEFAULT_MIN_LEVEL: String = "W"
        private const val ERR_INVALID_ARGUMENT: String = "ERR_INVALID_ARGUMENT"

        internal fun buildInputSchema(): JSONObject =
            JsonHelpers.obj {
                put("type", "object")
                putObject("properties") {
                    putObject("minLevel") {
                        put("type", "string")
                        put("enum", JsonHelpers.stringArray(listOf("V", "D", "I", "W", "E")))
                        put("default", DEFAULT_MIN_LEVEL)
                    }
                    putObject("tagContains") {
                        put("type", "string")
                    }
                    putObject("messageContains") {
                        put("type", "string")
                    }
                    putObject("includeLastCrash") {
                        put("type", "boolean")
                        put("default", true)
                    }
                    putObject("limit") {
                        put("type", "integer")
                        put("minimum", 1)
                        put("maximum", LogRingBuffer.MAX_QUERY_LIMIT)
                        put("default", LogRingBuffer.DEFAULT_QUERY_LIMIT)
                    }
                }
            }
    }
}
