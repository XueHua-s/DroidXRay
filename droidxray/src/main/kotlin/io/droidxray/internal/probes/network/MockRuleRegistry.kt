package io.droidxray.internal.probes.network

import io.droidxray.internal.util.JsonHelpers
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.locks.ReentrantLock
import java.util.regex.Pattern
import java.util.regex.PatternSyntaxException
import kotlin.concurrent.withLock

/**
 * Validated configuration payload for creating or updating a runtime HTTP mock rule.
 */
internal class MockRuleSpec(
    internal val ruleId: String? = null,
    internal val method: String = MockRuleRegistry.METHOD_ANY,
    internal val urlPattern: String,
    internal val statusCode: Int = MockRuleRegistry.DEFAULT_STATUS_CODE,
    internal val responseHeaders: Map<String, String>? = null,
    internal val responseBody: String,
    internal val delayMs: Int = 0,
    internal val times: Int = MockRuleRegistry.UNLIMITED_TIMES,
)

/**
 * Immutable snapshot of an active runtime HTTP mock rule.
 */
internal class MockRule(
    internal val ruleId: String,
    private val normalizedSpec: MockRuleSpec,
    internal val responseHeaders: Map<String, String>,
    internal val remainingTimes: Int,
    internal val hitCount: Int,
    internal val createdAtMs: Long,
) {
    internal val method: String get() = normalizedSpec.method
    internal val urlPattern: String get() = normalizedSpec.urlPattern
    internal val statusCode: Int get() = normalizedSpec.statusCode
    internal val responseBody: String get() = normalizedSpec.responseBody
    internal val delayMs: Int get() = normalizedSpec.delayMs
    internal val times: Int get() = normalizedSpec.times

    internal fun toJson(): JSONObject =
        JsonHelpers.obj {
            put("ruleId", ruleId)
            put("method", method)
            put("urlPattern", urlPattern)
            put("statusCode", statusCode)
            putObject("responseHeaders") {
                for ((name, value) in responseHeaders) {
                    put(name, value)
                }
            }
            put("responseBody", responseBody)
            put("delayMs", delayMs)
            put("times", times)
            put("remainingTimes", remainingTimes)
            put("hitCount", hitCount)
            put("createdAtMs", createdAtMs)
        }
}

/**
 * Result of matching and consuming a [MockRule] before network dispatch.
 */
internal class MockMatchResult(
    internal val rule: MockRule,
    internal val remainingTimes: Int,
    internal val consumed: Boolean,
)

/**
 * Result of `network_remove_mock_rules` listing or removing rules.
 */
internal class MockRemoveResult(
    internal val removedCount: Int,
    internal val rules: List<MockRule>,
)

/**
 * Thread-safe registry of live HTTP mock rules evaluated prior to `chain.proceed(request)`.
 */
internal class MockRuleRegistry(
    private val clockMs: () -> Long = { System.currentTimeMillis() },
) {
    private val lock = ReentrantLock()
    private val rules = LinkedHashMap<String, MutableRuleEntry>()
    private val idSequence = AtomicLong(0L)

    internal fun upsert(spec: MockRuleSpec): MockRule {
        val normalizedMethod = spec.method.trim().uppercase(Locale.ROOT)
        require(normalizedMethod in ALLOWED_METHODS) {
            "Invalid method '${spec.method}'; expected one of ${ALLOWED_METHODS.joinToString()}"
        }
        require(spec.urlPattern.isNotEmpty()) { "urlPattern must not be empty" }
        require(spec.statusCode in MIN_STATUS_CODE..MAX_STATUS_CODE) {
            "statusCode must be in $MIN_STATUS_CODE..$MAX_STATUS_CODE, got ${spec.statusCode}"
        }
        require(spec.delayMs in 0..MAX_DELAY_MS) {
            "delayMs must be in 0..$MAX_DELAY_MS, got ${spec.delayMs}"
        }
        require(spec.times == UNLIMITED_TIMES || spec.times > 0) {
            "times must be -1 (unlimited) or >= 1, got ${spec.times}"
        }

        val compiledRegex = compilePatternOrNull(spec.urlPattern)
        val mergedHeaders = normalizeResponseHeaders(spec.responseHeaders)

        return lock.withLock {
            val resolvedId = resolveRuleId(spec.ruleId)
            val normalizedSpec =
                MockRuleSpec(
                    ruleId = resolvedId,
                    method = normalizedMethod,
                    urlPattern = spec.urlPattern,
                    statusCode = spec.statusCode,
                    responseHeaders = mergedHeaders,
                    responseBody = spec.responseBody,
                    delayMs = spec.delayMs,
                    times = spec.times,
                )
            val entry =
                MutableRuleEntry(
                    ruleId = resolvedId,
                    spec = normalizedSpec,
                    compiledRegex = compiledRegex,
                    responseHeaders = mergedHeaders,
                    remainingTimes = spec.times,
                    hitCount = 0,
                    createdAtMs = clockMs(),
                )
            rules[resolvedId] = entry
            entry.snapshot()
        }
    }

    internal fun matchAndConsume(
        requestMethod: String,
        requestUrl: String,
    ): MockMatchResult? =
        lock.withLock {
            val iterator = rules.entries.iterator()
            while (iterator.hasNext()) {
                val entry = iterator.next().value
                if (!entry.matches(requestMethod, requestUrl)) {
                    continue
                }
                entry.hitCount += 1
                var consumed = false
                if (entry.spec.times > 0) {
                    entry.remainingTimes -= 1
                    if (entry.remainingTimes <= 0) {
                        entry.remainingTimes = 0
                        iterator.remove()
                        consumed = true
                    }
                }
                val snapshot = entry.snapshot()
                return MockMatchResult(
                    rule = snapshot,
                    remainingTimes = snapshot.remainingTimes,
                    consumed = consumed,
                )
            }
            null
        }

    internal fun removeOrList(
        ruleId: String? = null,
        clearAll: Boolean = false,
    ): MockRemoveResult =
        lock.withLock {
            val removedCount =
                when {
                    clearAll -> {
                        val count = rules.size
                        rules.clear()
                        count
                    }
                    !ruleId.isNullOrBlank() -> if (rules.remove(ruleId) != null) 1 else 0
                    else -> 0
                }
            MockRemoveResult(
                removedCount = removedCount,
                rules = rules.values.map { it.snapshot() },
            )
        }

    internal fun activeCount(): Int = lock.withLock { rules.size }

    internal fun clear() {
        lock.withLock {
            rules.clear()
        }
    }

    private fun resolveRuleId(requestedId: String?): String {
        val trimmed = requestedId?.trim()
        if (!trimmed.isNullOrEmpty()) {
            return trimmed
        }
        while (true) {
            val candidate = "mock_${idSequence.incrementAndGet()}"
            if (!rules.containsKey(candidate)) {
                return candidate
            }
        }
    }

    private fun compilePatternOrNull(urlPattern: String): Pattern? {
        if (!urlPattern.startsWith(REGEX_PREFIX)) {
            return null
        }
        val expression = urlPattern.substring(REGEX_PREFIX.length)
        require(expression.isNotEmpty()) { "regex: urlPattern must not have an empty expression" }
        return try {
            Pattern.compile(expression)
        } catch (pse: PatternSyntaxException) {
            throw IllegalArgumentException("Invalid regex in urlPattern: ${pse.description}", pse)
        }
    }

    private fun normalizeResponseHeaders(customHeaders: Map<String, String>?): Map<String, String> {
        val merged = LinkedHashMap<String, String>()
        var hasContentType = false
        if (customHeaders != null) {
            for ((name, value) in customHeaders) {
                merged[name] = value
                if (name.equals(CONTENT_TYPE_HEADER, ignoreCase = true)) {
                    hasContentType = true
                }
            }
        }
        if (!hasContentType) {
            merged[CONTENT_TYPE_HEADER] = DEFAULT_CONTENT_TYPE
        }
        return merged
    }

    private class MutableRuleEntry(
        val ruleId: String,
        val spec: MockRuleSpec,
        val compiledRegex: Pattern?,
        val responseHeaders: Map<String, String>,
        var remainingTimes: Int,
        var hitCount: Int,
        val createdAtMs: Long,
    ) {
        fun matches(
            requestMethod: String,
            requestUrl: String,
        ): Boolean {
            if (spec.method != METHOD_ANY && !spec.method.equals(requestMethod, ignoreCase = true)) {
                return false
            }
            val regex = compiledRegex
            return if (regex != null) {
                regex.matcher(requestUrl).find()
            } else {
                requestUrl.contains(spec.urlPattern)
            }
        }

        fun snapshot(): MockRule =
            MockRule(
                ruleId = ruleId,
                normalizedSpec = spec,
                responseHeaders = LinkedHashMap(responseHeaders),
                remainingTimes = remainingTimes,
                hitCount = hitCount,
                createdAtMs = createdAtMs,
            )
    }

    internal companion object {
        internal const val METHOD_ANY: String = "ANY"
        internal const val REGEX_PREFIX: String = "regex:"
        internal const val UNLIMITED_TIMES: Int = -1
        internal const val DEFAULT_STATUS_CODE: Int = 200
        internal const val MIN_STATUS_CODE: Int = 100
        internal const val MAX_STATUS_CODE: Int = 599
        internal const val MAX_DELAY_MS: Int = 15_000
        internal const val CONTENT_TYPE_HEADER: String = "Content-Type"
        internal const val DEFAULT_CONTENT_TYPE: String = "application/json"

        internal val ALLOWED_METHODS: Set<String> =
            setOf("ANY", "GET", "POST", "PUT", "DELETE", "PATCH")
    }
}
