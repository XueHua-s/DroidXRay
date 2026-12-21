package io.droidxray.internal.probes.sqlite

import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.optArrayOrNull
import io.droidxray.internal.util.optStrictBoolean
import io.droidxray.internal.util.optStrictIntInRange
import io.droidxray.internal.util.optStringOrNull
import org.json.JSONArray
import org.json.JSONObject

internal class SqliteQueryRequest(
    val dbName: String,
    val normalizedSql: String,
    val bindArgs: List<Any?>,
    val limit: Int,
    val offset: Int,
)

internal class SqliteMutationRequest(
    val dbName: String,
    val normalizedSql: String,
    val bindArgs: List<Any?>,
    val mutationKind: SqlSecurityGuard.SqlMutationKind,
)

/**
 * MCP wire contract for Domain 3 (`db_inspect_schema`, `db_execute_query`, `db_execute_mutation`).
 *
 * Owns tool JSON Schemas, strict parameter decoding, and [SqlSecurityGuard] enforcement together
 * so wire parameter changes stay localized to one module and [SqliteProbeModule] only ever
 * receives validated, guard-checked SQL requests.
 */
internal object SqliteToolContract {
    internal const val TOOL_INSPECT_SCHEMA: String = "db_inspect_schema"
    internal const val TOOL_EXECUTE_QUERY: String = "db_execute_query"
    internal const val TOOL_EXECUTE_MUTATION: String = "db_execute_mutation"

    internal const val DEFAULT_QUERY_LIMIT: Int = 50
    internal const val MAX_QUERY_LIMIT: Int = 200

    internal const val ERR_INVALID_ARGUMENT: String = "ERR_INVALID_ARGUMENT"

    private val NULL_BIND_SENTINEL: Any = Any()

    private const val DESC_INSPECT_SCHEMA: String =
        "List all discovered and registered SQLite/Room databases, or inspect tables, views, " +
            "columns, primary keys, and indexes for a specific dbName."

    private const val DESC_EXECUTE_QUERY: String =
        "Execute a safe read-only SQL query (single-statement SELECT, EXPLAIN, or whitelisted " +
            "read-only PRAGMA) against a SQLite/Room database with pagination."

    private const val DESC_EXECUTE_MUTATION: String =
        "Execute a parameterized INSERT, UPDATE, or DELETE statement inside a transaction and " +
            "return affectedRows. Blocks UPDATE/DELETE without a top-level WHERE unless overridden."

    internal fun createTools(
        onInspectSchema: (dbName: String?) -> McpToolResult,
        onExecuteQuery: (SqliteQueryRequest) -> McpToolResult,
        onExecuteMutation: (SqliteMutationRequest) -> McpToolResult,
    ): List<McpTool> =
        listOf(
            McpTool(
                name = TOOL_INSPECT_SCHEMA,
                description = DESC_INSPECT_SCHEMA,
                inputSchema = buildInspectSchemaInputSchema(),
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { args ->
                    val dbName = args.optStringOrNull("dbName")?.trim()?.takeIf { it.isNotEmpty() }
                    onInspectSchema(dbName)
                },
            ),
            McpTool(
                name = TOOL_EXECUTE_QUERY,
                description = DESC_EXECUTE_QUERY,
                inputSchema = buildExecuteQueryInputSchema(),
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { args ->
                    val parsed = parseQueryRequest(args)
                    parsed.error ?: onExecuteQuery(requireNotNull(parsed.request))
                },
            ),
            McpTool(
                name = TOOL_EXECUTE_MUTATION,
                description = DESC_EXECUTE_MUTATION,
                inputSchema = buildExecuteMutationInputSchema(),
                annotations = McpToolAnnotations.MUTATING,
                handler = { args ->
                    val parsed = parseMutationRequest(args)
                    parsed.error ?: onExecuteMutation(requireNotNull(parsed.request))
                },
            ),
        )

    private fun parseQueryRequest(arguments: JSONObject): ParsedResult<SqliteQueryRequest> {
        val dbName = arguments.optStringOrNull("dbName")?.trim()
        val rawSql = arguments.optStringOrNull("sql")
        val limit = arguments.optStrictIntInRange("limit", DEFAULT_QUERY_LIMIT, 1, MAX_QUERY_LIMIT)
        val offset = arguments.optStrictIntInRange("offset", 0, 0, Int.MAX_VALUE)
        val bindArgs = parseBindArgs(arguments)
        val argError = validateQueryArgs(dbName, rawSql, bindArgs, limit, offset)
        if (argError != null) {
            return ParsedResult(error = argError)
        }
        val guard = SqlSecurityGuard.validateReadOnlyQuery(rawSql!!)
        if (!guard.allowed) {
            return ParsedResult(
                error =
                    McpToolResult.error(
                        guard.errorCode ?: SqlSecurityGuard.ERR_READONLY_VIOLATION,
                        guard.errorMessage ?: "Query rejected by SQL read-only guard.",
                    ),
            )
        }
        return ParsedResult(
            request = SqliteQueryRequest(dbName!!, guard.normalizedSql, bindArgs!!, limit!!, offset!!),
        )
    }

    private fun parseMutationRequest(arguments: JSONObject): ParsedResult<SqliteMutationRequest> {
        val dbName = arguments.optStringOrNull("dbName")?.trim()
        val rawSql = arguments.optStringOrNull("sql")
        val allowFullTable = arguments.optStrictBoolean("allowFullTableMutation", false)
        val bindArgs = parseBindArgs(arguments)
        val argError =
            when {
                dbName.isNullOrEmpty() ->
                    McpToolResult.error(ERR_INVALID_ARGUMENT, "Missing or blank required parameter 'dbName'.")
                rawSql == null ->
                    McpToolResult.error(ERR_INVALID_ARGUMENT, "Missing required parameter 'sql'.")
                allowFullTable == null ->
                    McpToolResult.error(ERR_INVALID_ARGUMENT, "Parameter 'allowFullTableMutation' must be a boolean.")
                bindArgs == null ->
                    McpToolResult.error(
                        ERR_INVALID_ARGUMENT,
                        "Parameter 'bindArgs' must be an array of string, number, boolean, or null values.",
                    )
                else -> null
            }
        if (argError != null) {
            return ParsedResult(error = argError)
        }
        val guard = SqlSecurityGuard.validateMutation(rawSql!!, allowFullTable!!)
        val kind = guard.mutationKind
        if (!guard.allowed || kind == null) {
            return ParsedResult(
                error =
                    McpToolResult.error(
                        guard.errorCode ?: SqlSecurityGuard.ERR_MUTATION_NOT_ALLOWED,
                        guard.errorMessage ?: "Mutation rejected by SQL guard.",
                    ),
            )
        }
        return ParsedResult(
            request = SqliteMutationRequest(dbName!!, guard.normalizedSql, bindArgs!!, kind),
        )
    }

    private fun validateQueryArgs(
        dbName: String?,
        rawSql: String?,
        bindArgs: List<Any?>?,
        limit: Int?,
        offset: Int?,
    ): McpToolResult? =
        when {
            dbName.isNullOrEmpty() ->
                McpToolResult.error(ERR_INVALID_ARGUMENT, "Missing or blank required parameter 'dbName'.")
            rawSql == null ->
                McpToolResult.error(ERR_INVALID_ARGUMENT, "Missing required parameter 'sql'.")
            limit == null ->
                McpToolResult.error(
                    ERR_INVALID_ARGUMENT,
                    "Parameter 'limit' must be an integer between 1 and $MAX_QUERY_LIMIT.",
                )
            offset == null ->
                McpToolResult.error(ERR_INVALID_ARGUMENT, "Parameter 'offset' must be an integer >= 0.")
            bindArgs == null ->
                McpToolResult.error(
                    ERR_INVALID_ARGUMENT,
                    "Parameter 'bindArgs' must be an array of string, number, boolean, or null values.",
                )
            else -> null
        }

    private fun parseBindArgs(arguments: JSONObject): List<Any?>? {
        if (!arguments.has("bindArgs") || arguments.isNull("bindArgs")) {
            return emptyList()
        }
        val arr = arguments.optArrayOrNull("bindArgs") ?: return null
        val list = ArrayList<Any?>(arr.length())
        for (i in 0 until arr.length()) {
            val parsed = parseBindArgElement(arr, i) ?: return null
            list.add(if (parsed === NULL_BIND_SENTINEL) null else parsed)
        }
        return list
    }

    private fun parseBindArgElement(
        arr: JSONArray,
        index: Int,
    ): Any? {
        if (arr.isNull(index)) {
            return NULL_BIND_SENTINEL
        }
        val item = arr.opt(index)
        return when (item) {
            is String, is Boolean, is Int, is Long -> item
            is Number -> if (item.toDouble().isFinite()) item else null
            else -> null
        }
    }

    private fun buildInspectSchemaInputSchema(): JSONObject =
        JsonHelpers.obj {
            put("type", "object")
            putObject("properties") {
                putObject("dbName") {
                    put("type", "string")
                }
            }
        }

    private fun buildExecuteQueryInputSchema(): JSONObject =
        JsonHelpers.obj {
            put("type", "object")
            putObject("properties") {
                putObject("dbName") { put("type", "string") }
                putObject("sql") { put("type", "string") }
                putObject("bindArgs") { put("type", "array") }
                putObject("limit") {
                    put("type", "integer")
                    put("minimum", 1)
                    put("maximum", MAX_QUERY_LIMIT)
                    put("default", DEFAULT_QUERY_LIMIT)
                }
                putObject("offset") {
                    put("type", "integer")
                    put("minimum", 0)
                    put("default", 0)
                }
            }
            put("required", JSONArray().put("dbName").put("sql"))
        }

    private fun buildExecuteMutationInputSchema(): JSONObject =
        JsonHelpers.obj {
            put("type", "object")
            putObject("properties") {
                putObject("dbName") { put("type", "string") }
                putObject("sql") { put("type", "string") }
                putObject("bindArgs") { put("type", "array") }
                putObject("allowFullTableMutation") {
                    put("type", "boolean")
                    put("default", false)
                }
            }
            put("required", JSONArray().put("dbName").put("sql"))
        }

    private class ParsedResult<T>(
        val request: T? = null,
        val error: McpToolResult? = null,
    )
}
