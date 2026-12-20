package io.droidmcp

import androidx.sqlite.db.SupportSQLiteDatabase

/** Release no-op facade: erased by R8 via consumer-rules.pro. */
@Suppress("UNUSED_PARAMETER", "UnusedParameter")
public object DroidMcpSqlite {
    public fun register(
        name: String,
        database: SupportSQLiteDatabase,
    ) {
        // Release no-op.
    }

    public fun unregister(name: String) {
        // Release no-op.
    }
}
