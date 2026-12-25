package io.droidxray.internal.probes.sqlite

import android.database.sqlite.SQLiteDatabase
import io.droidxray.internal.mcp.McpTool
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SqliteProbeModuleTest {
    @Test
    fun inspectSchema_listsMergedDatabasesWithRegisteredPrecedenceAndInspectsTables() {
        val registered = FakeSqliteBackend(SqliteDatabaseSource.REGISTERED)
        registered.addDatabase("app.db", version = 3, writable = true, sizeBytes = 4096L)
        registered.addDatabase("memory_cache", version = 1, writable = true, sizeBytes = 0L)

        val discovered = FakeSqliteBackend(SqliteDatabaseSource.DISCOVERED)
        discovered.addDatabase("app.db", version = 3, writable = true, sizeBytes = 4096L)
        discovered.addDatabase("analytics.db", version = 2, writable = false, sizeBytes = 2048L)

        val module = SqliteProbeModule(listOf(registered, discovered))
        val inspectTool = findTool(module, SqliteProbeModule.TOOL_INSPECT_SCHEMA)

        val listResult = inspectTool.handler.execute(JSONObject())
        assertFalse(listResult.isError)
        val databases = JSONObject(listResult.text).getJSONArray("databases")
        assertEquals(3, databases.length())
        assertEquals("analytics.db", databases.getJSONObject(0).getString("name"))
        assertEquals("discovered", databases.getJSONObject(0).getString("source"))
        assertEquals("app.db", databases.getJSONObject(1).getString("name"))
        assertEquals("registered", databases.getJSONObject(1).getString("source"))
        assertEquals("memory_cache", databases.getJSONObject(2).getString("name"))

        val schemaResult = inspectTool.handler.execute(JSONObject().put("dbName", "app.db"))
        assertFalse(schemaResult.isError)
        val schemaJson = JSONObject(schemaResult.text)
        assertEquals("app.db", schemaJson.getString("dbName"))
        assertEquals("registered", schemaJson.getString("source"))
        assertEquals(3, schemaJson.getInt("version"))
        val tables = schemaJson.getJSONArray("tables")
        assertEquals(1, tables.length())
        val cartTable = tables.getJSONObject(0)
        assertEquals("cart_items", cartTable.getString("name"))
        assertEquals("table", cartTable.getString("type"))
        assertEquals(3, cartTable.getJSONArray("columns").length())
        assertEquals(1, cartTable.getJSONArray("indexes").length())
        assertTrue(cartTable.getJSONArray("indexes").getJSONObject(0).getBoolean("unique"))
    }

    @Test
    fun executeQuery_enforcesGoldenSql01WithoutTouchingBackend() {
        val backend = FakeSqliteBackend(SqliteDatabaseSource.DISCOVERED)
        backend.addDatabase("app.db")
        val module = SqliteProbeModule(listOf(backend))
        val queryTool = findTool(module, SqliteProbeModule.TOOL_EXECUTE_QUERY)

        val bypasses =
            listOf(
                "SELECT 1; DELETE FROM users",
                "/*comment*/ UPDATE users SET a=1",
                "PRAGMA writable_schema=1",
            )
        for (sql in bypasses) {
            val res = queryTool.handler.execute(JSONObject().put("dbName", "app.db").put("sql", sql))
            assertTrue("Expected error for: $sql", res.isError)
            assertEquals(SqlSecurityGuard.ERR_READONLY_VIOLATION, JSONObject(res.text).getString("errorCode"))
        }
        assertEquals(0, backend.queryCalls)
    }

    @Test
    fun executeQuery_paginatesRowsFormatsBlobsAndPassesBindArgs() {
        val backend = FakeSqliteBackend(SqliteDatabaseSource.DISCOVERED)
        backend.addDatabase("app.db")
        backend.seedCartRows(
            listOf(
                listOf(1L, "alpha", byteArrayOf(0xDE.toByte(), 0xAD.toByte(), 0xBE.toByte(), 0xEF.toByte())),
                listOf(2L, "beta", ByteArray(0)),
                listOf(3L, "gamma", ByteArray(20) { it.toByte() }),
            ),
        )
        val module = SqliteProbeModule(listOf(backend))
        val queryTool = findTool(module, SqliteProbeModule.TOOL_EXECUTE_QUERY)

        val page1 =
            queryTool.handler.execute(
                JSONObject()
                    .put("dbName", "app.db")
                    .put("sql", "SELECT id, name, payload FROM cart_items WHERE id >= ?")
                    .put("bindArgs", JSONArray().put(1))
                    .put("limit", 2)
                    .put("offset", 0),
            )
        assertFalse(page1.isError)
        val json1 = JSONObject(page1.text)
        assertEquals("app.db", json1.getString("dbName"))
        assertEquals(2, json1.getInt("rowCount"))
        assertEquals(2, json1.getInt("limit"))
        assertEquals(0, json1.getInt("offset"))
        assertTrue(json1.getBoolean("hasMore"))
        assertEquals(listOf(1), backend.lastBindArgs)
        val rows1 = json1.getJSONArray("rows")
        assertEquals("<BLOB 4 bytes: 0xdeadbeef>", rows1.getJSONArray(0).getString(2))
        assertEquals("<BLOB 0 bytes: 0x>", rows1.getJSONArray(1).getString(2))

        val page2 =
            queryTool.handler.execute(
                JSONObject()
                    .put("dbName", "app.db")
                    .put("sql", "SELECT id, name, payload FROM cart_items")
                    .put("limit", 2)
                    .put("offset", 2),
            )
        assertFalse(page2.isError)
        val json2 = JSONObject(page2.text)
        assertEquals(1, json2.getInt("rowCount"))
        assertFalse(json2.getBoolean("hasMore"))
        assertEquals(
            "<BLOB 20 bytes: 0x000102030405060708090a0b0c0d0e0f...>",
            json2.getJSONArray("rows").getJSONArray(0).getString(2),
        )
    }

    @Test
    fun executeMutation_enforcesGoldenSql02AndPreservesRowsUntilOverridden() {
        val backend = FakeSqliteBackend(SqliteDatabaseSource.DISCOVERED)
        backend.addDatabase("app.db")
        backend.seedCartRows(
            listOf(
                listOf(1L, "milk", byteArrayOf()),
                listOf(2L, "bread", byteArrayOf()),
            ),
        )
        val module = SqliteProbeModule(listOf(backend))
        val mutateTool = findTool(module, SqliteProbeModule.TOOL_EXECUTE_MUTATION)

        val blocked =
            mutateTool.handler.execute(
                JSONObject()
                    .put("dbName", "app.db")
                    .put("sql", "DELETE FROM cart_items"),
            )
        assertTrue(blocked.isError)
        assertEquals(
            SqlSecurityGuard.ERR_FULL_TABLE_MUTATION_FORBIDDEN,
            JSONObject(blocked.text).getString("errorCode"),
        )
        assertEquals(2, backend.cartRowCount("app.db"))

        val singleDelete =
            mutateTool.handler.execute(
                JSONObject()
                    .put("dbName", "app.db")
                    .put("sql", "DELETE FROM cart_items WHERE id = ?")
                    .put("bindArgs", JSONArray().put(1)),
            )
        assertFalse(singleDelete.isError)
        val delJson = JSONObject(singleDelete.text)
        assertEquals(1, delJson.getInt("affectedRows"))
        assertTrue(delJson.isNull("lastInsertRowId"))
        assertEquals(1, backend.cartRowCount("app.db"))

        val insert =
            mutateTool.handler.execute(
                JSONObject()
                    .put("dbName", "app.db")
                    .put("sql", "INSERT INTO cart_items (name) VALUES (?)")
                    .put("bindArgs", JSONArray().put("coffee")),
            )
        assertFalse(insert.isError)
        val insJson = JSONObject(insert.text)
        assertEquals(1, insJson.getInt("affectedRows"))
        assertEquals(3L, insJson.getLong("lastInsertRowId"))
        assertEquals(2, backend.cartRowCount("app.db"))

        val fullDelete =
            mutateTool.handler.execute(
                JSONObject()
                    .put("dbName", "app.db")
                    .put("sql", "DELETE FROM cart_items")
                    .put("allowFullTableMutation", true),
            )
        assertFalse(fullDelete.isError)
        assertEquals(2, JSONObject(fullDelete.text).getInt("affectedRows"))
        assertEquals(0, backend.cartRowCount("app.db"))
    }

    @Test
    fun auxFileFilterAndGracefulDegradationWhenSupportSqliteAbsent() {
        assertTrue(SqliteValueFormatter.isAuxDatabaseFile("app.db-wal"))
        assertTrue(SqliteValueFormatter.isAuxDatabaseFile("app.db-shm"))
        assertTrue(SqliteValueFormatter.isAuxDatabaseFile("app.db-journal"))
        assertTrue(SqliteValueFormatter.isAuxDatabaseFile("app.db-mj"))
        assertTrue(SqliteValueFormatter.isAuxDatabaseFile("app.db.wal"))
        assertTrue(SqliteValueFormatter.isAuxDatabaseFile("app.db.shm"))
        assertTrue(SqliteValueFormatter.isAuxDatabaseFile("app.db.journal"))
        assertTrue(SqliteValueFormatter.isAuxDatabaseFile("APP.DB-WAL"))
        assertFalse(SqliteValueFormatter.isAuxDatabaseFile("app.db"))
        assertFalse(SqliteValueFormatter.isAuxDatabaseFile("files/SQLite/app.db"))

        val module =
            SqliteProbeModule(
                context = null,
                registeredDatabasesProvider = { mapOf("room.db" to Any()) },
            )
        val inspectTool = findTool(module, SqliteProbeModule.TOOL_INSPECT_SCHEMA)
        val res = inspectTool.handler.execute(JSONObject())
        assertFalse(res.isError)
        assertEquals(0, JSONObject(res.text).getJSONArray("databases").length())
    }

    @Test
    fun supportsDiscoveredFilesAndAppFlutterPrefixedDatabasesAcrossTools() {
        val discovered = FakeSqliteBackend(SqliteDatabaseSource.DISCOVERED)
        discovered.addDatabase("app.db", version = 1, writable = true, sizeBytes = 4096L)
        discovered.addDatabase("files/SQLite/expo.db", version = 2, writable = true, sizeBytes = 8192L)
        discovered.addDatabase("app_flutter/drift.db", version = 4, writable = true, sizeBytes = 2048L)
        discovered.seedCartRowsFor("files/SQLite/expo.db", listOf(listOf(1L, "flutter_item", byteArrayOf())))
        discovered.seedCartRowsFor("app_flutter/drift.db", listOf(listOf(10L, "dart_row", byteArrayOf())))

        val module = SqliteProbeModule(listOf(discovered))
        assertEquals(
            listOf("app.db", "app_flutter/drift.db", "files/SQLite/expo.db"),
            module.discoverDatabaseNames(),
        )

        val inspectTool = findTool(module, SqliteProbeModule.TOOL_INSPECT_SCHEMA)
        val schemaRes = inspectTool.handler.execute(JSONObject().put("dbName", "files/SQLite/expo.db"))
        assertFalse(schemaRes.isError)
        val schemaJson = JSONObject(schemaRes.text)
        assertEquals("files/SQLite/expo.db", schemaJson.getString("dbName"))
        assertEquals(2, schemaJson.getInt("version"))

        val queryTool = findTool(module, SqliteProbeModule.TOOL_EXECUTE_QUERY)
        val queryRes =
            queryTool.handler.execute(
                JSONObject()
                    .put("dbName", "app_flutter/drift.db")
                    .put("sql", "SELECT id, name, payload FROM cart_items"),
            )
        assertFalse(queryRes.isError)
        val queryJson = JSONObject(queryRes.text)
        assertEquals("app_flutter/drift.db", queryJson.getString("dbName"))
        assertEquals(1, queryJson.getInt("rowCount"))
        assertEquals("dart_row", queryJson.getJSONArray("rows").getJSONArray(0).getString(1))

        val mutateTool = findTool(module, SqliteProbeModule.TOOL_EXECUTE_MUTATION)
        val insertRes =
            mutateTool.handler.execute(
                JSONObject()
                    .put("dbName", "files/SQLite/expo.db")
                    .put("sql", "INSERT INTO cart_items (name) VALUES (?)")
                    .put("bindArgs", JSONArray().put("added")),
            )
        assertFalse(insertRes.isError)
        assertEquals(1, JSONObject(insertRes.text).getInt("affectedRows"))
        assertEquals(2, discovered.cartRowCount("files/SQLite/expo.db"))
    }

    @Test
    fun androidFrameworkOpenFlagsAvoidLocalizedMetadataMutationOnPrefixedAndSchemaOpens() {
        val roNoLocalized = SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS
        val rwNoLocalized = SQLiteDatabase.OPEN_READWRITE or SQLiteDatabase.NO_LOCALIZED_COLLATORS

        // Schema inspection always uses NO_LOCALIZED_COLLATORS.
        assertEquals(
            roNoLocalized,
            AndroidFrameworkSqliteBackend.openFlags("app.db", writable = false, schemaOnly = true),
        )
        assertEquals(
            roNoLocalized,
            AndroidFrameworkSqliteBackend.openFlags("files/core.db", writable = false, schemaOnly = true),
        )

        // Prefixed files/ and app_flutter/ DBs always use NO_LOCALIZED_COLLATORS for queries and mutations.
        assertEquals(
            roNoLocalized,
            AndroidFrameworkSqliteBackend.openFlags("files/SQLite/expo.db", writable = false, schemaOnly = false),
        )
        assertEquals(
            rwNoLocalized,
            AndroidFrameworkSqliteBackend.openFlags("app_flutter/drift.db", writable = true, schemaOnly = false),
        )

        // Legacy /databases/ bare DBs preserve Android COLLATE LOCALIZED on queries and mutations.
        assertEquals(
            SQLiteDatabase.OPEN_READONLY,
            AndroidFrameworkSqliteBackend.openFlags("app.db", writable = false, schemaOnly = false),
        )
        assertEquals(
            SQLiteDatabase.OPEN_READWRITE,
            AndroidFrameworkSqliteBackend.openFlags("app.db", writable = true, schemaOnly = false),
        )
    }

    private fun findTool(
        module: SqliteProbeModule,
        name: String,
    ): McpTool = module.tools().first { it.name == name }

    private class FakeSqliteBackend(
        override val source: SqliteDatabaseSource,
    ) : SqliteBackend {
        private class DbState(
            val info: SqliteDatabaseInfo,
            val version: Int,
            val rows: MutableList<List<Any?>> = mutableListOf(),
            var nextId: Long = 1L,
        )

        private val dbs = LinkedHashMap<String, DbState>()
        var queryCalls: Int = 0
        var lastBindArgs: List<Any?> = emptyList()

        fun addDatabase(
            name: String,
            version: Int = 1,
            writable: Boolean = true,
            sizeBytes: Long = 1024L,
        ) {
            dbs[name] =
                DbState(
                    info = SqliteDatabaseInfo(name, source, writable, sizeBytes),
                    version = version,
                )
        }

        fun seedCartRows(rows: List<List<Any?>>) {
            val state = dbs.values.first()
            state.rows.clear()
            state.rows.addAll(rows)
            state.nextId = (rows.size + 1).toLong()
        }

        fun seedCartRowsFor(
            dbName: String,
            rows: List<List<Any?>>,
        ) {
            val state = requireNotNull(dbs[dbName])
            state.rows.clear()
            state.rows.addAll(rows)
            state.nextId = (rows.size + 1).toLong()
        }

        fun cartRowCount(dbName: String): Int = dbs[dbName]?.rows?.size ?: 0

        override fun listDatabases(): List<SqliteDatabaseInfo> = dbs.values.map { it.info }.sortedBy { it.name }

        override fun containsDatabase(dbName: String): Boolean = dbName in dbs

        override fun inspectSchema(dbName: String): SqliteSchemaSnapshot {
            val state = requireNotNull(dbs[dbName])
            val table =
                SqliteTableSchema(
                    name = "cart_items",
                    type = "table",
                    sql = "CREATE TABLE cart_items (id INTEGER PRIMARY KEY, name TEXT NOT NULL, payload BLOB)",
                    columns =
                        listOf(
                            SqliteColumnInfo(
                                cid = 0,
                                name = "id",
                                type = "INTEGER",
                                notNull = false,
                                defaultValue = null,
                                primaryKeyOrder = 1,
                            ),
                            SqliteColumnInfo(
                                cid = 1,
                                name = "name",
                                type = "TEXT",
                                notNull = true,
                                defaultValue = null,
                                primaryKeyOrder = 0,
                            ),
                            SqliteColumnInfo(
                                cid = 2,
                                name = "payload",
                                type = "BLOB",
                                notNull = false,
                                defaultValue = null,
                                primaryKeyOrder = 0,
                            ),
                        ),
                    indexes =
                        listOf(
                            SqliteIndexInfo(
                                name = "idx_cart_name",
                                unique = true,
                                sql = "CREATE UNIQUE INDEX idx_cart_name ON cart_items(name)",
                            ),
                        ),
                )
            return SqliteSchemaSnapshot(dbName, source, state.version, listOf(table))
        }

        override fun executeQuery(
            dbName: String,
            sql: String,
            bindArgs: List<Any?>,
            limit: Int,
            offset: Int,
        ): SqliteQueryResult {
            queryCalls++
            lastBindArgs = bindArgs
            val state = requireNotNull(dbs[dbName])
            val start = offset.coerceAtMost(state.rows.size)
            val end = (start + limit).coerceAtMost(state.rows.size)
            val page = if (start < end) state.rows.subList(start, end).toList() else emptyList()
            return SqliteQueryResult(
                columns = listOf("id", "name", "payload"),
                rows = page,
                hasMore = end < state.rows.size,
            )
        }

        override fun executeMutation(
            dbName: String,
            sql: String,
            bindArgs: List<Any?>,
            mutationKind: SqlSecurityGuard.SqlMutationKind,
        ): SqliteMutationResult {
            val state = requireNotNull(dbs[dbName])
            return when (mutationKind) {
                SqlSecurityGuard.SqlMutationKind.INSERT -> {
                    val id = state.nextId++
                    val name = bindArgs.firstOrNull()?.toString() ?: "item"
                    state.rows.add(listOf(id, name, byteArrayOf()))
                    SqliteMutationResult(affectedRows = 1, lastInsertRowId = id)
                }
                SqlSecurityGuard.SqlMutationKind.DELETE -> {
                    val targetId = (bindArgs.firstOrNull() as? Number)?.toLong()
                    if (targetId != null) {
                        val before = state.rows.size
                        state.rows.removeAll { row -> row.firstOrNull() == targetId }
                        SqliteMutationResult(affectedRows = before - state.rows.size, lastInsertRowId = null)
                    } else {
                        val count = state.rows.size
                        state.rows.clear()
                        SqliteMutationResult(affectedRows = count, lastInsertRowId = null)
                    }
                }
                SqlSecurityGuard.SqlMutationKind.UPDATE -> {
                    SqliteMutationResult(affectedRows = state.rows.size, lastInsertRowId = null)
                }
            }
        }
    }
}
