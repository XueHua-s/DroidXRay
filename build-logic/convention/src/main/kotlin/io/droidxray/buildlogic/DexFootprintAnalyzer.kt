package io.droidxray.buildlogic

import org.gradle.api.GradleException
import org.gradle.process.ExecOperations
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipInputStream

internal data class ApkFootprintSnapshot(
    val integratedDexBytes: Long,
    val baselineDexBytes: Long,
    val dexDeltaBytes: Long,
    val totalDexClasses: Int,
    val internalClasses: List<String>,
    val libraryClasses: List<String>,
    val hasDroidXRayProvider: Boolean,
    val hasInternetPermission: Boolean,
)

internal data class AarInspectionSnapshot(
    val aarBytes: Long,
    val webAssetBytes: Long?,
    val hasValidGzipMagic: Boolean,
    val hasClassesJar: Boolean,
    val jarClassEntries: Set<String>,
)

/**
 * Inspects built Android Release APKs and published AARs for zero-footprint and artifact-budget
 * verification.
 *
 * Encapsulates all binary format knowledge—`classes*.dex` ZIP sizing, `dexdump` descriptor parsing,
 * R8 `mapping.txt` deobfuscation, `aapt2 dump xmltree` binary manifest inspection, gzip magic
 * validation, and nested `classes.jar` scanning—so [VerifyReleaseZeroFootprintTask] stays focused
 * purely on Gradle wiring and threshold policies.
 */
internal class DexFootprintAnalyzer(
    private val execOperations: ExecOperations,
    private val dexdump: File,
    private val aapt2: File,
    private val workDir: File,
) {
    fun analyzeApk(
        integratedApk: File,
        baselineApk: File,
        mappingFile: File,
    ): ApkFootprintSnapshot {
        val integratedDexBytes = sumDexBytes(integratedApk)
        val baselineDexBytes = sumDexBytes(baselineApk)
        val obfuscatedToOriginal = parseR8ClassMapping(mappingFile)
        val rawDescriptors = collectDexClasses(integratedApk)

        val resolvedNames =
            rawDescriptors.map { descriptor ->
                val rawDotName = descriptorToDotName(descriptor)
                val deobfuscatedName = obfuscatedToOriginal[rawDotName] ?: rawDotName
                rawDotName to deobfuscatedName
            }

        val internalClasses =
            resolvedNames
                .filter { (rawName, deobfuscatedName) ->
                    rawName.startsWith(INTERNAL_PACKAGE_PREFIX) ||
                        deobfuscatedName.startsWith(INTERNAL_PACKAGE_PREFIX)
                }.map { (rawName, deobfuscatedName) ->
                    if (rawName == deobfuscatedName) rawName else "$deobfuscatedName ($rawName)"
                }

        val libraryClasses =
            resolvedNames
                .map { (_, deobfuscatedName) -> deobfuscatedName }
                .filter {
                    it.startsWith(DROIDXRAY_PACKAGE_PREFIX) && !it.startsWith(SAMPLE_PACKAGE_PREFIX)
                }.distinct()
                .sorted()

        val manifestTree = dumpBinaryManifest(integratedApk)
        val hasDroidXRayProvider =
            manifestTree.contains("DroidXRayInitializer") ||
                manifestTree.contains("io.droidxray.internal") ||
                manifestTree.contains("androidx.startup.InitializationProvider") ||
                manifestTree.contains("androidx-startup")
        val hasInternetPermission = manifestTree.contains("android.permission.INTERNET")

        return ApkFootprintSnapshot(
            integratedDexBytes = integratedDexBytes,
            baselineDexBytes = baselineDexBytes,
            dexDeltaBytes = integratedDexBytes - baselineDexBytes,
            totalDexClasses = rawDescriptors.size,
            internalClasses = internalClasses,
            libraryClasses = libraryClasses,
            hasDroidXRayProvider = hasDroidXRayProvider,
            hasInternetPermission = hasInternetPermission,
        )
    }

    fun inspectAar(
        aarFile: File,
        webAssetPath: String,
    ): AarInspectionSnapshot {
        var webAssetBytes: Long? = null
        var hasValidGzipMagic = false
        var hasClassesJar = false
        var jarClassEntries: Set<String> = emptySet()

        ZipFile(aarFile).use { zip ->
            val assetEntry = zip.getEntry(webAssetPath)
            if (assetEntry != null) {
                val bytes = zip.getInputStream(assetEntry).use { it.readBytes() }
                webAssetBytes = bytes.size.toLong()
                hasValidGzipMagic =
                    bytes.size >= 2 &&
                    bytes[0] == GZIP_MAGIC_0 &&
                    bytes[1] == GZIP_MAGIC_1
            }

            val classesJarEntry = zip.getEntry("classes.jar")
            if (classesJarEntry != null) {
                hasClassesJar = true
                jarClassEntries = collectJarClassEntries(zip, classesJarEntry)
            }
        }

        return AarInspectionSnapshot(
            aarBytes = aarFile.length(),
            webAssetBytes = webAssetBytes,
            hasValidGzipMagic = hasValidGzipMagic,
            hasClassesJar = hasClassesJar,
            jarClassEntries = jarClassEntries,
        )
    }

    private fun parseR8ClassMapping(mappingFile: File): Map<String, String> {
        if (!mappingFile.isFile) {
            throw GradleException("Missing R8 mapping file: ${mappingFile.absolutePath}")
        }
        val map = HashMap<String, String>()
        mappingFile.useLines(Charsets.UTF_8) { lines ->
            lines.forEach { line ->
                val match = MAPPING_CLASS_REGEX.matchEntire(line)
                if (match != null) {
                    map[match.groupValues[2]] = match.groupValues[1]
                }
            }
        }
        return map
    }

    private fun descriptorToDotName(descriptor: String): String {
        val trimmed =
            if (descriptor.startsWith('L') && descriptor.endsWith(';')) {
                descriptor.substring(1, descriptor.length - 1)
            } else {
                descriptor
            }
        return trimmed.replace('/', '.')
    }

    private fun collectJarClassEntries(
        aarZip: ZipFile,
        classesJarEntry: ZipEntry,
    ): Set<String> {
        val classEntries = HashSet<String>()
        ZipInputStream(aarZip.getInputStream(classesJarEntry)).use { jarStream ->
            var entry = jarStream.nextEntry
            while (entry != null) {
                if (!entry.isDirectory && entry.name.endsWith(".class")) {
                    classEntries.add(entry.name)
                }
                jarStream.closeEntry()
                entry = jarStream.nextEntry
            }
        }
        return classEntries
    }

    private fun sumDexBytes(apkFile: File): Long {
        var total = 0L
        ZipFile(apkFile).use { zip ->
            val entries = zip.entries()
            while (entries.hasMoreElements()) {
                val entry = entries.nextElement()
                if (!entry.isDirectory && entry.name.matches(DEX_ENTRY_REGEX)) {
                    total +=
                        if (entry.size >= 0L) {
                            entry.size
                        } else {
                            zip.getInputStream(entry).use { it.readBytes().size.toLong() }
                        }
                }
            }
        }
        if (total <= 0L) {
            throw GradleException("No classes*.dex entries found inside ${apkFile.absolutePath}")
        }
        return total
    }

    private fun collectDexClasses(apkFile: File): List<String> {
        val classes = mutableListOf<String>()
        val tempDir = File(workDir, "dex-${apkFile.nameWithoutExtension}")
        tempDir.deleteRecursively()
        tempDir.mkdirs()

        ZipFile(apkFile).use { zip ->
            val entries = zip.entries()
            while (entries.hasMoreElements()) {
                val entry = entries.nextElement()
                if (!entry.isDirectory && entry.name.matches(DEX_ENTRY_REGEX)) {
                    val dexOut = File(tempDir, entry.name)
                    zip.getInputStream(entry).use { input ->
                        dexOut.outputStream().use { output -> input.copyTo(output) }
                    }
                    val stdout = ByteArrayOutputStream()
                    execOperations.exec {
                        commandLine(dexdump.absolutePath, dexOut.absolutePath)
                        standardOutput = stdout
                    }
                    stdout.toString(Charsets.UTF_8.name()).lineSequence().forEach { line ->
                        val match = CLASS_DESCRIPTOR_REGEX.find(line)
                        if (match != null) {
                            classes.add(match.groupValues[1])
                        }
                    }
                }
            }
        }
        return classes
    }

    private fun dumpBinaryManifest(apkFile: File): String {
        val stdout = ByteArrayOutputStream()
        execOperations.exec {
            commandLine(
                aapt2.absolutePath,
                "dump",
                "xmltree",
                apkFile.absolutePath,
                "--file",
                "AndroidManifest.xml",
            )
            standardOutput = stdout
        }
        return stdout.toString(Charsets.UTF_8.name())
    }

    companion object {
        private const val GZIP_MAGIC_0: Byte = 0x1F.toByte()
        private const val GZIP_MAGIC_1: Byte = 0x8B.toByte()
        private const val INTERNAL_PACKAGE_PREFIX: String = "io.droidxray.internal."
        private const val DROIDXRAY_PACKAGE_PREFIX: String = "io.droidxray."
        private const val SAMPLE_PACKAGE_PREFIX: String = "io.droidxray.sample."
        private val DEX_ENTRY_REGEX: Regex = Regex("^classes\\d*\\.dex$")
        private val CLASS_DESCRIPTOR_REGEX: Regex = Regex("Class descriptor\\s+:\\s+'([^']+)'")
        private val MAPPING_CLASS_REGEX: Regex = Regex("^([^\\s#][^\\s]*) -> ([^\\s:]+):$")
    }
}
