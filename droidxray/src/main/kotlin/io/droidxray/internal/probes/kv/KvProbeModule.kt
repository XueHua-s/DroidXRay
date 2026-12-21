package io.droidxray.internal.probes.kv

import android.content.Context
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.ClassPresenceGate
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher

/**
 * Domain 4 (Key-Value Unified Storage) probe coordinator routing operations across
 * `SharedPreferences`, `Preferences DataStore`, and `Tencent MMKV`. Tool schemas and argument
 * validation live in [KvToolContract].
 *
 * References zero `compileOnly` types in its signature or imports; optional engine bridges are
 * loaded lazily behind [ClassPresenceGate].
 */
internal class KvProbeModule private constructor(
    private val adapterResolver: (KvEngine) -> KvEngineAdapter,
    private val mmkvStoreNamesResolver: () -> List<String>,
) {
    internal constructor(
        context: Context?,
        registeredDataStoresProvider: () -> Map<String, Any>,
    ) : this(
        adapterResolver = { engine ->
            resolveRuntimeAdapter(engine, context, registeredDataStoresProvider)
        },
        mmkvStoreNamesResolver = { discoverRuntimeMmkvStoreNames() },
    )

    internal constructor(
        adapters: Map<KvEngine, KvEngineAdapter>,
        mmkvStoreNamesProvider: () -> List<String> = { emptyList() },
    ) : this(
        adapterResolver = { engine ->
            adapters[engine]
                ?: UnavailableKvAdapter(
                    engine = engine,
                    note = "${engine.wireValue} engine is not configured.",
                )
        },
        mmkvStoreNamesResolver = mmkvStoreNamesProvider,
    )

    internal fun tools(): List<McpTool> =
        KvToolContract.createTools(
            onListStores = ::listStores,
            onListKeys = ::handleListKeys,
            onMutate = ::handleMutateEntry,
        )

    internal fun discoverMmkvStoreNames(): List<String> =
        SafeCatcher.runIsolatedOrDefault(emptyList()) {
            mmkvStoreNamesResolver()
        }

    private fun handleListKeys(req: KvListKeysRequest): McpToolResult {
        val adapter = adapterResolver(req.engine)
        val result = adapter.listKeys(req.storeName, req.keyContains, req.offset, req.limit)
        return if (result.isSuccess && result.value != null) {
            McpToolResult.success(result.value.toJson())
        } else {
            McpToolResult.error(
                code = result.errorCode ?: KvSupport.ERR_KV_OPERATION_FAILED,
                message = result.errorMessage ?: "Failed to list keys for '${req.storeName}'.",
                detail = result.detail,
            )
        }
    }

    private fun listStores(filterEngine: KvEngine?): McpToolResult {
        val engines =
            if (filterEngine != null) {
                listOf(filterEngine)
            } else {
                listOf(KvEngine.SP, KvEngine.DATASTORE, KvEngine.MMKV)
            }
        val stores = ArrayList<KvStoreInfo>()
        for (engine in engines) {
            val adapter = adapterResolver(engine)
            val discovered = SafeCatcher.runIsolatedOrDefault(emptyList()) { adapter.listStores() }
            stores.addAll(discovered)
        }
        val payload =
            JsonHelpers.obj {
                putArray("stores") {
                    for (info in stores) {
                        add(info.toJson())
                    }
                }
            }
        return McpToolResult.success(payload)
    }

    private fun handleMutateEntry(request: KvMutationRequest): McpToolResult {
        val adapter = adapterResolver(request.engine)
        val outcome = adapter.mutate(request)
        if (!outcome.isSuccess) {
            return McpToolResult.error(
                code = outcome.errorCode ?: KvSupport.ERR_KV_OPERATION_FAILED,
                message = outcome.errorMessage ?: "Failed to mutate KV store '${request.storeName}'.",
                detail = outcome.detail,
            )
        }
        val payload =
            JsonHelpers.obj {
                put("engine", request.engine.wireValue)
                put("storeName", request.storeName)
                put("action", request.action.wireValue)
                put("key", request.key)
                put("valueType", request.valueType?.wireValue)
                put("success", true)
            }
        return McpToolResult.success(payload)
    }

    internal class UnavailableKvAdapter(
        override val engine: KvEngine,
        private val note: String,
    ) : KvEngineAdapter {
        override fun listStores(): List<KvStoreInfo> =
            listOf(
                KvStoreInfo(
                    engine = engine,
                    storeName = "",
                    available = false,
                    entryCount = 0,
                    note = note,
                ),
            )

        override fun listKeys(
            storeName: String,
            keyContains: String?,
            offset: Int,
            limit: Int,
        ): KvAdapterResult<KvKeysPage> = KvAdapterResult.fail(KvSupport.ERR_ENGINE_UNAVAILABLE, note)

        override fun mutate(request: KvMutationRequest): KvAdapterResult<Unit> =
            KvAdapterResult.fail(KvSupport.ERR_ENGINE_UNAVAILABLE, note)
    }

    internal companion object {
        internal const val TOOL_LIST_STORES_AND_KEYS: String = KvToolContract.TOOL_LIST_STORES_AND_KEYS
        internal const val TOOL_MUTATE_ENTRY: String = KvToolContract.TOOL_MUTATE_ENTRY

        internal const val DEFAULT_KEY_LIMIT: Int = KvToolContract.DEFAULT_KEY_LIMIT
        internal const val MAX_KEY_LIMIT: Int = KvToolContract.MAX_KEY_LIMIT

        private const val CLASS_DATASTORE_PREFS: String = "androidx.datastore.preferences.core.Preferences"
        private const val CLASS_DATASTORE: String = "androidx.datastore.core.DataStore"
        private const val CLASS_COROUTINE_FLOW: String = "kotlinx.coroutines.flow.Flow"
        private const val CLASS_MMKV: String = "com.tencent.mmkv.MMKV"

        private fun resolveRuntimeAdapter(
            engine: KvEngine,
            context: Context?,
            registeredDataStoresProvider: () -> Map<String, Any>,
        ): KvEngineAdapter =
            when (engine) {
                KvEngine.SP ->
                    if (context != null) {
                        SharedPreferencesKvAdapter(context)
                    } else {
                        UnavailableKvAdapter(KvEngine.SP, "Android Context is not available.")
                    }
                KvEngine.DATASTORE ->
                    if (ClassPresenceGate.areAllPresent(CLASS_DATASTORE_PREFS, CLASS_DATASTORE, CLASS_COROUTINE_FLOW)) {
                        SafeCatcher.runIsolatedOrNull {
                            createDataStoreBridge(registeredDataStoresProvider)
                        } ?: UnavailableKvAdapter(KvEngine.DATASTORE, "Preferences DataStore bridge unavailable.")
                    } else {
                        UnavailableKvAdapter(
                            KvEngine.DATASTORE,
                            "Preferences DataStore not present on classpath (UNAVAILABLE).",
                        )
                    }
                KvEngine.MMKV ->
                    if (ClassPresenceGate.isPresent(CLASS_MMKV)) {
                        SafeCatcher.runIsolatedOrNull {
                            createMmkvBridge()
                        } ?: UnavailableKvAdapter(KvEngine.MMKV, "MMKV bridge unavailable.")
                    } else {
                        UnavailableKvAdapter(
                            KvEngine.MMKV,
                            "Tencent MMKV not present on classpath (UNAVAILABLE).",
                        )
                    }
            }

        private fun discoverRuntimeMmkvStoreNames(): List<String> {
            if (!ClassPresenceGate.isPresent(CLASS_MMKV)) {
                return emptyList()
            }
            return SafeCatcher.runIsolatedOrDefault(emptyList()) {
                createMmkvBridge().discoverStoreNames()
            }
        }

        /**
         * ART verifier boundary: kept as a separate helper behind [ClassPresenceGate] (and pinned
         * from R8 inlining via `DataStoreKvBridge.<init>` in `droidxray/proguard-rules.pro`) so
         * hosts without DataStore never verify `androidx.datastore.*` bytecode.
         */
        private fun createDataStoreBridge(registeredDataStoresProvider: () -> Map<String, Any>): KvEngineAdapter =
            DataStoreKvBridge(registeredDataStoresProvider)

        /**
         * ART verifier boundary: kept as a separate helper behind [ClassPresenceGate] (and pinned
         * from R8 inlining via `MmkvKvBridge.<init>` in `droidxray/proguard-rules.pro`) so hosts
         * without MMKV never verify `com.tencent.mmkv.*` bytecode.
         */
        private fun createMmkvBridge(): MmkvKvBridge = MmkvKvBridge()
    }
}
