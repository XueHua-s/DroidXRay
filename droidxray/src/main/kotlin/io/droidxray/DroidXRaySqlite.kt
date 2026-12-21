package io.droidxray

import androidx.sqlite.db.SupportSQLiteDatabase
import io.droidxray.internal.DroidXRayRuntime

/**
 * Isolated AndroidX SQLite / Room bridge facade. Loaded by the JVM only when the host includes
 * `androidx.sqlite:sqlite` (or Room) and explicitly calls this facade.
 */
public object DroidXRaySqlite {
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
        DroidXRayRuntime.registerSqliteDatabase(name = name, database = database)
    }

    /**
     * Unregisters a previously registered [SupportSQLiteDatabase] identified by [name].
     */
    public fun unregister(name: String) {
        DroidXRayRuntime.unregisterSqliteDatabase(name = name)
    }
}
