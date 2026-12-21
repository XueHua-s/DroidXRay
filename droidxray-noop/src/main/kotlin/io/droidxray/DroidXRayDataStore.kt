package io.droidxray

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences

/**
 * Release no-op mirror of [DroidXRayDataStore]. Registration calls are erased by R8 via `consumer-rules.pro`.
 */
@Suppress("UNUSED_PARAMETER", "UnusedParameter")
public object DroidXRayDataStore {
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
