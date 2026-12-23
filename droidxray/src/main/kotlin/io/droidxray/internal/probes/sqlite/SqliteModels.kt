package io.droidxray.internal.probes.sqlite

import io.droidxray.internal.util.JsonHelpers
import org.json.JSONArray
import org.json.JSONObject

internal enum class SqliteDatabaseSource(
    val wireValue: String,
) {
    DISCOVERED("discovered"),
    REGISTERED("registered"),
}

internal class SqliteDatabaseInfo(
    val name: String,
    val source: SqliteDatabaseSource,
    val writable: Boolean,
    val sizeBytes: Long,
) {
    fun toJson(): JSONObject =
        JsonHelpers.obj {
            put("name", name)
            put("source", source.wireValue)
            put("writable", writable)
            put("sizeBytes", sizeBytes)
        }
}

internal class SqliteColumnInfo(
    val cid: Int,
    val name: String,
    val type: String,
    val notNull: Boolean,
    val defaultValue: String?,
    val primaryKeyOrder: Int,
) {
    fun toJson(): JSONObject =
        JsonHelpers.obj {
            put("cid", cid)
            put("name", name)
            put("type", type)
            put("notNull", notNull)
            put("defaultValue", defaultValue)
            put("primaryKeyOrder", primaryKeyOrder)
        }
}

internal class SqliteIndexInfo(
    val name: String,
    val unique: Boolean,
    val sql: String?,
) {
    fun toJson(): JSONObject =
        JsonHelpers.obj {
            put("name", name)
            put("unique", unique)
            put("sql", sql)
        }
}

internal class SqliteTableSchema(
    val name: String,
    val type: String,
    val sql: String?,
    val columns: List<SqliteColumnInfo>,
    val indexes: List<SqliteIndexInfo>,
) {
    fun toJson(): JSONObject =
        JsonHelpers.obj {
            put("name", name)
            put("type", type)
            put("sql", sql)
            putArray("columns") {
                for (col in columns) {
                    add(col.toJson())
                }
            }
            putArray("indexes") {
                for (idx in indexes) {
                    add(idx.toJson())
                }
            }
        }
}

internal class SqliteSchemaSnapshot(
    val dbName: String,
    val source: SqliteDatabaseSource,
    val version: Int,
    val tables: List<SqliteTableSchema>,
) {
    fun toJson(): JSONObject =
        JsonHelpers.obj {
            put("dbName", dbName)
            put("source", source.wireValue)
            put("version", version)
            putArray("tables") {
                for (table in tables) {
                    add(table.toJson())
                }
            }
        }
}

internal class SqliteQueryResult(
    val columns: List<String>,
    val rows: List<List<Any?>>,
    val hasMore: Boolean,
)

internal class SqliteMutationResult(
    val affectedRows: Int,
    val lastInsertRowId: Long?,
)

/**
 * Abstract SQLite execution backend isolating Android framework `SQLiteDatabase`,
 * optional AndroidX `SupportSQLiteDatabase`, and JVM test doubles from [SqliteProbeModule].
 */
internal interface SqliteBackend {
    val source: SqliteDatabaseSource

    fun listDatabases(): List<SqliteDatabaseInfo>

    fun containsDatabase(dbName: String): Boolean

    fun inspectSchema(dbName: String): SqliteSchemaSnapshot

    fun executeQuery(
        dbName: String,
        sql: String,
        bindArgs: List<Any?>,
        limit: Int,
        offset: Int,
    ): SqliteQueryResult

    fun executeMutation(
        dbName: String,
        sql: String,
        bindArgs: List<Any?>,
        mutationKind: SqlSecurityGuard.SqlMutationKind,
    ): SqliteMutationResult
}

internal object SqliteValueFormatter {
    private const val MAX_BLOB_PREVIEW_BYTES: Int = 16
    private val HEX_CHARS: CharArray = "0123456789abcdef".toCharArray()
    private val AUX_DB_SUFFIXES: Array<String> =
        arrayOf("-journal", "-wal", "-shm", "-mj", ".journal", ".wal", ".shm")

    internal fun isAuxDatabaseFile(name: String): Boolean {
        if (name.isBlank()) {
            return true
        }
        for (suffix in AUX_DB_SUFFIXES) {
            if (name.endsWith(suffix, ignoreCase = true)) {
                return true
            }
        }
        return false
    }

    internal fun quoteIdentifier(identifier: String): String = "\"${identifier.replace("\"", "\"\"")}\""

    internal fun formatBlob(bytes: ByteArray): String {
        val previewLen = bytes.size.coerceAtMost(MAX_BLOB_PREVIEW_BYTES)
        val hex = StringBuilder(previewLen * 2)
        for (i in 0 until previewLen) {
            val unsigned = bytes[i].toInt() and 0xFF
            hex.append(HEX_CHARS[unsigned ushr 4])
            hex.append(HEX_CHARS[unsigned and 0x0F])
        }
        val ellipsis = if (bytes.size > MAX_BLOB_PREVIEW_BYTES) "..." else ""
        return "<BLOB ${bytes.size} bytes: 0x$hex$ellipsis>"
    }

    internal fun toJsonCellValue(value: Any?): Any =
        when (value) {
            null -> JSONObject.NULL
            is ByteArray -> formatBlob(value)
            is Double -> if (value.isFinite()) value else value.toString()
            is Float -> if (value.isFinite()) value.toDouble() else value.toString()
            is Number, is Boolean, is String -> value
            else -> value.toString()
        }

    internal fun rowsToJsonArray(rows: List<List<Any?>>): JSONArray =
        JSONArray().apply {
            for (row in rows) {
                val rowArr = JSONArray()
                for (cell in row) {
                    rowArr.put(toJsonCellValue(cell))
                }
                put(rowArr)
            }
        }
}
