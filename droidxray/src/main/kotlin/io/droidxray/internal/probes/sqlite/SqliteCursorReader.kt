package io.droidxray.internal.probes.sqlite

import android.database.Cursor

/**
 * Shared Android [Cursor] pagination and schema-introspection helpers used by both
 * [AndroidFrameworkSqliteBackend] and [SupportSqliteBridge].
 */
internal object SqliteCursorReader {
    private const val SQL_MASTER_TABLES: String =
        "SELECT name, type, sql FROM sqlite_master " +
            "WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' " +
            "ORDER BY type ASC, name ASC"

    private const val SQL_MASTER_INDEXES: String =
        "SELECT name, sql FROM sqlite_master WHERE type = 'index'"

    internal fun readPaginatedQuery(
        cursor: Cursor,
        limit: Int,
        offset: Int,
    ): SqliteQueryResult {
        val columnCount = cursor.columnCount
        val columns = ArrayList<String>(columnCount)
        for (col in 0 until columnCount) {
            columns.add(cursor.getColumnName(col))
        }
        val rows = ArrayList<List<Any?>>(limit.coerceAtMost(64))
        var hasMore = false
        if (moveToOffset(cursor, offset)) {
            var collected = 0
            while (collected < limit) {
                rows.add(readCurrentRow(cursor, columnCount))
                collected++
                if (!cursor.moveToNext()) {
                    break
                }
                if (collected == limit) {
                    hasMore = true
                }
            }
        }
        return SqliteQueryResult(columns = columns, rows = rows, hasMore = hasMore)
    }

    internal fun readSchema(
        dbName: String,
        source: SqliteDatabaseSource,
        version: Int,
        openCursor: (sql: String) -> Cursor,
    ): SqliteSchemaSnapshot {
        val indexSqlByName = readIndexSqlMap(openCursor)
        val rawTables = readMasterTables(openCursor)
        val tables = ArrayList<SqliteTableSchema>(rawTables.size)
        for (raw in rawTables) {
            val quoted = SqliteValueFormatter.quoteIdentifier(raw.name)
            val columns = readColumns(openCursor, quoted)
            val indexes =
                if (raw.type == "table") {
                    readIndexes(openCursor, quoted, indexSqlByName)
                } else {
                    emptyList()
                }
            tables.add(
                SqliteTableSchema(
                    name = raw.name,
                    type = raw.type,
                    sql = raw.sql,
                    columns = columns,
                    indexes = indexes,
                ),
            )
        }
        return SqliteSchemaSnapshot(
            dbName = dbName,
            source = source,
            version = version,
            tables = tables,
        )
    }

    private fun moveToOffset(
        cursor: Cursor,
        offset: Int,
    ): Boolean {
        if (offset <= 0) {
            return cursor.moveToFirst()
        }
        return cursor.moveToPosition(offset)
    }

    private fun readCurrentRow(
        cursor: Cursor,
        columnCount: Int,
    ): List<Any?> {
        val row = ArrayList<Any?>(columnCount)
        for (col in 0 until columnCount) {
            val value: Any? =
                when (cursor.getType(col)) {
                    Cursor.FIELD_TYPE_NULL -> null
                    Cursor.FIELD_TYPE_INTEGER -> cursor.getLong(col)
                    Cursor.FIELD_TYPE_FLOAT -> cursor.getDouble(col)
                    Cursor.FIELD_TYPE_STRING -> cursor.getString(col)
                    Cursor.FIELD_TYPE_BLOB -> cursor.getBlob(col)
                    else -> cursor.getString(col)
                }
            row.add(value)
        }
        return row
    }

    private fun readIndexSqlMap(openCursor: (String) -> Cursor): Map<String, String?> {
        val map = LinkedHashMap<String, String?>()
        openCursor(SQL_MASTER_INDEXES).use { cursor ->
            while (cursor.moveToNext()) {
                val name = cursor.getString(0) ?: continue
                val sql = if (cursor.isNull(1)) null else cursor.getString(1)
                map[name] = sql
            }
        }
        return map
    }

    private fun readMasterTables(openCursor: (String) -> Cursor): List<MasterTableRow> {
        val list = ArrayList<MasterTableRow>()
        openCursor(SQL_MASTER_TABLES).use { cursor ->
            while (cursor.moveToNext()) {
                val name = cursor.getString(0) ?: continue
                val type = cursor.getString(1) ?: "table"
                val sql = if (cursor.isNull(2)) null else cursor.getString(2)
                list.add(MasterTableRow(name = name, type = type, sql = sql))
            }
        }
        return list
    }

    private fun readColumns(
        openCursor: (String) -> Cursor,
        quotedTable: String,
    ): List<SqliteColumnInfo> {
        val columns = ArrayList<SqliteColumnInfo>()
        openCursor("PRAGMA table_info($quotedTable)").use { cursor ->
            while (cursor.moveToNext()) {
                columns.add(
                    SqliteColumnInfo(
                        cid = cursor.getInt(0),
                        name = cursor.getString(1) ?: "",
                        type = cursor.getString(2) ?: "",
                        notNull = cursor.getInt(3) != 0,
                        defaultValue = if (cursor.isNull(4)) null else cursor.getString(4),
                        primaryKeyOrder = cursor.getInt(5),
                    ),
                )
            }
        }
        return columns
    }

    private fun readIndexes(
        openCursor: (String) -> Cursor,
        quotedTable: String,
        indexSqlByName: Map<String, String?>,
    ): List<SqliteIndexInfo> {
        val indexes = ArrayList<SqliteIndexInfo>()
        openCursor("PRAGMA index_list($quotedTable)").use { cursor ->
            while (cursor.moveToNext()) {
                val name = cursor.getString(1) ?: continue
                val unique = cursor.getInt(2) != 0
                indexes.add(
                    SqliteIndexInfo(
                        name = name,
                        unique = unique,
                        sql = indexSqlByName[name],
                    ),
                )
            }
        }
        return indexes
    }

    private class MasterTableRow(
        val name: String,
        val type: String,
        val sql: String?,
    )
}
