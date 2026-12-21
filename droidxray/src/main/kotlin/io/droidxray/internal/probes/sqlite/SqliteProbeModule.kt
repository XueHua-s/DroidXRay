package io.droidxray.internal.probes.sqlite

import android.content.Context
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.ClassPresenceGate
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher
import io.droidxray.internal.util.optArrayOrNull
import io.droidxray.internal.util.optBooleanOrNull
import io.droidxray.internal.util.optIntOrNull
import io.droidxray.internal.util.optStringOrNull
import org.json.JSONArray
import org.json.JSONObject

/**
 * Domain 3 (SQLite / Room) MCP probe module exposing `db_inspect_schema`, `db_execute_query`,
 * and `db_execute_mutation`. References zero `compileOnly` `androidx.sqlite.*` types in its
 * signature or imports.
 */
internal class SqliteProbeModule private constructor(
    private val backendsProvider: () -> List<SqliteBackend>,
) {
    internal constructor(
        context: Context?,
        registeredDatabasesProvider: () -> Map<String, Any>,
    ) : this(
        backendsProvider = { buildRuntimeBackends(context, registeredDatabasesProvider) },
    )

    internal constructor(
        backends: List<SqliteBackend>,
    ) : this(
        backendsProvider = { backends },
    )

    internal fun tools(): List<McpTool> =
        listOf(
            McpTool(
                name = TOOL_INSPECT_SCHEMA,
                description = DESC_INSPECT_SCHEMA,
                inputSchema = buildInspectSchemaInputSchema(),
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { args -> handleInspectSchema(args) },
            ),
            McpTool(
                name = TOOL_EXECUTE_QUERY,
                description = DESC_EXECUTE_QUERY,
                inputSchema = buildExecuteQueryInputSchema(),
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { args -> handleExecuteQuery(args) },
            ),
            McpTool(
                name = TOOL_EXECUTE_MUTATION,
                description = DESC_EXECUTE_MUTATION,
                inputSchema = buildExecuteMutationInputSchema(),
                annotations = McpToolAnnotations.MUTATING,
                handler = { args -> handleExecuteMutation(args) },
            ),
        )

    internal fun discoverDatabaseNames(): List<String> = listMergedDatabases().map { it.name }

    private fun handleInspectSchema(arguments: JSONObject): McpToolResult {
        val dbName = arguments.optStringOrNull("dbName")?.trim()
        if (dbName.isNullOrEmpty()) {
            val databases = listMergedDatabases()
            val payload =
                JsonHelpers.obj {
                    putArray("databases") {
                        for (info in databases) {
                            add(info.toJson())
                        }
                    }
                }
            return McpToolResult.success(payload)
        }
        val backend =
            resolveBackend(dbName)
                ?: return McpToolResult.error(ERR_DB_NOT_FOUND, "Database '$dbName' not found.")
        return SafeCatcher
            .runIsolated { backend.inspectSchema(dbName) }
            .fold(
                onSuccess = { snapshot -> McpToolResult.success(snapshot.toJson()) },
                onFailure = { err -> mapExecutionError(ERR_DB_INSPECT_FAILED, dbName, err) },
            )
    }

    private fun handleExecuteQuery(arguments: JSONObject): McpToolResult {
        val parsed = parseQueryRequest(arguments)
        if (parsed.error != null) {
            return parsed.error
        }
        val req = parsed.request!!
        val backend =
            resolveBackend(req.dbName)
                ?: return McpToolResult.error(ERR_DB_NOT_FOUND, "Database '${req.dbName}' not found.")

        val startNs = System.nanoTime()
        return SafeCatcher
            .runIsolated {
                backend.executeQuery(
                    dbName = req.dbName,
                    sql = req.normalizedSql,
                    bindArgs = req.bindArgs,
                    limit = req.limit,
                    offset = req.offset,
                )
            }.fold(
                onSuccess = { result ->
                    val durationMs = ((System.nanoTime() - startNs) / NANOS_PER_MS).coerceAtLeast(0L)
                    McpToolResult.success(
                        JsonHelpers.obj {
                            put("dbName", req.dbName)
                            put("sql", req.normalizedSql)
                            put("columns", JsonHelpers.stringArray(result.columns))
                            put("rows", SqliteValueFormatter.rowsToJsonArray(result.rows))
                            put("rowCount", result.rows.size)
                            put("limit", req.limit)
                            put("offset", req.offset)
                            put("hasMore", result.hasMore)
                            put("durationMs", durationMs)
                        },
                    )
                },
                onFailure = { err -> mapExecutionError(ERR_DB_QUERY_FAILED, req.dbName, err) },
            )
    }

    private fun handleExecuteMutation(arguments: JSONObject): McpToolResult {
        val parsed = parseMutationRequest(arguments)
        if (parsed.error != null) {
            return parsed.error
        }
        val req = parsed.request!!
        val backend =
            resolveBackend(req.dbName)
                ?: return McpToolResult.error(ERR_DB_NOT_FOUND, "Database '${req.dbName}' not found.")

        val startNs = System.nanoTime()
        return SafeCatcher
            .runIsolated {
                backend.executeMutation(
                    dbName = req.dbName,
                    sql = req.normalizedSql,
                    bindArgs = req.bindArgs,
                    mutationKind = req.mutationKind,
                )
            }.fold(
                onSuccess = { result ->
                    val durationMs = ((System.nanoTime() - startNs) / NANOS_PER_MS).coerceAtLeast(0L)
                    McpToolResult.success(
                        JsonHelpers.obj {
                            put("dbName", req.dbName)
                            put("sql", req.normalizedSql)
                            put("affectedRows", result.affectedRows)
                            put("lastInsertRowId", result.lastInsertRowId)
                            put("durationMs", durationMs)
                        },
                    )
                },
                onFailure = { err -> mapExecutionError(ERR_DB_MUTATION_FAILED, req.dbName, err) },
            )
    }

    private fun parseQueryRequest(arguments: JSONObject): ParsedResult<QueryRequest> {
        val dbName = arguments.optStringOrNull("dbName")?.trim()
        val rawSql = arguments.optStringOrNull("sql")
        val limit = parseBoundedInt(arguments, "limit", DEFAULT_QUERY_LIMIT, 1, MAX_QUERY_LIMIT)
        val offset = parseBoundedInt(arguments, "offset", 0, 0, Int.MAX_VALUE)
        val bindArgs = parseBindArgs(arguments)
        val argError = validateCommonArgs(dbName, rawSql, bindArgs, limit, offset)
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
            request = QueryRequest(dbName!!, guard.normalizedSql, bindArgs!!, limit!!, offset!!),
        )
    }

    private fun parseMutationRequest(arguments: JSONObject): ParsedResult<MutationRequest> {
        val dbName = arguments.optStringOrNull("dbName")?.trim()
        val rawSql = arguments.optStringOrNull("sql")
        val allowFullTable = parseOptionalBoolean(arguments, "allowFullTableMutation", false)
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
            request = MutationRequest(dbName!!, guard.normalizedSql, bindArgs!!, kind),
        )
    }

    private fun validateCommonArgs(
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

    private class QueryRequest(
        val dbName: String,
        val normalizedSql: String,
        val bindArgs: List<Any?>,
        val limit: Int,
        val offset: Int,
    )

    private class MutationRequest(
        val dbName: String,
        val normalizedSql: String,
        val bindArgs: List<Any?>,
        val mutationKind: SqlSecurityGuard.SqlMutationKind,
    )

    private class ParsedResult<T>(
        val request: T? = null,
        val error: McpToolResult? = null,
    )

    private fun listMergedDatabases(): List<SqliteDatabaseInfo> {
        val byName = LinkedHashMap<String, SqliteDatabaseInfo>()
        for (backend in backendsProvider()) {
            val entries = SafeCatcher.runIsolatedOrDefault(emptyList()) { backend.listDatabases() }
            for (info in entries) {
                // Registered backends precede discovered backends so explicit registrations win.
                if (info.name !in byName) {
                    byName[info.name] = info
                }
            }
        }
        return byName.values.sortedBy { it.name }
    }

    private fun resolveBackend(dbName: String): SqliteBackend? {
        for (backend in backendsProvider()) {
            val present = SafeCatcher.runIsolatedOrDefault(false) { backend.containsDatabase(dbName) }
            if (present) {
                return backend
            }
        }
        return null
    }

    private fun parseBoundedInt(
        arguments: JSONObject,
        key: String,
        default: Int,
        min: Int,
        max: Int,
    ): Int? {
        if (!arguments.has(key) || arguments.isNull(key)) {
            return default
        }
        val parsed = arguments.optIntOrNull(key) ?: return null
        return if (parsed in min..max) parsed else null
    }

    private fun parseOptionalBoolean(
        arguments: JSONObject,
        key: String,
        default: Boolean,
    ): Boolean? {
        if (!arguments.has(key) || arguments.isNull(key)) {
            return default
        }
        return arguments.optBooleanOrNull(key)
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

    private fun mapExecutionError(
        code: String,
        dbName: String,
        err: Throwable,
    ): McpToolResult =
        McpToolResult.error(
            code = code,
            message = "SQLite operation failed on database '$dbName'.",
            detail = err.message ?: err.javaClass.simpleName,
        )

    internal companion object {
        internal const val TOOL_INSPECT_SCHEMA: String = "db_inspect_schema"
        internal const val TOOL_EXECUTE_QUERY: String = "db_execute_query"
        internal const val TOOL_EXECUTE_MUTATION: String = "db_execute_mutation"

        internal const val DEFAULT_QUERY_LIMIT: Int = 50
        internal const val MAX_QUERY_LIMIT: Int = 200

        internal const val ERR_INVALID_ARGUMENT: String = "ERR_INVALID_ARGUMENT"
        internal const val ERR_DB_NOT_FOUND: String = "ERR_DB_NOT_FOUND"
        internal const val ERR_DB_INSPECT_FAILED: String = "ERR_DB_INSPECT_FAILED"
        internal const val ERR_DB_QUERY_FAILED: String = "ERR_DB_QUERY_FAILED"
        internal const val ERR_DB_MUTATION_FAILED: String = "ERR_DB_MUTATION_FAILED"

        private const val CLASS_SUPPORT_SQLITE_DB: String = "androidx.sqlite.db.SupportSQLiteDatabase"
        private const val NANOS_PER_MS: Long = 1_000_000L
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

        private fun buildRuntimeBackends(
            context: Context?,
            registeredDatabasesProvider: () -> Map<String, Any>,
        ): List<SqliteBackend> {
            val backends = ArrayList<SqliteBackend>(2)
            if (ClassPresenceGate.isPresent(CLASS_SUPPORT_SQLITE_DB)) {
                val bridge =
                    SafeCatcher.runIsolatedOrNull {
                        createSupportSqliteBridge(registeredDatabasesProvider)
                    }
                if (bridge != null) {
                    backends.add(bridge)
                }
            }
            if (context != null) {
                backends.add(AndroidFrameworkSqliteBackend(context))
            }
            return backends
        }

        private fun createSupportSqliteBridge(registeredDatabasesProvider: () -> Map<String, Any>): SqliteBackend =
            SupportSqliteBridge(registeredDatabasesProvider)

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
    }
}
