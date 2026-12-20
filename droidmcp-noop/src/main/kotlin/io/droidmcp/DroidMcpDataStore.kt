package io.droidmcp

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences

/**
 * Release no-op mirror of [DroidMcpDataStore]. Registration calls are erased by R8 via `consumer-rules.pro`.
 */
@Suppress("UNUSED_PARAMETER", "UnusedParameter")
public object DroidMcpDataStore {
    /** No-op in Release builds (erased by R8). */
    public fun register(
        name: String,
        dataStore: DataStore<Preferences>,
    ) {
        // Release no-op.
    }

    /** No-op in Release builds (erased by R8). */
    public fun unregister(name: String) {
        // Release no-op.
    }
}
