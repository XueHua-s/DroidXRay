package io.droidxray.internal.probes.kv

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.doublePreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import io.droidxray.internal.util.SafeCatcher
import kotlinx.coroutines.flow.first

/**
 * Isolated Jetpack Preferences DataStore bridge. This is the ONLY file in `probes.kv` that
 * imports `androidx.datastore.*` or `kotlinx.coroutines.flow.*`, loaded only after
 * `ClassPresenceGate` confirms all required classes are present.
 */
internal class DataStoreKvBridge(
    private val registeredDataStoresProvider: () -> Map<String, Any>,
) : KvEngineAdapter {
    override val engine: KvEngine = KvEngine.DATASTORE

    override fun listStores(): List<KvStoreInfo> {
        val registered = registeredDataStoresProvider()
        if (registered.isEmpty()) {
            return listOf(
                KvStoreInfo(
                    engine = KvEngine.DATASTORE,
                    storeName = "",
                    available = false,
                    entryCount = 0,
                    note = "No Preferences DataStore registered via DroidXRayDataStore.register()",
                ),
            )
        }
        val stores = ArrayList<KvStoreInfo>(registered.size)
        for (name in registered.keys.sorted()) {
            val ds = castDataStore(registered[name]) ?: continue
            val prefsResult = SafeCatcher.runSuspendIsolated { ds.data.first() }
            val count = prefsResult.getOrNull()?.asMap()?.size ?: 0
            val failureNote = prefsResult.exceptionOrNull()?.let { it.message ?: it.javaClass.simpleName }
            stores.add(
                KvStoreInfo(
                    engine = KvEngine.DATASTORE,
                    storeName = name,
                    available = prefsResult.isSuccess,
                    entryCount = count,
                    note = failureNote,
                ),
            )
        }
        return stores
    }

    override fun listKeys(
        storeName: String,
        keyContains: String?,
        offset: Int,
        limit: Int,
    ): KvAdapterResult<KvKeysPage> {
        val ds =
            resolveDataStore(storeName)
                ?: return KvAdapterResult.fail(
                    code = KvSupport.ERR_STORE_NOT_FOUND,
                    message =
                        "DataStore '$storeName' is not registered. " +
                            "Call DroidXRayDataStore.register(\"$storeName\", dataStore) first.",
                )
        return SafeCatcher
            .runSuspendIsolated { ds.data.first() }
            .fold(
                onSuccess = { prefs ->
                    val rawMap = prefs.asMap()
                    val entries = ArrayList<KvEntry>(rawMap.size)
                    for ((prefKey, value) in rawMap) {
                        entries.add(toKvEntry(prefKey.name, value))
                    }
                    KvAdapterResult.ok(
                        KvSupport.paginateEntries(
                            engine = KvEngine.DATASTORE,
                            storeName = storeName,
                            allEntries = entries,
                            keyContains = keyContains,
                            offset = offset,
                            limit = limit,
                        ),
                    )
                },
                onFailure = { err ->
                    KvAdapterResult.fail(
                        code = KvSupport.ERR_KV_OPERATION_FAILED,
                        message = "Failed to read DataStore '$storeName'.",
                        detail = err.message ?: err.javaClass.simpleName,
                    )
                },
            )
    }

    override fun mutate(request: KvMutationRequest): KvAdapterResult<Unit> {
        val ds =
            resolveDataStore(request.storeName)
                ?: return KvAdapterResult.fail(
                    code = KvSupport.ERR_STORE_NOT_FOUND,
                    message =
                        "DataStore '${request.storeName}' is not registered. " +
                            "Call DroidXRayDataStore.register(\"${request.storeName}\", dataStore) first.",
                )
        return SafeCatcher
            .runSuspendIsolated {
                ds.edit { mutablePrefs ->
                    DataStoreMutationLogic.applyMutation(
                        tx = MutablePreferencesTransaction(mutablePrefs),
                        request = request,
                    )
                }
            }.fold(
                onSuccess = { KvAdapterResult.ok(Unit) },
                onFailure = { err ->
                    KvAdapterResult.fail(
                        code = KvSupport.ERR_KV_OPERATION_FAILED,
                        message = "Failed to mutate DataStore '${request.storeName}'.",
                        detail = err.message ?: err.javaClass.simpleName,
                    )
                },
            )
    }

    private fun resolveDataStore(storeName: String): DataStore<Preferences>? {
        val raw = registeredDataStoresProvider()[storeName]
        return castDataStore(raw)
    }

    @Suppress("UNCHECKED_CAST")
    private fun castDataStore(raw: Any?): DataStore<Preferences>? = raw as? DataStore<Preferences>

    private fun toKvEntry(
        keyName: String,
        value: Any,
    ): KvEntry {
        val type =
            when (value) {
                is String -> KvValueType.STRING.wireValue
                is Int -> KvValueType.INT.wireValue
                is Long -> KvValueType.LONG.wireValue
                is Float -> KvValueType.FLOAT.wireValue
                is Double -> KvValueType.DOUBLE.wireValue
                is Boolean -> KvValueType.BOOLEAN.wireValue
                is Set<*> -> KvValueType.STRING_SET.wireValue
                else -> KvValueType.STRING.wireValue
            }
        return KvEntry(key = keyName, valueType = type, value = value)
    }

    private class MutablePreferencesTransaction(
        private val prefs: MutablePreferences,
    ) : TypedPreferencesTransaction {
        override fun keysWithName(name: String): List<Any> = prefs.asMap().keys.filter { key -> key.name == name }

        override fun removeKey(keyToken: Any) {
            val prefKey = keyToken as? Preferences.Key<*> ?: return
            prefs.remove(prefKey)
        }

        @Suppress("UNCHECKED_CAST")
        override fun putTyped(
            name: String,
            valueType: KvValueType,
            value: Any,
        ) {
            when (valueType) {
                KvValueType.STRING -> prefs[stringPreferencesKey(name)] = value as String
                KvValueType.INT -> prefs[intPreferencesKey(name)] = value as Int
                KvValueType.LONG -> prefs[longPreferencesKey(name)] = value as Long
                KvValueType.FLOAT -> prefs[floatPreferencesKey(name)] = value as Float
                KvValueType.DOUBLE -> prefs[doublePreferencesKey(name)] = value as Double
                KvValueType.BOOLEAN -> prefs[booleanPreferencesKey(name)] = value as Boolean
                KvValueType.STRING_SET -> prefs[stringSetPreferencesKey(name)] = LinkedHashSet(value as Set<String>)
            }
        }

        override fun clear() {
            prefs.clear()
        }
    }
}
