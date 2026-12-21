package io.droidxray.internal.probes.kv

import io.droidxray.internal.util.JsonHelpers
import org.json.JSONArray
import org.json.JSONObject

internal enum class KvEngine(
    val wireValue: String,
) {
    SP("SP"),
    DATASTORE("DATASTORE"),
    MMKV("MMKV"),
    ;

    companion object {
        fun fromWire(raw: String): KvEngine? =
            when (raw.uppercase()) {
                "SP" -> SP
                "DATASTORE" -> DATASTORE
                "MMKV" -> MMKV
                else -> null
            }
    }
}

internal enum class KvAction(
    val wireValue: String,
) {
    SET("SET"),
    REMOVE("REMOVE"),
    CLEAR_STORE("CLEAR_STORE"),
    ;

    companion object {
        fun fromWire(raw: String): KvAction? =
            when (raw.uppercase()) {
                "SET" -> SET
                "REMOVE" -> REMOVE
                "CLEAR_STORE" -> CLEAR_STORE
                else -> null
            }
    }
}

internal enum class KvValueType(
    val wireValue: String,
) {
    STRING("STRING"),
    INT("INT"),
    LONG("LONG"),
    FLOAT("FLOAT"),
    DOUBLE("DOUBLE"),
    BOOLEAN("BOOLEAN"),
    STRING_SET("STRING_SET"),
    ;

    companion object {
        fun fromWire(raw: String): KvValueType? =
            when (raw.uppercase()) {
                "STRING" -> STRING
                "INT" -> INT
                "LONG" -> LONG
                "FLOAT" -> FLOAT
                "DOUBLE" -> DOUBLE
                "BOOLEAN" -> BOOLEAN
                "STRING_SET" -> STRING_SET
                else -> null
            }
    }
}

internal class KvStoreInfo(
    val engine: KvEngine,
    val storeName: String,
    val available: Boolean,
    val entryCount: Int,
    val note: String? = null,
) {
    fun toJson(): JSONObject =
        JsonHelpers.obj {
            put("engine", engine.wireValue)
            put("storeName", storeName)
            put("available", available)
            put("entryCount", entryCount)
            putIfNotNull("note", note)
        }
}

internal class KvEntry(
    val key: String,
    val valueType: String,
    val value: Any?,
    val typeHint: String? = null,
    val rawByteLength: Int? = null,
    val candidates: Map<String, Any?>? = null,
) {
    fun toJson(): JSONObject =
        JsonHelpers.obj {
            put("key", key)
            put("valueType", valueType)
            put("value", toJsonValue(value))
            putIfNotNull("typeHint", typeHint)
            putIfNotNull("rawByteLength", rawByteLength)
            if (candidates != null) {
                putObject("candidates") {
                    for ((candidateKey, candidateValue) in candidates) {
                        put(candidateKey, toJsonValue(candidateValue))
                    }
                }
            }
        }

    private fun toJsonValue(raw: Any?): Any =
        when (raw) {
            null -> JSONObject.NULL
            is Set<*> -> JsonHelpers.stringArray(raw.map { it.toString() }.sorted())
            is Collection<*> -> JsonHelpers.stringArray(raw.map { it.toString() })
            is Float -> if (raw.isFinite()) raw.toDouble() else raw.toString()
            is Double -> if (raw.isFinite()) raw else raw.toString()
            is Number, is Boolean, is String -> raw
            else -> raw.toString()
        }
}

internal class KvKeysPage(
    val engine: KvEngine,
    val storeName: String,
    val totalKeys: Int,
    val offset: Int,
    val limit: Int,
    val hasMore: Boolean,
    val entries: List<KvEntry>,
) {
    fun toJson(): JSONObject =
        JsonHelpers.obj {
            put("engine", engine.wireValue)
            put("storeName", storeName)
            put("totalKeys", totalKeys)
            put("offset", offset)
            put("limit", limit)
            put("hasMore", hasMore)
            putArray("entries") {
                for (entry in entries) {
                    add(entry.toJson())
                }
            }
        }
}

internal class KvMutationRequest(
    val engine: KvEngine,
    val storeName: String,
    val action: KvAction,
    val key: String?,
    val valueType: KvValueType?,
    val typedValue: Any?,
)

internal class KvAdapterResult<T> private constructor(
    val value: T?,
    val errorCode: String?,
    val errorMessage: String?,
    val detail: String?,
) {
    val isSuccess: Boolean
        get() = errorCode == null

    companion object {
        fun <T> ok(value: T): KvAdapterResult<T> =
            KvAdapterResult(
                value = value,
                errorCode = null,
                errorMessage = null,
                detail = null,
            )

        fun <T> fail(
            code: String,
            message: String,
            detail: String? = null,
        ): KvAdapterResult<T> = KvAdapterResult(value = null, errorCode = code, errorMessage = message, detail = detail)
    }
}

internal interface KvEngineAdapter {
    val engine: KvEngine

    fun listStores(): List<KvStoreInfo>

    fun listKeys(
        storeName: String,
        keyContains: String?,
        offset: Int,
        limit: Int,
    ): KvAdapterResult<KvKeysPage>

    fun mutate(request: KvMutationRequest): KvAdapterResult<Unit>
}

/**
 * Abstraction over a mutable Preferences transaction so heterogeneous same-name key replacement
 * (docs/06 §3.2) is verified deterministically in JVM unit tests without `androidx.datastore`.
 */
internal interface TypedPreferencesTransaction {
    fun keysWithName(name: String): List<Any>

    fun removeKey(keyToken: Any)

    fun putTyped(
        name: String,
        valueType: KvValueType,
        value: Any,
    )

    fun clear()
}

internal object DataStoreMutationLogic {
    internal fun applyMutation(
        tx: TypedPreferencesTransaction,
        request: KvMutationRequest,
    ) {
        when (request.action) {
            KvAction.SET -> {
                val key = requireNotNull(request.key) { "key is required for SET" }
                val valueType = requireNotNull(request.valueType) { "valueType is required for SET" }
                val value = requireNotNull(request.typedValue) { "value is required for SET" }
                // Remove any existing Preferences.Key<*> with the same name to prevent heterogeneous duplicates.
                for (existingKey in tx.keysWithName(key)) {
                    tx.removeKey(existingKey)
                }
                tx.putTyped(key, valueType, value)
            }
            KvAction.REMOVE -> {
                val key = requireNotNull(request.key) { "key is required for REMOVE" }
                for (existingKey in tx.keysWithName(key)) {
                    tx.removeKey(existingKey)
                }
            }
            KvAction.CLEAR_STORE -> {
                tx.clear()
            }
        }
    }
}

internal object KvSupport {
    internal const val ERR_INVALID_ARGUMENT: String = "ERR_INVALID_ARGUMENT"
    internal const val ERR_ENGINE_UNAVAILABLE: String = "ERR_ENGINE_UNAVAILABLE"
    internal const val ERR_STORE_NOT_FOUND: String = "ERR_STORE_NOT_FOUND"
    internal const val ERR_UNSUPPORTED_VALUE_TYPE: String = "ERR_UNSUPPORTED_VALUE_TYPE"
    internal const val ERR_KV_OPERATION_FAILED: String = "ERR_KV_OPERATION_FAILED"

    internal fun paginateEntries(
        engine: KvEngine,
        storeName: String,
        allEntries: List<KvEntry>,
        keyContains: String?,
        offset: Int,
        limit: Int,
    ): KvKeysPage {
        val filtered =
            if (keyContains.isNullOrEmpty()) {
                allEntries
            } else {
                allEntries.filter { entry -> entry.key.contains(keyContains, ignoreCase = true) }
            }
        val sorted = filtered.sortedBy { it.key }
        val total = sorted.size
        val start = offset.coerceAtMost(total)
        val end = (start + limit).coerceAtMost(total)
        val pageEntries = if (start < end) sorted.subList(start, end) else emptyList()
        return KvKeysPage(
            engine = engine,
            storeName = storeName,
            totalKeys = total,
            offset = offset,
            limit = limit,
            hasMore = end < total,
            entries = pageEntries,
        )
    }

    internal fun parseTypedValue(
        valueType: KvValueType,
        rawValue: Any?,
    ): KvAdapterResult<Any> {
        if (rawValue == null || rawValue === JSONObject.NULL) {
            return KvAdapterResult.fail(ERR_INVALID_ARGUMENT, "Parameter 'value' is required for SET.")
        }
        return when (valueType) {
            KvValueType.STRING -> parseString(rawValue)
            KvValueType.INT -> parseInt(rawValue)
            KvValueType.LONG -> parseLong(rawValue)
            KvValueType.FLOAT -> parseFloat(rawValue)
            KvValueType.DOUBLE -> parseDouble(rawValue)
            KvValueType.BOOLEAN -> parseBoolean(rawValue)
            KvValueType.STRING_SET -> parseStringSet(rawValue)
        }
    }

    private fun parseString(raw: Any): KvAdapterResult<Any> =
        if (raw is String) {
            KvAdapterResult.ok(raw)
        } else {
            KvAdapterResult.fail(ERR_INVALID_ARGUMENT, "Expected JSON string for valueType STRING.")
        }

    private fun parseInt(raw: Any): KvAdapterResult<Any> {
        val converted =
            when (raw) {
                is Int -> raw
                is Long -> raw.takeIf { it in Int.MIN_VALUE..Int.MAX_VALUE }?.toInt()
                is Number ->
                    raw
                        .toDouble()
                        .takeIf { d ->
                            d.isFinite() &&
                                d % 1.0 == 0.0 &&
                                d in Int.MIN_VALUE.toDouble()..Int.MAX_VALUE.toDouble()
                        }?.toInt()
                else -> null
            }
        return if (converted != null) {
            KvAdapterResult.ok(converted)
        } else {
            KvAdapterResult.fail(ERR_INVALID_ARGUMENT, "Expected 32-bit integer for valueType INT.")
        }
    }

    private fun parseLong(raw: Any): KvAdapterResult<Any> {
        val converted =
            when (raw) {
                is Long -> raw
                is Int -> raw.toLong()
                is Number -> raw.toDouble().takeIf { it.isFinite() && it % 1.0 == 0.0 }?.toLong()
                else -> null
            }
        return if (converted != null) {
            KvAdapterResult.ok(converted)
        } else {
            KvAdapterResult.fail(ERR_INVALID_ARGUMENT, "Expected 64-bit integer for valueType LONG.")
        }
    }

    private fun parseFloat(raw: Any): KvAdapterResult<Any> {
        val num = raw as? Number
        val converted = num?.toFloat()?.takeIf { it.isFinite() }
        return if (converted != null) {
            KvAdapterResult.ok(converted)
        } else {
            KvAdapterResult.fail(ERR_INVALID_ARGUMENT, "Expected finite number for valueType FLOAT.")
        }
    }

    private fun parseDouble(raw: Any): KvAdapterResult<Any> {
        val num = raw as? Number
        val converted = num?.toDouble()?.takeIf { it.isFinite() }
        return if (converted != null) {
            KvAdapterResult.ok(converted)
        } else {
            KvAdapterResult.fail(ERR_INVALID_ARGUMENT, "Expected finite number for valueType DOUBLE.")
        }
    }

    private fun parseBoolean(raw: Any): KvAdapterResult<Any> =
        if (raw is Boolean) {
            KvAdapterResult.ok(raw)
        } else {
            KvAdapterResult.fail(ERR_INVALID_ARGUMENT, "Expected JSON boolean for valueType BOOLEAN.")
        }

    private fun parseStringSet(raw: Any): KvAdapterResult<Any> {
        val array =
            raw as? JSONArray
                ?: return KvAdapterResult.fail(
                    ERR_INVALID_ARGUMENT,
                    "Expected JSON array of strings for valueType STRING_SET.",
                )
        val result = LinkedHashSet<String>(array.length())
        for (i in 0 until array.length()) {
            if (array.isNull(i)) {
                return KvAdapterResult.fail(
                    ERR_INVALID_ARGUMENT,
                    "STRING_SET elements must be non-null strings.",
                )
            }
            val elem =
                array.opt(i) as? String
                    ?: return KvAdapterResult.fail(
                        ERR_INVALID_ARGUMENT,
                        "STRING_SET elements must be strings.",
                    )
            result.add(elem)
        }
        return KvAdapterResult.ok(result)
    }
}
