package io.droidmcp

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import io.droidmcp.internal.DroidMcpRuntime

/**
 * Isolated Jetpack Preferences DataStore bridge facade. Loaded by the JVM only when the host
 * includes `androidx.datastore:datastore-preferences` and explicitly calls this facade.
 */
public object DroidMcpDataStore {
    /**
     * Registers a Jetpack Preferences [DataStore] instance for live inspection and mutation under [name].
     */
    public fun register(
        name: String,
        dataStore: DataStore<Preferences>,
    ) {
        DroidMcpRuntime.registerDataStore(name = name, dataStore = dataStore)
    }

    /**
     * Unregisters a previously registered Preferences DataStore identified by [name].
     */
    public fun unregister(name: String) {
        DroidMcpRuntime.unregisterDataStore(name = name)
    }
}
