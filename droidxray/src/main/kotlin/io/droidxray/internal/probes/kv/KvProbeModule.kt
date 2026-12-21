package io.droidxray.internal.probes.kv

import android.content.Context
import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.ClassPresenceGate
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.SafeCatcher
import io.droidxray.internal.util.optIntOrNull
import io.droidxray.internal.util.optStringOrNull
import org.json.JSONArray
import org.json.JSONObject

/**
 * Domain 4 (Key-Value Unified Storage) MCP probe module exposing `kv_list_stores_and_keys` and
 * `kv_mutate_entry` across `SharedPreferences`, `Preferences DataStore`, and `Tencent MMKV`.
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
        listOf(
            McpTool(
                name = TOOL_LIST_STORES_AND_KEYS,
                description = DESC_LIST_STORES_AND_KEYS,
                inputSchema = buildListInputSchema(),
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { args -> handleListStoresAndKeys(args) },
            ),
            McpTool(
                name = TOOL_MUTATE_ENTRY,
                description = DESC_MUTATE_ENTRY,
                inputSchema = buildMutateInputSchema(),
                annotations = McpToolAnnotations.MUTATING,
                handler = { args -> handleMutateEntry(args) },
            ),
        )

    internal fun discoverMmkvStoreNames(): List<String> =
        SafeCatcher.runIsolatedOrDefault(emptyList()) {
            mmkvStoreNamesResolver()
        }

    private fun handleListStoresAndKeys(arguments: JSONObject): McpToolResult {
        val parsed = parseListRequest(arguments)
        if (parsed.error != null) {
            return parsed.error
        }
        val req = parsed.request!!
        if (req.storeName == null) {
            return listStores(req.engine)
        }
        val adapter = adapterResolver(req.engine!!)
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

    private fun parseListRequest(arguments: JSONObject): ParsedList {
        val engineArg = arguments.optStringOrNull("engine")?.trim()?.takeIf { it.isNotEmpty() }
        val engine = engineArg?.let { KvEngine.fromWire(it) }
        val storeName = arguments.optStringOrNull("storeName")?.trim()?.takeIf { it.isNotEmpty() }
        val limit = parseBoundedInt(arguments, "limit", DEFAULT_KEY_LIMIT, 1, MAX_KEY_LIMIT)
        val offset = parseBoundedInt(arguments, "offset", 0, 0, Int.MAX_VALUE)
        val validationError =
            when {
                engineArg != null && engine == null ->
                    McpToolResult.error(
                        KvSupport.ERR_INVALID_ARGUMENT,
                        "Invalid engine '$engineArg'. Expected one of: SP, DATASTORE, MMKV.",
                    )
                storeName != null && engine == null ->
                    McpToolResult.error(
                        KvSupport.ERR_INVALID_ARGUMENT,
                        "Parameter 'engine' is required when 'storeName' is specified.",
                    )
                limit == null ->
                    McpToolResult.error(
                        KvSupport.ERR_INVALID_ARGUMENT,
                        "Parameter 'limit' must be an integer between 1 and $MAX_KEY_LIMIT.",
                    )
                offset == null ->
                    McpToolResult.error(KvSupport.ERR_INVALID_ARGUMENT, "Parameter 'offset' must be an integer >= 0.")
                else -> null
            }
        if (validationError != null) {
            return ParsedList(error = validationError)
        }
        val keyContains = arguments.optStringOrNull("keyContains")?.takeIf { it.isNotEmpty() }
        return ParsedList(request = ListRequest(engine, storeName, keyContains, limit!!, offset!!))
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

    private fun handleMutateEntry(arguments: JSONObject): McpToolResult {
        val parsed = parseMutationRequest(arguments)
        if (parsed.error != null) {
            return parsed.error
        }
        val request = parsed.request!!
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

    private fun parseMutationRequest(arguments: JSONObject): ParsedMutation {
        val rawEngine = arguments.optStringOrNull("engine")?.trim()
        val engine =
            if (rawEngine.isNullOrEmpty()) null else KvEngine.fromWire(rawEngine)
        if (engine == null) {
            return ParsedMutation(
                error =
                    McpToolResult.error(
                        KvSupport.ERR_INVALID_ARGUMENT,
                        "Invalid or missing 'engine'. Expected one of: SP, DATASTORE, MMKV.",
                    ),
            )
        }
        val storeName = arguments.optStringOrNull("storeName")?.trim()
        if (storeName.isNullOrEmpty()) {
            return ParsedMutation(
                error = McpToolResult.error(KvSupport.ERR_INVALID_ARGUMENT, "Missing or blank required 'storeName'."),
            )
        }
        val rawAction = arguments.optStringOrNull("action")?.trim()
        val action = if (rawAction.isNullOrEmpty()) null else KvAction.fromWire(rawAction)
        if (action == null) {
            return ParsedMutation(
                error =
                    McpToolResult.error(
                        KvSupport.ERR_INVALID_ARGUMENT,
                        "Invalid or missing 'action'. Expected one of: SET, REMOVE, CLEAR_STORE.",
                    ),
            )
        }
        return parseActionSpecificFields(arguments, engine, storeName, action)
    }

    private fun parseActionSpecificFields(
        arguments: JSONObject,
        engine: KvEngine,
        storeName: String,
        action: KvAction,
    ): ParsedMutation {
        if (action == KvAction.CLEAR_STORE) {
            return ParsedMutation(
                request = KvMutationRequest(engine, storeName, action, key = null, valueType = null, typedValue = null),
            )
        }
        val key = arguments.optStringOrNull("key")
        if (key.isNullOrEmpty()) {
            return ParsedMutation(
                error =
                    McpToolResult.error(
                        KvSupport.ERR_INVALID_ARGUMENT,
                        "Parameter 'key' is required for ${action.wireValue}.",
                    ),
            )
        }
        return if (action == KvAction.REMOVE) {
            ParsedMutation(
                request = KvMutationRequest(engine, storeName, action, key = key, valueType = null, typedValue = null),
            )
        } else {
            parseSetFields(arguments, engine, storeName, key)
        }
    }

    private fun parseSetFields(
        arguments: JSONObject,
        engine: KvEngine,
        storeName: String,
        key: String,
    ): ParsedMutation {
        val rawType = arguments.optStringOrNull("valueType")?.trim()
        val valueType = if (rawType.isNullOrEmpty()) null else KvValueType.fromWire(rawType)
        if (valueType == null) {
            return ParsedMutation(
                error =
                    McpToolResult.error(
                        KvSupport.ERR_INVALID_ARGUMENT,
                        "Invalid or missing 'valueType'. Expected STRING, INT, LONG, FLOAT, " +
                            "DOUBLE, BOOLEAN, or STRING_SET.",
                    ),
            )
        }
        val rawValue = if (arguments.has("value") && !arguments.isNull("value")) arguments.opt("value") else null
        val parsedValue = KvSupport.parseTypedValue(valueType, rawValue)
        if (!parsedValue.isSuccess) {
            return ParsedMutation(
                error =
                    McpToolResult.error(
                        parsedValue.errorCode ?: KvSupport.ERR_INVALID_ARGUMENT,
                        parsedValue.errorMessage ?: "Invalid 'value' for ${valueType.wireValue}.",
                    ),
            )
        }
        return ParsedMutation(
            request = KvMutationRequest(engine, storeName, KvAction.SET, key, valueType, parsedValue.value),
        )
    }

    private class ListRequest(
        val engine: KvEngine?,
        val storeName: String?,
        val keyContains: String?,
        val limit: Int,
        val offset: Int,
    )

    private class ParsedList(
        val request: ListRequest? = null,
        val error: McpToolResult? = null,
    )

    private fun parseBoundedInt(
        arguments: JSONObject,
        key: String,
        default: Int,
        min: Int,
        max: Int,
    ): Int? {
        if (!arguments.has(key) || arguments.isNull(key)) {
            return default
        }
        val parsed = arguments.optIntOrNull(key) ?: return null
        return if (parsed in min..max) parsed else null
    }

    private class ParsedMutation(
        val request: KvMutationRequest? = null,
        val error: McpToolResult? = null,
    )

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
        internal const val TOOL_LIST_STORES_AND_KEYS: String = "kv_list_stores_and_keys"
        internal const val TOOL_MUTATE_ENTRY: String = "kv_mutate_entry"

        internal const val DEFAULT_KEY_LIMIT: Int = 100
        internal const val MAX_KEY_LIMIT: Int = 300

        private const val CLASS_DATASTORE_PREFS: String = "androidx.datastore.preferences.core.Preferences"
        private const val CLASS_DATASTORE: String = "androidx.datastore.core.DataStore"
        private const val CLASS_COROUTINE_FLOW: String = "kotlinx.coroutines.flow.Flow"
        private const val CLASS_MMKV: String = "com.tencent.mmkv.MMKV"

        private const val DESC_LIST_STORES_AND_KEYS: String =
            "List available Key-Value stores across SharedPreferences (SP), Preferences DataStore, " +
                "and Tencent MMKV, or paginate keys and typed values for a specific engine and storeName."

        private const val DESC_MUTATE_ENTRY: String =
            "Set, remove, or clear entries in SharedPreferences, Preferences DataStore, or MMKV, " +
                "updating live host listeners immediately."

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

        private fun createDataStoreBridge(registeredDataStoresProvider: () -> Map<String, Any>): KvEngineAdapter =
            DataStoreKvBridge(registeredDataStoresProvider)

        private fun createMmkvBridge(): MmkvKvBridge = MmkvKvBridge()

        private fun buildListInputSchema(): JSONObject =
            JsonHelpers.obj {
                put("type", "object")
                putObject("properties") {
                    putObject("engine") {
                        put("type", "string")
                        put("enum", JsonHelpers.stringArray(listOf("SP", "DATASTORE", "MMKV")))
                    }
                    putObject("storeName") { put("type", "string") }
                    putObject("keyContains") { put("type", "string") }
                    putObject("limit") {
                        put("type", "integer")
                        put("minimum", 1)
                        put("maximum", MAX_KEY_LIMIT)
                        put("default", DEFAULT_KEY_LIMIT)
                    }
                    putObject("offset") {
                        put("type", "integer")
                        put("minimum", 0)
                        put("default", 0)
                    }
                }
            }

        private fun buildMutateInputSchema(): JSONObject =
            JsonHelpers.obj {
                put("type", "object")
                putObject("properties") {
                    putObject("engine") {
                        put("type", "string")
                        put("enum", JsonHelpers.stringArray(listOf("SP", "DATASTORE", "MMKV")))
                    }
                    putObject("storeName") { put("type", "string") }
                    putObject("action") {
                        put("type", "string")
                        put("enum", JsonHelpers.stringArray(listOf("SET", "REMOVE", "CLEAR_STORE")))
                    }
                    putObject("key") { put("type", "string") }
                    putObject("valueType") {
                        put("type", "string")
                        put(
                            "enum",
                            JsonHelpers.stringArray(
                                listOf("STRING", "INT", "LONG", "FLOAT", "DOUBLE", "BOOLEAN", "STRING_SET"),
                            ),
                        )
                    }
                    putObject("value") {}
                }
                put("required", JSONArray().put("engine").put("storeName").put("action"))
            }
    }
}
