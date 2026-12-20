package io.droidmcp

import androidx.sqlite.db.SupportSQLiteDatabase
import io.droidmcp.internal.DroidMcpRuntime

/**
 * Isolated AndroidX SQLite / Room bridge facade. Loaded by the JVM only when the host includes
 * `androidx.sqlite:sqlite` (or Room) and explicitly calls this facade.
 */
public object DroidMcpSqlite {
    /**
     * Registers a custom-path, in-memory, or SQLCipher-encrypted [SupportSQLiteDatabase] under [name].
     *
     * Unencrypted Room/SQLite databases in `context.databaseList()` are auto-discovered and do not
     * require manual registration.
     */
    public fun register(
        name: String,
        database: SupportSQLiteDatabase,
    ) {
        DroidMcpRuntime.registerSqliteDatabase(name = name, database = database)
    }

    /**
     * Unregisters a previously registered [SupportSQLiteDatabase] identified by [name].
     */
    public fun unregister(name: String) {
        DroidMcpRuntime.unregisterSqliteDatabase(name = name)
    }
}
