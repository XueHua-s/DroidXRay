package io.droidmcp

import androidx.sqlite.db.SupportSQLiteDatabase
import io.droidmcp.internal.DroidMcpRuntime

/** Loaded by the JVM only when the host includes androidx.sqlite / Room and calls this facade. */
public object DroidMcpSqlite {
    public fun register(
        name: String,
        database: SupportSQLiteDatabase,
    ) {
        DroidMcpRuntime.registerSqliteDatabase(name = name, database = database)
    }

    public fun unregister(name: String) {
        DroidMcpRuntime.unregisterSqliteDatabase(name = name)
    }
}
