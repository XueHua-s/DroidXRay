package io.droidxray.internal.probes.network

import io.droidxray.internal.util.JsonHelpers
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * Pure masking filter for captured HTTP headers and JSON bodies (`G-MASK-01`).
 *
 * Operates exclusively on captured string copies so downstream OkHttp requests and responses on
 * the wire are never modified.
 */
internal object NetworkMasker {
    internal const val REDACTED_PLACEHOLDER: String = "***REDACTED***"

    private const val BEARER_PREFIX: String = "bearer "
    private const val MIN_BEARER_TOKEN_LEN: Int = 10
    private const val MIN_GENERIC_SECRET_LEN: Int = 12
    private const val EDGE_VISIBLE_CHARS: Int = 4

    internal fun maskHeaders(
        headers: List<Pair<String, String>>,
        redactedHeaderNames: Set<String>,
    ): Map<String, String> {
        if (headers.isEmpty()) {
            return emptyMap()
        }
        val normalizedRedacted = normalizeKeys(redactedHeaderNames)
        val result = LinkedHashMap<String, String>(headers.size)
        for ((name, rawValue) in headers) {
            val maskedValue =
                if (name.lowercase(Locale.ROOT) in normalizedRedacted) {
                    maskHeaderValue(rawValue)
                } else {
                    rawValue
                }
            val existing = result[name]
            result[name] = if (existing == null) maskedValue else "$existing, $maskedValue"
        }
        return result
    }

    internal fun maskHeaderValue(rawValue: String): String {
        val trimmed = rawValue.trim()
        if (trimmed.isEmpty()) {
            return REDACTED_PLACEHOLDER
        }
        if (trimmed.length > BEARER_PREFIX.length &&
            trimmed.regionMatches(0, BEARER_PREFIX, 0, BEARER_PREFIX.length, ignoreCase = true)
        ) {
            val schemePrefix = trimmed.substring(0, BEARER_PREFIX.length)
            val token = trimmed.substring(BEARER_PREFIX.length).trim()
            return if (token.length >= MIN_BEARER_TOKEN_LEN) {
                "$schemePrefix${token.take(EDGE_VISIBLE_CHARS)}...${token.takeLast(EDGE_VISIBLE_CHARS)}"
            } else {
                REDACTED_PLACEHOLDER
            }
        }
        return if (trimmed.length >= MIN_GENERIC_SECRET_LEN) {
            "${trimmed.take(EDGE_VISIBLE_CHARS)}...${trimmed.takeLast(EDGE_VISIBLE_CHARS)}"
        } else {
            REDACTED_PLACEHOLDER
        }
    }

    /**
     * Recursively masks JSON object properties whose names match [redactedJsonKeys]
     * (case-insensitive). Non-JSON text passes through unchanged.
     *
     * When [allowTruncatedJsonFallback] is `true` and a truncated JSON payload cannot be parsed
     * completely, falls back to targeted key-value redaction so secrets inside truncated 256 KB
     * captures are still scrubbed.
     */
    internal fun maskJsonBody(
        body: String?,
        redactedJsonKeys: Set<String>,
        allowTruncatedJsonFallback: Boolean = false,
    ): String? {
        if (body.isNullOrEmpty() || redactedJsonKeys.isEmpty()) {
            return body
        }
        val trimmed = body.trim()
        if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
            return body
        }
        val normalizedKeys = normalizeKeys(redactedJsonKeys)
        val parsed = JsonHelpers.parseValue(trimmed).getOrNull()
        return when (parsed) {
            is JSONObject -> {
                redactJsonObject(parsed, normalizedKeys)
                parsed.toString()
            }
            is JSONArray -> {
                redactJsonArray(parsed, normalizedKeys)
                parsed.toString()
            }
            else -> {
                if (allowTruncatedJsonFallback) {
                    redactTruncatedJsonKeys(body, normalizedKeys)
                } else {
                    body
                }
            }
        }
    }

    private fun redactJsonObject(
        obj: JSONObject,
        normalizedKeys: Set<String>,
    ) {
        val keys = ArrayList<String>(obj.length())
        val iterator = obj.keys()
        while (iterator.hasNext()) {
            keys.add(iterator.next())
        }
        for (key in keys) {
            if (key.lowercase(Locale.ROOT) in normalizedKeys) {
                obj.put(key, REDACTED_PLACEHOLDER)
            } else {
                val child = obj.opt(key)
                when (child) {
                    is JSONObject -> redactJsonObject(child, normalizedKeys)
                    is JSONArray -> redactJsonArray(child, normalizedKeys)
                }
            }
        }
    }

    private fun redactJsonArray(
        array: JSONArray,
        normalizedKeys: Set<String>,
    ) {
        for (index in 0 until array.length()) {
            val child = array.opt(index)
            when (child) {
                is JSONObject -> redactJsonObject(child, normalizedKeys)
                is JSONArray -> redactJsonArray(child, normalizedKeys)
            }
        }
    }

    private fun redactTruncatedJsonKeys(
        rawJson: String,
        normalizedKeys: Set<String>,
    ): String {
        var current = rawJson
        for (key in normalizedKeys) {
            val quotedKey = Regex.escape(key)
            val stringPattern =
                Regex(
                    """("$quotedKey"\s*:\s*)"(?:[^"\\]|\\.)*"""",
                    RegexOption.IGNORE_CASE,
                )
            current =
                stringPattern.replace(current) { match ->
                    "${match.groupValues[1]}\"$REDACTED_PLACEHOLDER\""
                }
        }
        return current
    }

    private fun normalizeKeys(keys: Set<String>): Set<String> {
        val normalized = HashSet<String>(keys.size)
        for (key in keys) {
            val trimmed = key.trim()
            if (trimmed.isNotEmpty()) {
                normalized.add(trimmed.lowercase(Locale.ROOT))
            }
        }
        return normalized
    }
}
