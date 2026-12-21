package io.droidxray.internal.probes.files

import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction

/**
 * Pure-Kotlin binary detection, UTF-8 boundary slicing, hex preview formatting, and RFC 4648
 * Base64 decoding compatible with Android API 23 (`minSdk = 23`) and JVM unit tests.
 */
internal object FileContentCodec {
    internal const val BINARY_PROBE_BYTES: Int = 512
    internal const val HEX_PREVIEW_BYTES: Int = 256
    private const val HEX_ROW_WIDTH: Int = 16
    private const val ASCII_PRINTABLE_MIN: Int = 0x20
    private const val ASCII_PRINTABLE_MAX: Int = 0x7E
    private const val BASE64_PAD: Int = -2
    private const val BASE64_WHITESPACE: Int = -3
    private const val BASE64_INVALID: Int = -1
    private val HEX_DIGITS: CharArray = "0123456789abcdef".toCharArray()
    private val BASE64_DECODE_TABLE: IntArray = buildBase64Table()

    internal fun isLikelyBinary(
        sample: ByteArray,
        sampleLength: Int,
        hasMoreBytesAfterSample: Boolean,
    ): Boolean {
        if (sampleLength <= 0) {
            return false
        }
        var suspiciousControlCount = 0
        for (index in 0 until sampleLength) {
            val unsigned = sample[index].toInt() and 0xFF
            if (unsigned == 0) {
                return true
            }
            if (isSuspiciousControlByte(unsigned)) {
                suspiciousControlCount++
            }
        }
        if (suspiciousControlCount * 10 > sampleLength) {
            return true
        }
        val utf8CheckLen =
            if (hasMoreBytesAfterSample) {
                trimTrailingIncompleteUtf8(sample, sampleLength)
            } else {
                sampleLength
            }
        return !isValidUtf8(sample, utf8CheckLen)
    }

    /**
     * Trims up to 3 trailing bytes if a paginated slice ends inside an incomplete multi-byte
     * UTF-8 sequence, preventing split characters across `offsetBytes` pages.
     */
    internal fun trimTrailingIncompleteUtf8(
        buffer: ByteArray,
        length: Int,
    ): Int {
        if (length <= 0) {
            return 0
        }
        val lastByte = buffer[length - 1].toInt() and 0xFF
        if ((lastByte and 0x80) == 0) {
            return length
        }
        var leadIndex = length - 1
        val minIndex = (length - 4).coerceAtLeast(0)
        while (leadIndex > minIndex && (buffer[leadIndex].toInt() and 0xC0) == 0x80) {
            leadIndex--
        }
        val leadByte = buffer[leadIndex].toInt() and 0xFF
        val expectedBytes = utf8SequenceLength(leadByte)
        val availableBytes = length - leadIndex
        return if (expectedBytes > availableBytes && leadIndex > 0) {
            leadIndex
        } else {
            length
        }
    }

    internal fun formatHexPreview(
        bytes: ByteArray,
        length: Int,
    ): String {
        val clamped = length.coerceAtMost(bytes.size)
        if (clamped <= 0) {
            return ""
        }
        val builder = StringBuilder(clamped * 4)
        var offset = 0
        while (offset < clamped) {
            if (offset > 0) {
                builder.append('\n')
            }
            appendHexOffset(builder, offset)
            builder.append(": ")
            val rowEnd = (offset + HEX_ROW_WIDTH).coerceAtMost(clamped)
            for (i in offset until offset + HEX_ROW_WIDTH) {
                if (i < rowEnd) {
                    val v = bytes[i].toInt() and 0xFF
                    builder.append(HEX_DIGITS[v ushr 4]).append(HEX_DIGITS[v and 0x0F]).append(' ')
                } else {
                    builder.append("   ")
                }
            }
            builder.append("| ")
            for (i in offset until rowEnd) {
                val v = bytes[i].toInt() and 0xFF
                val ch = if (v in ASCII_PRINTABLE_MIN..ASCII_PRINTABLE_MAX) v.toChar() else '.'
                builder.append(ch)
            }
            offset += HEX_ROW_WIDTH
        }
        return builder.toString()
    }

    /**
     * Decodes standard RFC 4648 Base64 (ignoring ASCII whitespace) while enforcing [maxDecodedBytes]
     * before allocating large buffers.
     */
    internal fun decodeBase64(
        encoded: String,
        maxDecodedBytes: Int,
    ): Base64DecodeResult {
        val compact = stripAsciiWhitespace(encoded)
        if (compact.isEmpty()) {
            return Base64DecodeResult.Success(ByteArray(0))
        }
        if (compact.length % 4 != 0) {
            return Base64DecodeResult.Invalid("Invalid Base64 length: must be a multiple of 4.")
        }
        val paddingCount = countTrailingPadding(compact)
        val decodedLength = (compact.length / 4) * 3 - paddingCount
        if (decodedLength > maxDecodedBytes) {
            return Base64DecodeResult.TooLarge(decodedLength)
        }
        return decodeCompactBase64(compact, decodedLength)
    }

    private fun decodeCompactBase64(
        compact: String,
        decodedLength: Int,
    ): Base64DecodeResult {
        val output = ByteArray(decodedLength)
        var outIdx = 0
        var inIdx = 0
        while (inIdx < compact.length) {
            val c0 = decodeBase64Char(compact[inIdx])
            val c1 = decodeBase64Char(compact[inIdx + 1])
            val c2 = decodeBase64Char(compact[inIdx + 2])
            val c3 = decodeBase64Char(compact[inIdx + 3])
            val isLastQuad = inIdx + 4 == compact.length
            if (!isValidQuad(c0, c1, c2, c3, isLastQuad)) {
                return Base64DecodeResult.Invalid("Malformed Base64 characters at offset $inIdx.")
            }
            val triple = (c0 shl 18) or (c1 shl 12) or (c2.coerceAtLeast(0) shl 6) or c3.coerceAtLeast(0)
            output[outIdx++] = ((triple ushr 16) and 0xFF).toByte()
            if (c2 != BASE64_PAD) {
                output[outIdx++] = ((triple ushr 8) and 0xFF).toByte()
            }
            if (c3 != BASE64_PAD) {
                output[outIdx++] = (triple and 0xFF).toByte()
            }
            inIdx += 4
        }
        return Base64DecodeResult.Success(output)
    }

    private fun isValidQuad(
        c0: Int,
        c1: Int,
        c2: Int,
        c3: Int,
        isLastQuad: Boolean,
    ): Boolean {
        val firstTwoValid = c0 >= 0 && c1 >= 0
        val middleValid = c2 >= 0 || (isLastQuad && c2 == BASE64_PAD && c3 == BASE64_PAD)
        val endValid = c3 >= 0 || (isLastQuad && c3 == BASE64_PAD)
        return firstTwoValid && middleValid && endValid
    }

    private fun stripAsciiWhitespace(raw: String): String {
        val builder = StringBuilder(raw.length)
        for (i in raw.indices) {
            val ch = raw[i]
            val whitespace = ch == ' ' || ch == '\n' || ch == '\r' || ch == '\t'
            if (!whitespace) {
                builder.append(ch)
            }
        }
        return builder.toString()
    }

    private fun countTrailingPadding(compact: String): Int {
        var padding = 0
        if (compact.endsWith('=')) {
            padding++
            if (compact.length >= 2 && compact[compact.length - 2] == '=') {
                padding++
            }
        }
        return padding
    }

    private fun decodeBase64Char(ch: Char): Int {
        val code = ch.code
        return if (code < BASE64_DECODE_TABLE.size) BASE64_DECODE_TABLE[code] else BASE64_INVALID
    }

    private fun isSuspiciousControlByte(unsigned: Int): Boolean {
        val isWhitespaceControl =
            unsigned == 0x09 || unsigned == 0x0A || unsigned == 0x0C || unsigned == 0x0D
        return (unsigned < ASCII_PRINTABLE_MIN && !isWhitespaceControl) || unsigned == 0x7F
    }

    private fun isValidUtf8(
        bytes: ByteArray,
        length: Int,
    ): Boolean =
        try {
            val decoder =
                Charsets.UTF_8
                    .newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
            decoder.decode(ByteBuffer.wrap(bytes, 0, length))
            true
        } catch (_: CharacterCodingException) {
            false
        }

    private fun utf8SequenceLength(leadByte: Int): Int =
        when {
            (leadByte and 0x80) == 0 -> 1
            (leadByte and 0xE0) == 0xC0 -> 2
            (leadByte and 0xF0) == 0xE0 -> 3
            (leadByte and 0xF8) == 0xF0 -> 4
            else -> 1
        }

    private fun appendHexOffset(
        builder: StringBuilder,
        offset: Int,
    ) {
        builder
            .append(HEX_DIGITS[(offset ushr 12) and 0x0F])
            .append(HEX_DIGITS[(offset ushr 8) and 0x0F])
            .append(HEX_DIGITS[(offset ushr 4) and 0x0F])
            .append(HEX_DIGITS[offset and 0x0F])
    }

    private fun buildBase64Table(): IntArray {
        val table = IntArray(128) { BASE64_INVALID }
        for (c in 'A'..'Z') table[c.code] = c.code - 'A'.code
        for (c in 'a'..'z') table[c.code] = c.code - 'a'.code + 26
        for (c in '0'..'9') table[c.code] = c.code - '0'.code + 52
        table['+'.code] = 62
        table['/'.code] = 63
        table['='.code] = BASE64_PAD
        table[' '.code] = BASE64_WHITESPACE
        table['\n'.code] = BASE64_WHITESPACE
        table['\r'.code] = BASE64_WHITESPACE
        table['\t'.code] = BASE64_WHITESPACE
        return table
    }

    internal sealed class Base64DecodeResult {
        class Success(
            val bytes: ByteArray,
        ) : Base64DecodeResult()

        class TooLarge(
            val decodedBytes: Int,
        ) : Base64DecodeResult()

        class Invalid(
            val message: String,
        ) : Base64DecodeResult()
    }
}
