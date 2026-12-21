package io.droidxray.buildlogic

import org.gradle.api.Action
import org.gradle.api.Task
import org.gradle.api.file.RegularFile
import org.gradle.api.provider.Provider
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.CRC32
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream

/**
 * Gradle Configuration-Cache-safe post-packaging action that repacks an AAR with a solid-deflated
 * `classes.jar` to stay comfortably within DroidXRay's 350 KB AAR budget.
 *
 * How it saves ~45 KB without sacrificing public API fidelity:
 * 1. Inner `classes.jar` entries are sorted deterministically (`time = 0L`) and written as
 *    uncompressed [ZipEntry.STORED] entries, while the outer `.aar` is deflated at
 *    [Deflater.BEST_COMPRESSION]. That lets a single cross-class DEFLATE dictionary deduplicate
 *    shared constant-pool strings and bytecode patterns across all classes.
 * 2. Already-compressed `*.gzip` assets (the embedded Web Console bundle) are kept [ZipEntry.STORED]
 *    inside the outer `.aar` to avoid double-compression bloat and honor `noCompress += "gzip"`.
 * 3. Obfuscated internal classes under [obfuscatedPackagePrefix] have optional JVM debug attributes
 *    stripped via [ClassDebugAttributeStripper], leaving public API classes (`@kotlin.Metadata`)
 *    and `DroidXRayInitializer` untouched.
 *
 * Cross-module invariant: [DEFAULT_OBFUSCATED_PACKAGE_PREFIX] must stay aligned with
 * `-repackageclasses 'io.droidxray.internal.r8'` in `droidxray/proguard-rules.pro`.
 */
class AarSolidRepackAction(
    private val aarFile: Provider<RegularFile>,
    private val classesJar: Provider<RegularFile>,
    private val obfuscatedPackagePrefix: String = DEFAULT_OBFUSCATED_PACKAGE_PREFIX,
) : Action<Task> {
    override fun execute(task: Task) {
        val targetAar = aarFile.get().asFile
        val storedClassesJar = buildStoredClassesJar(classesJar.get().asFile)
        repackAarArchive(targetAar, storedClassesJar)
    }

    private fun buildStoredClassesJar(sourceJar: File): ByteArray =
        ByteArrayOutputStream().use { jarBytes ->
            ZipOutputStream(jarBytes).use { jarOut ->
                jarOut.setMethod(ZipOutputStream.STORED)
                ZipFile(sourceJar).use { srcJar ->
                    val entries = srcJar.entries().toList().sortedBy { it.name }
                    for (entry in entries) {
                        val rawData = srcJar.getInputStream(entry).use { it.readBytes() }
                        val data =
                            if (entry.name.startsWith(obfuscatedPackagePrefix) && entry.name.endsWith(".class")) {
                                ClassDebugAttributeStripper.strip(rawData)
                            } else {
                                rawData
                            }
                        val storedEntry = storedZipEntry(entry.name, data, time = 0L)
                        jarOut.putNextEntry(storedEntry)
                        jarOut.write(data)
                        jarOut.closeEntry()
                    }
                }
            }
            jarBytes.toByteArray()
        }

    private fun repackAarArchive(
        targetAar: File,
        storedClassesJar: ByteArray,
    ) {
        val tempAar = File(targetAar.parentFile, "${targetAar.name}.repack.tmp")
        ZipFile(targetAar).use { srcAar ->
            ZipOutputStream(tempAar.outputStream().buffered()).use { aarOut ->
                aarOut.setLevel(Deflater.BEST_COMPRESSION)
                for (entry in srcAar.entries().toList()) {
                    val data =
                        if (entry.name == "classes.jar") {
                            storedClassesJar
                        } else {
                            srcAar.getInputStream(entry).use { it.readBytes() }
                        }
                    val outEntry =
                        if (entry.name.endsWith(".gzip")) {
                            storedZipEntry(entry.name, data, time = entry.time)
                        } else {
                            ZipEntry(entry.name).apply { time = entry.time }
                        }
                    aarOut.putNextEntry(outEntry)
                    aarOut.write(data)
                    aarOut.closeEntry()
                }
            }
        }
        check(tempAar.renameTo(targetAar)) { "Failed to replace ${targetAar.absolutePath}" }
    }

    private fun storedZipEntry(
        name: String,
        data: ByteArray,
        time: Long,
    ): ZipEntry =
        ZipEntry(name).apply {
            method = ZipEntry.STORED
            size = data.size.toLong()
            compressedSize = data.size.toLong()
            crc = CRC32().apply { update(data) }.value
            this.time = time
        }

    companion object {
        const val DEFAULT_OBFUSCATED_PACKAGE_PREFIX: String = "io/droidxray/internal/r8/"
    }
}
