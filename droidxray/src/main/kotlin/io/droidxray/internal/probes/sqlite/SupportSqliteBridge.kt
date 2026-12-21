package io.droidxray.internal.probes.sqlite

import androidx.sqlite.db.SimpleSQLiteQuery
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteProgram
import io.droidxray.internal.util.SafeCatcher
import java.io.File

/**
 * Isolated AndroidX SQLite / Room bridge. This is the ONLY file in `probes.sqlite` that imports
 * `androidx.sqlite.db.*`, and is loaded only after `ClassPresenceGate` confirms availability.
 *
 * Lifecycle invariant: registered [SupportSQLiteDatabase] instances are owned by the host app
 * (e.g., Room) and are NEVER closed by this bridge.
 */
internal class SupportSqliteBridge(
    private val registeredDatabasesProvider: () -> Map<String, Any>,
) : SqliteBackend {
    override val source: SqliteDatabaseSource = SqliteDatabaseSource.REGISTERED

    override fun listDatabases(): List<SqliteDatabaseInfo> {
        val entries = registeredDatabasesProvider()
        val result = ArrayList<SqliteDatabaseInfo>(entries.size)
        for ((name, raw) in entries) {
            val db = raw as? SupportSQLiteDatabase
            if (db != null && SafeCatcher.runIsolatedOrDefault(false) { db.isOpen }) {
                val writable = !SafeCatcher.runIsolatedOrDefault(true) { db.isReadOnly }
                val sizeBytes = resolveDatabaseSize(db)
                result.add(
                    SqliteDatabaseInfo(
                        name = name,
                        source = SqliteDatabaseSource.REGISTERED,
                        writable = writable,
                        sizeBytes = sizeBytes,
                    ),
                )
            }
        }
        result.sortBy { it.name }
        return result
    }

    override fun containsDatabase(dbName: String): Boolean {
        val raw = registeredDatabasesProvider()[dbName] ?: return false
        return raw is SupportSQLiteDatabase
    }

    override fun inspectSchema(dbName: String): SqliteSchemaSnapshot {
        val db = requireOpenDatabase(dbName)
        val version =
            db.query("PRAGMA user_version").use { cursor ->
                if (cursor.moveToFirst()) cursor.getInt(0) else 0
            }
        return SqliteCursorReader.readSchema(
            dbName = dbName,
            source = SqliteDatabaseSource.REGISTERED,
            version = version,
            openCursor = { sql -> db.query(sql) },
        )
    }

    override fun executeQuery(
        dbName: String,
        sql: String,
        bindArgs: List<Any?>,
        limit: Int,
        offset: Int,
    ): SqliteQueryResult {
        val db = requireOpenDatabase(dbName)
        val normalizedArgs =
            if (bindArgs.isEmpty()) {
                null
            } else {
                Array<Any?>(bindArgs.size) { index -> normalizeBindArg(bindArgs[index]) }
            }
        db.query(SimpleSQLiteQuery(sql, normalizedArgs)).use { cursor ->
            return SqliteCursorReader.readPaginatedQuery(cursor, limit = limit, offset = offset)
        }
    }

    override fun executeMutation(
        dbName: String,
        sql: String,
        bindArgs: List<Any?>,
        mutationKind: SqlSecurityGuard.SqlMutationKind,
    ): SqliteMutationResult {
        val db = requireOpenDatabase(dbName)
        db.beginTransaction()
        try {
            val result = runMutationStatement(db, sql, bindArgs, mutationKind)
            db.setTransactionSuccessful()
            return result
        } finally {
            db.endTransaction()
        }
    }

    private fun runMutationStatement(
        db: SupportSQLiteDatabase,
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

    private fun requireOpenDatabase(dbName: String): SupportSQLiteDatabase {
        val db =
            registeredDatabasesProvider()[dbName] as? SupportSQLiteDatabase
                ?: throw IllegalArgumentException("Registered database '$dbName' not found.")
        check(db.isOpen) { "Registered database '$dbName' is closed." }
        return db
    }

    private fun resolveDatabaseSize(db: SupportSQLiteDatabase): Long =
        SafeCatcher.runIsolatedOrDefault(0L) {
            val path = db.path
            if (path.isNullOrBlank() || path == ":memory:") {
                0L
            } else {
                File(path).takeIf { it.isFile }?.length() ?: 0L
            }
        }

    private fun queryChanges(
        db: SupportSQLiteDatabase,
        fallback: Int,
    ): Int =
        SafeCatcher
            .runIsolated {
                db.query("SELECT changes()").use { cursor ->
                    if (cursor.moveToFirst()) cursor.getInt(0) else fallback
                }
            }.getOrDefault(fallback)

    private fun normalizeBindArg(arg: Any?): Any? =
        when (arg) {
            is Boolean -> if (arg) 1L else 0L
            else -> arg
        }

    private fun bindProgramArgs(
        program: SupportSQLiteProgram,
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
