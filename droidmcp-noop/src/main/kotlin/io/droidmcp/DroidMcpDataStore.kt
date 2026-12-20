package io.droidmcp

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences

/** Release no-op facade: erased by R8 via consumer-rules.pro. */
@Suppress("UNUSED_PARAMETER", "UnusedParameter")
public object DroidMcpDataStore {
    public fun register(
        name: String,
        dataStore: DataStore<Preferences>,
    ) {
        // Release no-op.
    }

    public fun unregister(name: String) {
        // Release no-op.
    }
}
