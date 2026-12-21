package io.droidxray

import androidx.sqlite.db.SupportSQLiteDatabase

/**
 * Release no-op mirror of [DroidXRaySqlite]. Registration calls are erased by R8 via `consumer-rules.pro`.
 */
@Suppress("UNUSED_PARAMETER", "UnusedParameter")
public object DroidXRaySqlite {
    /**
     * No-op in Release builds (erased by R8). In Debug, registers a custom-path, in-memory, or
     * SQLCipher-encrypted [SupportSQLiteDatabase].
     */
    public fun register(
        name: String,
        database: SupportSQLiteDatabase,
    ) {
        // Release no-op.
    }

    /** No-op in Release builds (erased by R8). */
    public fun unregister(name: String) {
        // Release no-op.
    }
}
