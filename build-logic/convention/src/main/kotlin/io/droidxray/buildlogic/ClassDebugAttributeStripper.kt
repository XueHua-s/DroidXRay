package io.droidxray.buildlogic

import java.io.ByteArrayOutputStream
import java.io.DataOutputStream

/**
 * Strips optional JVM debug attributes from R8-obfuscated internal `.class` bytecode.
 *
 * Why this exists: `droidxray/proguard-rules.pro` must keep `*Annotation*` globally so Kotlin
 * consumers retain `@kotlin.Metadata` on the 6 public API classes. That global keep also preserves
 * debug metadata on R8-repackaged internal classes (`io.droidxray.internal.r8.*`). Removing
 * `LineNumberTable`, `LocalVariableTable`, `LocalVariableTypeTable`, `SourceFile`, and
 * `SourceDebugExtension` solely on those obfuscated classes trims ~30 KB from the final AAR while
 * leaving every public API class, its `@kotlin.Metadata`, and `DroidXRayInitializer` untouched.
 *
 * Fail-safe contract: any unrecognized magic header, unknown constant-pool tag, or trailing-byte
 * mismatch returns [data] unmodified so a classfile is never corrupted.
 */
internal object ClassDebugAttributeStripper {
    private const val CLASSFILE_MAGIC: Int = 0xCAFEBABE.toInt()
    private const val MIN_HEADER_BYTES: Int = 10
    private const val MEMBER_HEADER_BYTES: Int = 6
    private const val ATTRIBUTE_HEADER_BYTES: Int = 6
    private const val CODE_EXCEPTION_ENTRY_BYTES: Int = 8

    // JVMS §4.4 constant-pool tags grouped by entry payload width.
    private const val TAG_UTF8: Int = 1
    private const val TAG_METHOD_HANDLE: Int = 15
    private val TWO_BYTE_TAGS: Set<Int> = setOf(7, 8, 16, 19, 20)
    private val FOUR_BYTE_TAGS: Set<Int> = setOf(3, 4, 9, 10, 11, 12, 17, 18)
    private val EIGHT_BYTE_DOUBLE_SLOT_TAGS: Set<Int> = setOf(5, 6)

    private val CODE_DEBUG_ATTRIBUTES: Set<String> =
        setOf("LineNumberTable", "LocalVariableTable", "LocalVariableTypeTable")
    private val CLASS_DEBUG_ATTRIBUTES: Set<String> =
        setOf("SourceFile", "SourceDebugExtension")

    fun strip(data: ByteArray): ByteArray {
        if (data.size < MIN_HEADER_BYTES || readU4(data, 0) != CLASSFILE_MAGIC) {
            return data
        }

        val constantPool = parseConstantPoolUtf8(data) ?: return data
        var pos = constantPool.endOffset

        val out = ByteArrayOutputStream(data.size)
        val dos = DataOutputStream(out)
        val interfacesCount = readU2(data, pos + 6)
        val headerEnd = pos + 8 + interfacesCount * 2
        dos.write(data, 0, headerEnd)
        pos = headerEnd

        // Fields table followed by methods table; both share the exact JVMS member_info layout.
        repeat(2) {
            val memberCount = readU2(data, pos)
            pos += 2
            dos.writeShort(memberCount)
            repeat(memberCount) {
                dos.write(data, pos, MEMBER_HEADER_BYTES)
                pos += MEMBER_HEADER_BYTES
                pos =
                    writeFilteredAttributes(
                        data = data,
                        startPos = pos,
                        utf8Pool = constantPool.utf8Entries,
                        dropNames = CODE_DEBUG_ATTRIBUTES,
                        out = dos,
                        recurseCode = true,
                    )
            }
        }

        pos =
            writeFilteredAttributes(
                data = data,
                startPos = pos,
                utf8Pool = constantPool.utf8Entries,
                dropNames = CLASS_DEBUG_ATTRIBUTES,
                out = dos,
                recurseCode = false,
            )
        return if (pos == data.size) out.toByteArray() else data
    }

    private fun parseConstantPoolUtf8(data: ByteArray): ConstantPoolScan? {
        val cpCount = readU2(data, 8)
        val utf8Entries = arrayOfNulls<String>(cpCount)
        var pos = MIN_HEADER_BYTES
        var index = 1
        while (index < cpCount) {
            if (pos >= data.size) {
                return null
            }
            val tag = data[pos++].toInt() and 0xFF
            when {
                tag == TAG_UTF8 -> {
                    val len = readU2(data, pos)
                    pos += 2
                    utf8Entries[index] = String(data, pos, len, Charsets.UTF_8)
                    pos += len
                }

                tag in FOUR_BYTE_TAGS -> pos += 4
                tag in EIGHT_BYTE_DOUBLE_SLOT_TAGS -> {
                    // JVMS §4.4.5: Long and Double entries occupy two consecutive pool indices.
                    pos += 8
                    index += 1
                }

                tag in TWO_BYTE_TAGS -> pos += 2
                tag == TAG_METHOD_HANDLE -> pos += 3
                else -> return null
            }
            index += 1
        }
        return ConstantPoolScan(utf8Entries = utf8Entries, endOffset = pos)
    }

    private fun writeFilteredAttributes(
        data: ByteArray,
        startPos: Int,
        utf8Pool: Array<String?>,
        dropNames: Set<String>,
        out: DataOutputStream,
        recurseCode: Boolean,
    ): Int {
        var pos = startPos
        val count = readU2(data, pos)
        pos += 2
        val kept = ArrayList<Pair<Int, ByteArray>>(count)
        repeat(count) {
            val nameIndex = readU2(data, pos)
            val length = readU4(data, pos + 2)
            val bodyStart = pos + ATTRIBUTE_HEADER_BYTES
            pos = bodyStart + length
            val name = utf8Pool.getOrNull(nameIndex)
            if (name == null || name !in dropNames) {
                val body =
                    if (recurseCode && name == "Code") {
                        filterCodeAttribute(data, bodyStart, length, utf8Pool, dropNames)
                    } else {
                        data.copyOfRange(bodyStart, bodyStart + length)
                    }
                kept.add(nameIndex to body)
            }
        }
        out.writeShort(kept.size)
        for ((nameIndex, body) in kept) {
            out.writeShort(nameIndex)
            out.writeInt(body.size)
            out.write(body)
        }
        return pos
    }

    private fun filterCodeAttribute(
        data: ByteArray,
        bodyStart: Int,
        length: Int,
        utf8Pool: Array<String?>,
        dropNames: Set<String>,
    ): ByteArray {
        val codeLength = readU4(data, bodyStart + 4)
        val exceptionTablePos = bodyStart + 8 + codeLength
        val exceptionCount = readU2(data, exceptionTablePos)
        val subAttributesPos = exceptionTablePos + 2 + exceptionCount * CODE_EXCEPTION_ENTRY_BYTES
        val codeOut = ByteArrayOutputStream(length)
        val dos = DataOutputStream(codeOut)
        dos.write(data, bodyStart, subAttributesPos - bodyStart)
        writeFilteredAttributes(data, subAttributesPos, utf8Pool, dropNames, dos, recurseCode = false)
        return codeOut.toByteArray()
    }

    private fun readU2(
        data: ByteArray,
        offset: Int,
    ): Int = ((data[offset].toInt() and 0xFF) shl 8) or (data[offset + 1].toInt() and 0xFF)

    private fun readU4(
        data: ByteArray,
        offset: Int,
    ): Int =
        ((data[offset].toInt() and 0xFF) shl 24) or
            ((data[offset + 1].toInt() and 0xFF) shl 16) or
            ((data[offset + 2].toInt() and 0xFF) shl 8) or
            (data[offset + 3].toInt() and 0xFF)

    private class ConstantPoolScan(
        val utf8Entries: Array<String?>,
        val endOffset: Int,
    )
}
