package io.droidxray.internal.probes.sqlite

import android.content.Context
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.ClassPresenceGate
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher

/**
 * Domain 3 (SQLite / Room) probe coordinator managing runtime backend discovery, registered-over-
 * discovered precedence, isolated `compileOnly` AndroidX SQLite bridge loading, and timed SQL
 * execution. Tool schemas and SQL guard validation live in [SqliteToolContract].
 *
 * References zero `compileOnly` `androidx.sqlite.*` types in its signature or imports.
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
        SqliteToolContract.createTools(
            onInspectSchema = ::handleInspectSchema,
            onExecuteQuery = ::handleExecuteQuery,
            onExecuteMutation = ::handleExecuteMutation,
        )

    internal fun discoverDatabaseNames(): List<String> = listMergedDatabases().map { it.name }

    private fun handleInspectSchema(dbName: String?): McpToolResult {
        if (dbName == null) {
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

    private fun handleExecuteQuery(req: SqliteQueryRequest): McpToolResult {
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

    private fun handleExecuteMutation(req: SqliteMutationRequest): McpToolResult {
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
        internal const val TOOL_INSPECT_SCHEMA: String = SqliteToolContract.TOOL_INSPECT_SCHEMA
        internal const val TOOL_EXECUTE_QUERY: String = SqliteToolContract.TOOL_EXECUTE_QUERY
        internal const val TOOL_EXECUTE_MUTATION: String = SqliteToolContract.TOOL_EXECUTE_MUTATION

        internal const val DEFAULT_QUERY_LIMIT: Int = SqliteToolContract.DEFAULT_QUERY_LIMIT
        internal const val MAX_QUERY_LIMIT: Int = SqliteToolContract.MAX_QUERY_LIMIT

        internal const val ERR_INVALID_ARGUMENT: String = SqliteToolContract.ERR_INVALID_ARGUMENT
        internal const val ERR_DB_NOT_FOUND: String = "ERR_DB_NOT_FOUND"
        internal const val ERR_DB_INSPECT_FAILED: String = "ERR_DB_INSPECT_FAILED"
        internal const val ERR_DB_QUERY_FAILED: String = "ERR_DB_QUERY_FAILED"
        internal const val ERR_DB_MUTATION_FAILED: String = "ERR_DB_MUTATION_FAILED"

        private const val CLASS_SUPPORT_SQLITE_DB: String = "androidx.sqlite.db.SupportSQLiteDatabase"
        private const val NANOS_PER_MS: Long = 1_000_000L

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

        /**
         * ART verifier boundary: kept as a separate helper behind [ClassPresenceGate] (and pinned
         * from R8 inlining via `SupportSqliteBridge.<init>` in `droidxray/proguard-rules.pro`) so
         * hosts without AndroidX SQLite/Room never verify `SupportSQLiteDatabase` bytecode.
         */
        private fun createSupportSqliteBridge(registeredDatabasesProvider: () -> Map<String, Any>): SqliteBackend =
            SupportSqliteBridge(registeredDatabasesProvider)
    }
}
