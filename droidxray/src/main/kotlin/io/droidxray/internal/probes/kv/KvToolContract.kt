package io.droidxray.internal.probes.kv

import io.droidxray.internal.mcp.McpTool
import io.droidxray.internal.mcp.McpToolAnnotations
import io.droidxray.internal.mcp.McpToolResult
import io.droidxray.internal.util.JsonHelpers
import io.droidxray.internal.util.optStrictIntInRange
import io.droidxray.internal.util.optStringOrNull
import org.json.JSONArray
import org.json.JSONObject

internal class KvListKeysRequest(
    val engine: KvEngine,
    val storeName: String,
    val keyContains: String?,
    val limit: Int,
    val offset: Int,
)

/**
 * MCP wire contract for Domain 4 (`kv_list_stores_and_keys`, `kv_mutate_entry`).
 *
 * Owns tool JSON Schemas and cross-field argument validation together so parameter contract
 * changes stay in one file and [KvProbeModule] receives strongly typed requests with invariants
 * (such as `storeName` requiring a valid `engine`) already enforced.
 */
internal object KvToolContract {
    internal const val TOOL_LIST_STORES_AND_KEYS: String = "kv_list_stores_and_keys"
    internal const val TOOL_MUTATE_ENTRY: String = "kv_mutate_entry"

    internal const val DEFAULT_KEY_LIMIT: Int = 100
    internal const val MAX_KEY_LIMIT: Int = 300

    private const val DESC_LIST_STORES_AND_KEYS: String =
        "List available Key-Value stores across SharedPreferences (SP), Preferences DataStore, " +
            "and Tencent MMKV, or paginate keys and typed values for a specific engine and storeName."

    private const val DESC_MUTATE_ENTRY: String =
        "Set, remove, or clear entries in SharedPreferences, Preferences DataStore, or MMKV, " +
            "updating live host listeners immediately."

    internal fun createTools(
        onListStores: (engine: KvEngine?) -> McpToolResult,
        onListKeys: (KvListKeysRequest) -> McpToolResult,
        onMutate: (KvMutationRequest) -> McpToolResult,
    ): List<McpTool> =
        listOf(
            McpTool(
                name = TOOL_LIST_STORES_AND_KEYS,
                description = DESC_LIST_STORES_AND_KEYS,
                inputSchema = buildListInputSchema(),
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { args ->
                    when (val parsed = parseListRequest(args)) {
                        is ParsedListAction.Error -> parsed.result
                        is ParsedListAction.ListStores -> onListStores(parsed.engine)
                        is ParsedListAction.ListKeys -> onListKeys(parsed.request)
                    }
                },
            ),
            McpTool(
                name = TOOL_MUTATE_ENTRY,
                description = DESC_MUTATE_ENTRY,
                inputSchema = buildMutateInputSchema(),
                annotations = McpToolAnnotations.MUTATING,
                handler = { args ->
                    val parsed = parseMutationRequest(args)
                    parsed.error ?: onMutate(requireNotNull(parsed.request))
                },
            ),
        )

    private fun parseListRequest(arguments: JSONObject): ParsedListAction {
        val engineArg = arguments.optStringOrNull("engine")?.trim()?.takeIf { it.isNotEmpty() }
        val engine = engineArg?.let { KvEngine.fromWire(it) }
        val storeName = arguments.optStringOrNull("storeName")?.trim()?.takeIf { it.isNotEmpty() }
        val limit = arguments.optStrictIntInRange("limit", DEFAULT_KEY_LIMIT, 1, MAX_KEY_LIMIT)
        val offset = arguments.optStrictIntInRange("offset", 0, 0, Int.MAX_VALUE)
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
            return ParsedListAction.Error(validationError)
        }
        if (storeName == null) {
            return ParsedListAction.ListStores(engine)
        }
        val keyContains = arguments.optStringOrNull("keyContains")?.takeIf { it.isNotEmpty() }
        return ParsedListAction.ListKeys(
            KvListKeysRequest(
                engine = requireNotNull(engine),
                storeName = storeName,
                keyContains = keyContains,
                limit = requireNotNull(limit),
                offset = requireNotNull(offset),
            ),
        )
    }

    private fun parseMutationRequest(arguments: JSONObject): ParsedMutation {
        val rawEngine = arguments.optStringOrNull("engine")?.trim()
        val engine = if (rawEngine.isNullOrEmpty()) null else KvEngine.fromWire(rawEngine)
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

    private sealed class ParsedListAction {
        class Error(
            val result: McpToolResult,
        ) : ParsedListAction()

        class ListStores(
            val engine: KvEngine?,
        ) : ParsedListAction()

        class ListKeys(
            val request: KvListKeysRequest,
        ) : ParsedListAction()
    }

    private class ParsedMutation(
        val request: KvMutationRequest? = null,
        val error: McpToolResult? = null,
    )
}
