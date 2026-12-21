package io.droidxray.internal.util

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import org.json.JSONTokener

/**
 * Type-safe helpers around Android's built-in `org.json.*` API.
 *
 * Eliminates `org.json` pitfalls such as `optString` returning `"null"` for [JSONObject.NULL]
 * and `put(key, null)` removing keys instead of serializing explicit JSON `null`.
 */
internal object JsonHelpers {
    internal fun parseObject(raw: String): Result<JSONObject> =
        parseValue(raw).mapCatching { value ->
            value as? JSONObject ?: throw JSONException("Expected JSON object")
        }

    internal fun parseValue(raw: String): Result<Any> =
        SafeCatcher.runIsolated {
            val trimmed = raw.trim()
            if (trimmed.isEmpty()) {
                throw JSONException("Empty JSON input")
            }
            val tokener = JSONTokener(trimmed)
            val parsed = tokener.nextValue()
            val trailing = tokener.nextClean()
            if (trailing != '\u0000') {
                throw JSONException("Unexpected trailing character '$trailing' in JSON input")
            }
            parsed
        }

    internal inline fun obj(block: JsonObjectBuilder.() -> Unit): JSONObject {
        val builder = JsonObjectBuilder(JSONObject())
        builder.block()
        return builder.build()
    }

    internal inline fun arr(block: JsonArrayBuilder.() -> Unit): JSONArray {
        val builder = JsonArrayBuilder(JSONArray())
        builder.block()
        return builder.build()
    }

    internal fun stringArray(values: Iterable<String>): JSONArray =
        JSONArray().apply {
            for (item in values) {
                put(item)
            }
        }
}

internal class JsonObjectBuilder(
    @PublishedApi internal val target: JSONObject,
) {
    internal fun put(
        key: String,
        value: Any?,
    ) {
        target.put(key, value ?: JSONObject.NULL)
    }

    internal fun putIfNotNull(
        key: String,
        value: Any?,
    ) {
        if (value != null) {
            target.put(key, value)
        }
    }

    internal inline fun putObject(
        key: String,
        block: JsonObjectBuilder.() -> Unit,
    ) {
        target.put(key, JsonHelpers.obj(block))
    }

    internal inline fun putArray(
        key: String,
        block: JsonArrayBuilder.() -> Unit,
    ) {
        target.put(key, JsonHelpers.arr(block))
    }

    internal fun build(): JSONObject = target
}

internal class JsonArrayBuilder(
    @PublishedApi internal val target: JSONArray,
) {
    internal fun add(value: Any?) {
        target.put(value ?: JSONObject.NULL)
    }

    internal inline fun addObject(block: JsonObjectBuilder.() -> Unit) {
        target.put(JsonHelpers.obj(block))
    }

    internal inline fun addArray(block: JsonArrayBuilder.() -> Unit) {
        target.put(JsonHelpers.arr(block))
    }

    internal fun build(): JSONArray = target
}

internal fun JSONObject.optStringOrNull(key: String): String? {
    if (!has(key) || isNull(key)) {
        return null
    }
    return opt(key) as? String
}

internal fun JSONObject.optIntOrNull(key: String): Int? {
    if (!has(key) || isNull(key)) {
        return null
    }
    val value = opt(key)
    return when (value) {
        is Int -> value
        is Long -> value.takeIf { it in Int.MIN_VALUE..Int.MAX_VALUE }?.toInt()
        is Number -> value.toDouble().takeIf { it.isFinite() && it % 1.0 == 0.0 }?.toInt()
        else -> null
    }
}

internal fun JSONObject.optLongOrNull(key: String): Long? {
    if (!has(key) || isNull(key)) {
        return null
    }
    val value = opt(key)
    return when (value) {
        is Long -> value
        is Int -> value.toLong()
        is Number -> value.toDouble().takeIf { it.isFinite() && it % 1.0 == 0.0 }?.toLong()
        else -> null
    }
}

internal fun JSONObject.optDoubleOrNull(key: String): Double? {
    if (!has(key) || isNull(key)) {
        return null
    }
    val number = opt(key) as? Number ?: return null
    val asDouble = number.toDouble()
    return asDouble.takeIf { it.isFinite() }
}

internal fun JSONObject.optBooleanOrNull(key: String): Boolean? {
    if (!has(key) || isNull(key)) {
        return null
    }
    return opt(key) as? Boolean
}

internal fun JSONObject.optObjectOrNull(key: String): JSONObject? {
    if (!has(key) || isNull(key)) {
        return null
    }
    return opt(key) as? JSONObject
}

internal fun JSONObject.optArrayOrNull(key: String): JSONArray? {
    if (!has(key) || isNull(key)) {
        return null
    }
    return opt(key) as? JSONArray
}

internal fun JSONObject.optStringList(key: String): List<String> {
    val array = optArrayOrNull(key) ?: return emptyList()
    val result = ArrayList<String>(array.length())
    for (index in 0 until array.length()) {
        if (!array.isNull(index)) {
            val item = array.opt(index) as? String
            if (item != null) {
                result.add(item)
            }
        }
    }
    return result
}

internal fun JSONObject.requireNonBlankString(key: String): String {
    val value = optStringOrNull(key)
    require(!value.isNullOrBlank()) { "Missing or blank required string parameter '$key'" }
    return value
}

internal fun JSONObject.optIntInRange(
    key: String,
    default: Int,
    min: Int,
    max: Int,
): Int {
    val raw = optIntOrNull(key) ?: return default
    return raw.coerceIn(min, max)
}

/**
 * Reads an optional integer strictly validated within [min]..[max].
 * Returns [default] when absent or JSON `null`, and `null` on invalid type or out-of-range value
 * (unlike [optIntInRange], which silently clamps).
 */
internal fun JSONObject.optStrictIntInRange(
    key: String,
    default: Int,
    min: Int,
    max: Int,
): Int? {
    if (!has(key) || isNull(key)) {
        return default
    }
    val parsed = optIntOrNull(key) ?: return null
    return if (parsed in min..max) parsed else null
}

/**
 * Reads an optional boolean strictly validated as JSON boolean.
 * Returns [default] when absent or JSON `null`, and `null` when present with a non-boolean value.
 */
internal fun JSONObject.optStrictBoolean(
    key: String,
    default: Boolean,
): Boolean? {
    if (!has(key) || isNull(key)) {
        return default
    }
    return optBooleanOrNull(key)
}
