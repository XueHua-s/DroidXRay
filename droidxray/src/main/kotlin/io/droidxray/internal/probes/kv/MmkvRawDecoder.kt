package io.droidxray.internal.probes.kv

import io.droidxray.internal.util.SafeCatcher
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.charset.CodingErrorAction

/**
 * Pure Kotlin MMKV file discovery filter and schemaless raw-byte heuristic decoder.
 * Contains zero `com.tencent.mmkv.*` imports so every decoding rule is unit-tested on the JVM.
 */
internal object MmkvRawDecoder {
    internal const val TYPE_HINT_RAW_MMKV: String = "raw_mmkv"

    private const val MAX_HEX_PREVIEW_BYTES: Int = 16
    private val HEX_CHARS: CharArray = "0123456789abcdef".toCharArray()
    private val AUX_SUFFIXES: List<String> = listOf(".crc", ".meta", ".ashmem", ".lock")

    internal class NativeFallbackValues(
        val actualByteSize: Int = 0,
        val utf8: String? = null,
        val int32: Int? = null,
        val int64: Long? = null,
        val floatValue: Float? = null,
        val doubleValue: Double? = null,
        val boolValue: Boolean? = null,
    )

    internal fun filterStoreIds(files: Array<File>?): List<String> {
        if (files == null || files.isEmpty()) {
            return emptyList()
        }
        val names = ArrayList<String>(files.size)
        for (file in files) {
            if (!file.isFile) {
                continue
            }
            val name = file.name
            if (isValidStoreId(name)) {
                names.add(name)
            }
        }
        names.sort()
        return names
    }

    internal fun isValidStoreId(fileName: String): Boolean {
        if (fileName.isBlank() || fileName.startsWith(".")) {
            return false
        }
        return AUX_SUFFIXES.none { suffix -> fileName.endsWith(suffix) }
    }

    internal fun decodeEntry(
        key: String,
        rawBytes: ByteArray?,
        nativeFallback: NativeFallbackValues? = null,
    ): KvEntry {
        val rawLength =
            when {
                rawBytes != null -> rawBytes.size
                nativeFallback != null && nativeFallback.actualByteSize > 0 -> nativeFallback.actualByteSize
                else -> 0
            }
        val candidates = buildCandidates(rawBytes, nativeFallback)
        val preview = selectPrimaryPreview(rawBytes, candidates)
        return KvEntry(
            key = key,
            valueType = preview.valueType,
            value = preview.value,
            typeHint = TYPE_HINT_RAW_MMKV,
            rawByteLength = rawLength,
            candidates = candidates,
        )
    }

    private fun buildCandidates(
        rawBytes: ByteArray?,
        nativeFallback: NativeFallbackValues?,
    ): Map<String, Any?> {
        val map = LinkedHashMap<String, Any?>()
        putIfPresent(map, "utf8", resolveUtf8Candidate(rawBytes, nativeFallback))
        putIfPresent(map, "int32", rawBytes?.let(::decodeInt32Candidate) ?: nativeFallback?.int32)
        putIfPresent(map, "int64", rawBytes?.let(::decodeInt64Candidate) ?: nativeFallback?.int64)
        putIfPresent(map, "float", resolveFloatCandidate(rawBytes, nativeFallback))
        putIfPresent(map, "double", resolveDoubleCandidate(rawBytes, nativeFallback))
        putIfPresent(map, "bool", rawBytes?.let(::decodeBoolCandidate) ?: nativeFallback?.boolValue)
        return map
    }

    private fun putIfPresent(
        map: MutableMap<String, Any?>,
        key: String,
        value: Any?,
    ) {
        if (value != null) {
            map[key] = value
        }
    }

    private fun resolveUtf8Candidate(
        rawBytes: ByteArray?,
        nativeFallback: NativeFallbackValues?,
    ): String? = rawBytes?.let(::decodePrintableUtf8) ?: nativeFallback?.utf8?.takeIf(::isPrintableText)

    private fun resolveFloatCandidate(
        rawBytes: ByteArray?,
        nativeFallback: NativeFallbackValues?,
    ): Double? {
        val value = rawBytes?.let(::decodeFloatCandidate) ?: nativeFallback?.floatValue?.takeIf { it.isFinite() }
        return value?.toDouble()
    }

    private fun resolveDoubleCandidate(
        rawBytes: ByteArray?,
        nativeFallback: NativeFallbackValues?,
    ): Double? = rawBytes?.let(::decodeDoubleCandidate) ?: nativeFallback?.doubleValue?.takeIf { it.isFinite() }

    private fun selectPrimaryPreview(
        rawBytes: ByteArray?,
        candidates: Map<String, Any?>,
    ): PreviewSelection {
        val utf8 = candidates["utf8"] as? String
        if (utf8 != null && (rawBytes == null || rawBytes.isNotEmpty())) {
            return PreviewSelection(KvValueType.STRING.wireValue, utf8)
        }
        if (rawBytes != null) {
            return selectFromRawBytes(rawBytes, candidates)
        }
        return when {
            candidates["int64"] != null -> PreviewSelection(KvValueType.LONG.wireValue, candidates["int64"])
            candidates["double"] != null -> PreviewSelection(KvValueType.DOUBLE.wireValue, candidates["double"])
            candidates["bool"] != null -> PreviewSelection(KvValueType.BOOLEAN.wireValue, candidates["bool"])
            else -> PreviewSelection("BYTES", "<MMKV 0 bytes: 0x>")
        }
    }

    private fun selectFromRawBytes(
        rawBytes: ByteArray,
        candidates: Map<String, Any?>,
    ): PreviewSelection =
        when {
            rawBytes.isEmpty() -> PreviewSelection(KvValueType.STRING.wireValue, "")
            rawBytes.size == 1 && candidates["bool"] != null ->
                PreviewSelection(KvValueType.BOOLEAN.wireValue, candidates["bool"])
            rawBytes.size == 4 && candidates["int32"] != null ->
                PreviewSelection(KvValueType.INT.wireValue, candidates["int32"])
            rawBytes.size == 8 && candidates["int64"] != null ->
                PreviewSelection(KvValueType.LONG.wireValue, candidates["int64"])
            else -> PreviewSelection("BYTES", formatBytesPreview(rawBytes))
        }

    internal fun decodePrintableUtf8(bytes: ByteArray): String? {
        if (bytes.isEmpty()) {
            return ""
        }
        val decoded =
            SafeCatcher.runIsolatedOrNull {
                val decoder =
                    Charsets.UTF_8
                        .newDecoder()
                        .onMalformedInput(CodingErrorAction.REPORT)
                        .onUnmappableCharacter(CodingErrorAction.REPORT)
                decoder.decode(ByteBuffer.wrap(bytes)).toString()
            } ?: return null
        return if (isPrintableText(decoded)) decoded else null
    }

    private fun isPrintableText(text: String): Boolean {
        for (ch in text) {
            val allowedControl = ch == '\n' || ch == '\r' || ch == '\t'
            if (Character.isISOControl(ch) && !allowedControl) {
                return false
            }
        }
        return true
    }

    private fun decodeBoolCandidate(bytes: ByteArray): Boolean? {
        if (bytes.size != 1) {
            return null
        }
        return when (bytes[0].toInt() and 0xFF) {
            0 -> false
            1 -> true
            else -> null
        }
    }

    private fun decodeInt32Candidate(bytes: ByteArray): Int? {
        if (bytes.size == 4) {
            return ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).int
        }
        val varint = decodeExactVarint(bytes) ?: return null
        return if (varint in Int.MIN_VALUE.toLong()..Int.MAX_VALUE.toLong()) varint.toInt() else null
    }

    private fun decodeInt64Candidate(bytes: ByteArray): Long? {
        if (bytes.size == 8) {
            return ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).long
        }
        if (bytes.size == 4) {
            return ByteBuffer
                .wrap(bytes)
                .order(ByteOrder.LITTLE_ENDIAN)
                .int
                .toLong()
        }
        return decodeExactVarint(bytes)
    }

    private fun decodeFloatCandidate(bytes: ByteArray): Float? {
        if (bytes.size != 4) {
            return null
        }
        val value = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).float
        return value.takeIf { it.isFinite() }
    }

    private fun decodeDoubleCandidate(bytes: ByteArray): Double? {
        if (bytes.size != 8) {
            return null
        }
        val value = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).double
        return value.takeIf { it.isFinite() }
    }

    /**
     * Decodes a protobuf base-128 varint only if [bytes] contains a single complete varint with
     * no trailing bytes.
     */
    private fun decodeExactVarint(bytes: ByteArray): Long? {
        if (bytes.isEmpty() || bytes.size > 10) {
            return null
        }
        var result = 0L
        var shift = 0
        for (index in bytes.indices) {
            val b = bytes[index].toInt() and 0xFF
            result = result or ((b and 0x7F).toLong() shl shift)
            if ((b and 0x80) == 0) {
                return if (index == bytes.lastIndex) result else null
            }
            shift += 7
            if (shift >= 64) {
                return null
            }
        }
        return null
    }

    private fun formatBytesPreview(bytes: ByteArray): String {
        val previewLen = bytes.size.coerceAtMost(MAX_HEX_PREVIEW_BYTES)
        val hex = StringBuilder(previewLen * 2)
        for (i in 0 until previewLen) {
            val unsigned = bytes[i].toInt() and 0xFF
            hex.append(HEX_CHARS[unsigned ushr 4])
            hex.append(HEX_CHARS[unsigned and 0x0F])
        }
        val ellipsis = if (bytes.size > MAX_HEX_PREVIEW_BYTES) "..." else ""
        return "<MMKV ${bytes.size} bytes: 0x$hex$ellipsis>"
    }

    private class PreviewSelection(
        val valueType: String,
        val value: Any?,
    )
}
