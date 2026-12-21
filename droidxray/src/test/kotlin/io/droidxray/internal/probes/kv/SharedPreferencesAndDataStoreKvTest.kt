package io.droidxray.internal.probes.kv

import android.content.SharedPreferences
import android.content.SharedPreferences.OnSharedPreferenceChangeListener
import io.droidxray.internal.mcp.McpTool
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class SharedPreferencesAndDataStoreKvTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    @Test
    fun sharedPreferences_discoversStoresSupportsNativeTypesAndRejectsDouble() {
        val prefsDir = tempFolder.newFolder("shared_prefs")
        File(prefsDir, "auth.xml").writeText("<map/>")
        File(prefsDir, "flags.xml").writeText("<map/>")
        File(prefsDir, "ignored.bak").writeText("skip")

        val backingStores = LinkedHashMap<String, FakeSharedPreferences>()
        val spAdapter =
            SharedPreferencesKvAdapter(
                sharedPrefsDirProvider = { prefsDir },
                openPreferences = { name -> backingStores.getOrPut(name) { FakeSharedPreferences() } },
            )
        val module = KvProbeModule(adapters = mapOf(KvEngine.SP to spAdapter))
        val listTool = findTool(module, KvProbeModule.TOOL_LIST_STORES_AND_KEYS)
        val mutateTool = findTool(module, KvProbeModule.TOOL_MUTATE_ENTRY)

        val storesJson = JSONObject(listTool.handler.execute(JSONObject().put("engine", "SP")).text)
        val stores = storesJson.getJSONArray("stores")
        assertEquals(2, stores.length())
        assertEquals("auth", stores.getJSONObject(0).getString("storeName"))
        assertEquals("flags", stores.getJSONObject(1).getString("storeName"))

        // Mutate all 6 native SharedPreferences types
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "token", "STRING", "abc123")
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "retries", "INT", 3)
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "expiresAt", "LONG", 1735689600000L)
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "ratio", "FLOAT", 0.75)
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "loggedIn", "BOOLEAN", true)
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "roles", "STRING_SET", JSONArray().put("admin").put("dev"))

        // Reject DOUBLE with exact contract error code & message (docs/06 §2.11)
        val doubleResult =
            mutateTool.handler.execute(
                JSONObject()
                    .put("engine", "SP")
                    .put("storeName", "auth")
                    .put("action", "SET")
                    .put("key", "balance")
                    .put("valueType", "DOUBLE")
                    .put("value", 99.95),
            )
        assertTrue(doubleResult.isError)
        val doubleErr = JSONObject(doubleResult.text)
        assertEquals(KvSupport.ERR_UNSUPPORTED_VALUE_TYPE, doubleErr.getString("errorCode"))
        assertEquals(SharedPreferencesKvAdapter.UNSUPPORTED_DOUBLE_MESSAGE, doubleErr.getString("message"))
    }

    @Test
    fun sharedPreferences_paginatesFiltersRemovesAndClears() {
        val prefsDir = tempFolder.newFolder("shared_prefs_ops")
        File(prefsDir, "auth.xml").writeText("<map/>")
        val backingStores = LinkedHashMap<String, FakeSharedPreferences>()
        val spAdapter =
            SharedPreferencesKvAdapter(
                sharedPrefsDirProvider = { prefsDir },
                openPreferences = { name -> backingStores.getOrPut(name) { FakeSharedPreferences() } },
            )
        val module = KvProbeModule(adapters = mapOf(KvEngine.SP to spAdapter))
        val listTool = findTool(module, KvProbeModule.TOOL_LIST_STORES_AND_KEYS)
        val mutateTool = findTool(module, KvProbeModule.TOOL_MUTATE_ENTRY)

        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "token", "STRING", "abc123")
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "retries", "INT", 3)
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "expiresAt", "LONG", 1735689600000L)
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "ratio", "FLOAT", 0.75)
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "loggedIn", "BOOLEAN", true)
        assertMutateSuccess(mutateTool, "SP", "auth", "SET", "roles", "STRING_SET", JSONArray().put("admin").put("dev"))

        // Paginate and filter keys
        val page1 =
            JSONObject(
                listTool.handler
                    .execute(
                        JSONObject()
                            .put("engine", "SP")
                            .put("storeName", "auth")
                            .put("limit", 4)
                            .put("offset", 0),
                    ).text,
            )
        assertEquals(6, page1.getInt("totalKeys"))
        assertTrue(page1.getBoolean("hasMore"))
        assertEquals(4, page1.getJSONArray("entries").length())

        val filtered =
            JSONObject(
                listTool.handler
                    .execute(
                        JSONObject()
                            .put("engine", "SP")
                            .put("storeName", "auth")
                            .put("keyContains", "ROL"),
                    ).text,
            )
        assertEquals(1, filtered.getInt("totalKeys"))
        assertEquals("STRING_SET", filtered.getJSONArray("entries").getJSONObject(0).getString("valueType"))

        // Remove and clear
        val removeRes =
            mutateTool.handler.execute(
                JSONObject()
                    .put("engine", "SP")
                    .put("storeName", "auth")
                    .put("action", "REMOVE")
                    .put("key", "token"),
            )
        assertFalse(removeRes.isError)
        assertEquals(5, backingStores["auth"]!!.all.size)

        val clearRes =
            mutateTool.handler.execute(
                JSONObject()
                    .put("engine", "SP")
                    .put("storeName", "auth")
                    .put("action", "CLEAR_STORE"),
            )
        assertFalse(clearRes.isError)
        assertEquals(0, backingStores["auth"]!!.all.size)
    }

    @Test
    fun dataStore_supportsDoubleAndReplacesHeterogeneousSameNameKey() {
        val fakeDataStore = FakeTypedDataStoreAdapter()
        fakeDataStore.registerStore("settings")
        val module = KvProbeModule(adapters = mapOf(KvEngine.DATASTORE to fakeDataStore))
        val listTool = findTool(module, KvProbeModule.TOOL_LIST_STORES_AND_KEYS)
        val mutateTool = findTool(module, KvProbeModule.TOOL_MUTATE_ENTRY)

        // Write INT "counter" = 10
        assertMutateSuccess(mutateTool, "DATASTORE", "settings", "SET", "counter", "INT", 10)
        // Overwrite same name with STRING "counter" = "ten" -> must remove old INT key!
        assertMutateSuccess(mutateTool, "DATASTORE", "settings", "SET", "counter", "STRING", "ten")
        // Overwrite same name with DOUBLE "counter" = 10.5 -> must remove old STRING key!
        assertMutateSuccess(mutateTool, "DATASTORE", "settings", "SET", "counter", "DOUBLE", 10.5)

        val entriesJson =
            JSONObject(
                listTool.handler
                    .execute(
                        JSONObject()
                            .put("engine", "DATASTORE")
                            .put("storeName", "settings"),
                    ).text,
            )
        assertEquals(1, entriesJson.getInt("totalKeys"))
        val entry = entriesJson.getJSONArray("entries").getJSONObject(0)
        assertEquals("counter", entry.getString("key"))
        assertEquals("DOUBLE", entry.getString("valueType"))
        assertEquals(10.5, entry.getDouble("value"), 0.0001)

        // REMOVE deletes key regardless of its current type
        val removeRes =
            mutateTool.handler.execute(
                JSONObject()
                    .put("engine", "DATASTORE")
                    .put("storeName", "settings")
                    .put("action", "REMOVE")
                    .put("key", "counter"),
            )
        assertFalse(removeRes.isError)
        val afterRemove =
            JSONObject(
                listTool.handler
                    .execute(
                        JSONObject()
                            .put("engine", "DATASTORE")
                            .put("storeName", "settings"),
                    ).text,
            )
        assertEquals(0, afterRemove.getInt("totalKeys"))
    }

    @Test
    fun dataStoreAbsentFromClasspath_degradesGracefullyAsUnavailable() {
        val module = KvProbeModule(context = null, registeredDataStoresProvider = { emptyMap() })
        val listTool = findTool(module, KvProbeModule.TOOL_LIST_STORES_AND_KEYS)

        val stores =
            JSONObject(listTool.handler.execute(JSONObject().put("engine", "DATASTORE")).text)
                .getJSONArray("stores")
        assertEquals(1, stores.length())
        assertFalse(stores.getJSONObject(0).getBoolean("available"))
        assertTrue(stores.getJSONObject(0).getString("note").contains("UNAVAILABLE"))

        val readErr =
            listTool.handler.execute(
                JSONObject()
                    .put("engine", "DATASTORE")
                    .put("storeName", "settings"),
            )
        assertTrue(readErr.isError)
        assertEquals(KvSupport.ERR_ENGINE_UNAVAILABLE, JSONObject(readErr.text).getString("errorCode"))
    }

    private fun assertMutateSuccess(
        tool: McpTool,
        engine: String,
        storeName: String,
        action: String,
        key: String,
        valueType: String,
        value: Any,
    ) {
        val res =
            tool.handler.execute(
                JSONObject()
                    .put("engine", engine)
                    .put("storeName", storeName)
                    .put("action", action)
                    .put("key", key)
                    .put("valueType", valueType)
                    .put("value", value),
            )
        assertFalse("Expected success for $engine/$key: ${res.text}", res.isError)
        val json = JSONObject(res.text)
        assertTrue(json.getBoolean("success"))
        assertEquals(engine, json.getString("engine"))
        assertEquals(storeName, json.getString("storeName"))
        assertEquals(action, json.getString("action"))
        assertEquals(key, json.getString("key"))
        assertEquals(valueType, json.getString("valueType"))
    }

    private fun findTool(
        module: KvProbeModule,
        name: String,
    ): McpTool = module.tools().first { it.name == name }

    /**
     * Simulates Jetpack Preferences DataStore's typed `Preferences.Key<T>` identity where
     * `(name, INT)` and `(name, STRING)` are distinct map keys unless explicitly removed.
     */
    private class FakeTypedDataStoreAdapter : KvEngineAdapter {
        private class TypedKey(
            val name: String,
            val type: KvValueType,
        ) {
            override fun equals(other: Any?): Boolean = other is TypedKey && other.name == name && other.type == type

            override fun hashCode(): Int = 31 * name.hashCode() + type.hashCode()
        }

        private val stores = LinkedHashMap<String, LinkedHashMap<TypedKey, Any>>()

        override val engine: KvEngine = KvEngine.DATASTORE

        fun registerStore(name: String) {
            stores.putIfAbsent(name, LinkedHashMap())
        }

        override fun listStores(): List<KvStoreInfo> =
            stores.entries.sortedBy { it.key }.map { (name, map) ->
                KvStoreInfo(KvEngine.DATASTORE, name, available = true, entryCount = map.size)
            }

        override fun listKeys(
            storeName: String,
            keyContains: String?,
            offset: Int,
            limit: Int,
        ): KvAdapterResult<KvKeysPage> {
            val map =
                stores[storeName]
                    ?: return KvAdapterResult.fail(KvSupport.ERR_STORE_NOT_FOUND, "Not found")
            val entries =
                map.entries.map { (typedKey, value) ->
                    KvEntry(key = typedKey.name, valueType = typedKey.type.wireValue, value = value)
                }
            return KvAdapterResult.ok(
                KvSupport.paginateEntries(KvEngine.DATASTORE, storeName, entries, keyContains, offset, limit),
            )
        }

        override fun mutate(request: KvMutationRequest): KvAdapterResult<Unit> {
            val map =
                stores[request.storeName]
                    ?: return KvAdapterResult.fail(KvSupport.ERR_STORE_NOT_FOUND, "Not found")
            val tx =
                object : TypedPreferencesTransaction {
                    override fun keysWithName(name: String): List<Any> = map.keys.filter { it.name == name }

                    override fun removeKey(keyToken: Any) {
                        map.remove(keyToken as TypedKey)
                    }

                    override fun putTyped(
                        name: String,
                        valueType: KvValueType,
                        value: Any,
                    ) {
                        map[TypedKey(name, valueType)] = value
                    }

                    override fun clear() {
                        map.clear()
                    }
                }
            DataStoreMutationLogic.applyMutation(tx, request)
            return KvAdapterResult.ok(Unit)
        }
    }

    private class FakeSharedPreferences : SharedPreferences {
        private val data = LinkedHashMap<String, Any?>()

        override fun getAll(): MutableMap<String, *> = LinkedHashMap(data)

        override fun getString(
            key: String?,
            defValue: String?,
        ): String? = (data[key] as? String) ?: defValue

        @Suppress("UNCHECKED_CAST")
        override fun getStringSet(
            key: String?,
            defValues: MutableSet<String>?,
        ): MutableSet<String>? = (data[key] as? Set<String>)?.toMutableSet() ?: defValues

        override fun getInt(
            key: String?,
            defValue: Int,
        ): Int = (data[key] as? Int) ?: defValue

        override fun getLong(
            key: String?,
            defValue: Long,
        ): Long = (data[key] as? Long) ?: defValue

        override fun getFloat(
            key: String?,
            defValue: Float,
        ): Float = (data[key] as? Float) ?: defValue

        override fun getBoolean(
            key: String?,
            defValue: Boolean,
        ): Boolean = (data[key] as? Boolean) ?: defValue

        override fun contains(key: String?): Boolean = data.containsKey(key)

        override fun edit(): SharedPreferences.Editor = FakeEditor()

        override fun registerOnSharedPreferenceChangeListener(listener: OnSharedPreferenceChangeListener?) {
            listeners.add(listener)
        }

        override fun unregisterOnSharedPreferenceChangeListener(listener: OnSharedPreferenceChangeListener?) {
            listeners.remove(listener)
        }

        private val listeners = mutableListOf<OnSharedPreferenceChangeListener?>()

        private inner class FakeEditor : SharedPreferences.Editor {
            private var cleared = false
            private val pending = LinkedHashMap<String, Any?>()
            private val removals = LinkedHashSet<String>()

            override fun putString(
                key: String?,
                value: String?,
            ): SharedPreferences.Editor = apply { if (key != null) pending[key] = value }

            override fun putStringSet(
                key: String?,
                values: MutableSet<String>?,
            ): SharedPreferences.Editor = apply { if (key != null) pending[key] = values?.let { LinkedHashSet(it) } }

            override fun putInt(
                key: String?,
                value: Int,
            ): SharedPreferences.Editor = apply { if (key != null) pending[key] = value }

            override fun putLong(
                key: String?,
                value: Long,
            ): SharedPreferences.Editor = apply { if (key != null) pending[key] = value }

            override fun putFloat(
                key: String?,
                value: Float,
            ): SharedPreferences.Editor = apply { if (key != null) pending[key] = value }

            override fun putBoolean(
                key: String?,
                value: Boolean,
            ): SharedPreferences.Editor = apply { if (key != null) pending[key] = value }

            override fun remove(key: String?): SharedPreferences.Editor = apply { if (key != null) removals.add(key) }

            override fun clear(): SharedPreferences.Editor = apply { cleared = true }

            override fun commit(): Boolean {
                if (cleared) {
                    data.clear()
                }
                for (k in removals) {
                    data.remove(k)
                }
                for ((k, v) in pending) {
                    if (v == null) data.remove(k) else data[k] = v
                }
                return true
            }

            override fun apply() {
                commit()
            }
        }
    }
}
