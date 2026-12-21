package io.droidxray.internal.probes.sqlite

import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteCursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteProgram
import io.droidxray.internal.util.SafeCatcher
import java.io.File

/**
 * Standard Android framework SQLite backend using `context.databaseList()` and
 * `android.database.sqlite.SQLiteDatabase`. Requires zero third-party dependencies.
 */
internal class AndroidFrameworkSqliteBackend(
    private val context: Context,
) : SqliteBackend {
    override val source: SqliteDatabaseSource = SqliteDatabaseSource.DISCOVERED

    override fun listDatabases(): List<SqliteDatabaseInfo> {
        val rawList = SafeCatcher.runIsolatedOrNull { context.databaseList() } ?: return emptyList()
        val seen = LinkedHashSet<String>()
        val result = ArrayList<SqliteDatabaseInfo>()
        for (name in rawList) {
            if (!SqliteValueFormatter.isAuxDatabaseFile(name) && seen.add(name)) {
                val file = resolveDatabaseFile(name)
                if (file != null && file.isFile) {
                    result.add(
                        SqliteDatabaseInfo(
                            name = name,
                            source = SqliteDatabaseSource.DISCOVERED,
                            writable = file.canWrite(),
                            sizeBytes = file.length(),
                        ),
                    )
                }
            }
        }
        result.sortBy { it.name }
        return result
    }

    override fun containsDatabase(dbName: String): Boolean {
        if (SqliteValueFormatter.isAuxDatabaseFile(dbName)) {
            return false
        }
        val names = SafeCatcher.runIsolatedOrNull { context.databaseList() } ?: return false
        if (dbName !in names) {
            return false
        }
        return resolveDatabaseFile(dbName)?.isFile == true
    }

    override fun inspectSchema(dbName: String): SqliteSchemaSnapshot {
        val dbFile = requireExistingFile(dbName)
        SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
            val version = readUserVersion(db)
            return SqliteCursorReader.readSchema(
                dbName = dbName,
                source = SqliteDatabaseSource.DISCOVERED,
                version = version,
                openCursor = { sql -> db.rawQuery(sql, null) },
            )
        }
    }

    override fun executeQuery(
        dbName: String,
        sql: String,
        bindArgs: List<Any?>,
        limit: Int,
        offset: Int,
    ): SqliteQueryResult {
        val dbFile = requireExistingFile(dbName)
        SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
            openTypedCursor(db, sql, bindArgs).use { cursor ->
                return SqliteCursorReader.readPaginatedQuery(cursor, limit = limit, offset = offset)
            }
        }
    }

    override fun executeMutation(
        dbName: String,
        sql: String,
        bindArgs: List<Any?>,
        mutationKind: SqlSecurityGuard.SqlMutationKind,
    ): SqliteMutationResult {
        val dbFile = requireExistingFile(dbName)
        SQLiteDatabase.openDatabase(dbFile.path, null, SQLiteDatabase.OPEN_READWRITE).use { db ->
            db.beginTransaction()
            try {
                val result = runMutationStatement(db, sql, bindArgs, mutationKind)
                db.setTransactionSuccessful()
                return result
            } finally {
                db.endTransaction()
            }
        }
    }

    private fun runMutationStatement(
        db: SQLiteDatabase,
        sql: String,
        bindArgs: List<Any?>,
        mutationKind: SqlSecurityGuard.SqlMutationKind,
    ): SqliteMutationResult =
        db.compileStatement(sql).use { stmt ->
            bindProgramArgs(stmt, bindArgs)
            when (mutationKind) {
                SqlSecurityGuard.SqlMutationKind.INSERT -> {
                    val rowId = stmt.executeInsert()
                    val affected = if (rowId >= 0L) queryChanges(db, fallback = 1) else 0
                    SqliteMutationResult(
                        affectedRows = affected,
                        lastInsertRowId = if (rowId >= 0L) rowId else null,
                    )
                }
                SqlSecurityGuard.SqlMutationKind.UPDATE,
                SqlSecurityGuard.SqlMutationKind.DELETE,
                ->
                    SqliteMutationResult(
                        affectedRows = stmt.executeUpdateDelete(),
                        lastInsertRowId = null,
                    )
            }
        }

    private fun resolveDatabaseFile(dbName: String): File? =
        SafeCatcher.runIsolatedOrNull {
            context.getDatabasePath(dbName)
        }

    private fun requireExistingFile(dbName: String): File {
        val file = resolveDatabaseFile(dbName)
        require(file != null && file.isFile) { "Database '$dbName' does not exist." }
        return file
    }

    private fun readUserVersion(db: SQLiteDatabase): Int =
        db.rawQuery("PRAGMA user_version", null).use { cursor ->
            if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }

    private fun queryChanges(
        db: SQLiteDatabase,
        fallback: Int,
    ): Int =
        SafeCatcher
            .runIsolated {
                db.rawQuery("SELECT changes()", null).use { cursor ->
                    if (cursor.moveToFirst()) cursor.getInt(0) else fallback
                }
            }.getOrDefault(fallback)

    /**
     * Binds typed parameters directly on `SQLiteQuery` (an [SQLiteProgram] subclass) via
     * `rawQueryWithFactory`, preserving native NULL/INTEGER/REAL/TEXT affinity without
     * `String[]` coercion failures on null arguments.
     */
    private fun openTypedCursor(
        db: SQLiteDatabase,
        sql: String,
        bindArgs: List<Any?>,
    ): Cursor {
        if (bindArgs.isEmpty()) {
            return db.rawQuery(sql, null)
        }
        val factory =
            SQLiteDatabase.CursorFactory { _, masterQuery, editTable, query ->
                bindProgramArgs(query, bindArgs)
                SQLiteCursor(masterQuery, editTable, query)
            }
        return db.rawQueryWithFactory(factory, sql, null, "")
    }

    private fun bindProgramArgs(
        program: SQLiteProgram,
        bindArgs: List<Any?>,
    ) {
        for (i in bindArgs.indices) {
            val slot = i + 1
            when (val arg = bindArgs[i]) {
                null -> program.bindNull(slot)
                is Boolean -> program.bindLong(slot, if (arg) 1L else 0L)
                is Byte -> program.bindLong(slot, arg.toLong())
                is Short -> program.bindLong(slot, arg.toLong())
                is Int -> program.bindLong(slot, arg.toLong())
                is Long -> program.bindLong(slot, arg)
                is Float -> program.bindDouble(slot, arg.toDouble())
                is Double -> program.bindDouble(slot, arg)
                is ByteArray -> program.bindBlob(slot, arg)
                else -> program.bindString(slot, arg.toString())
            }
        }
    }
}
