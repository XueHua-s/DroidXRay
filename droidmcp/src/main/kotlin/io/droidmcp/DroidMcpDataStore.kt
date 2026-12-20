package io.droidmcp

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import io.droidmcp.internal.DroidMcpRuntime

/** Loaded by the JVM only when the host includes Preferences DataStore and calls this facade. */
public object DroidMcpDataStore {
    public fun register(
        name: String,
        dataStore: DataStore<Preferences>,
    ) {
        DroidMcpRuntime.registerDataStore(name = name, dataStore = dataStore)
    }

    public fun unregister(name: String) {
        DroidMcpRuntime.unregisterDataStore(name = name)
    }
}
