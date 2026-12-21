package io.droidxray.buildlogic

import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.provider.Property
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.InputFile
import org.gradle.api.tasks.Internal
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction
import org.gradle.process.ExecOperations
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Locale
import java.util.zip.ZipFile
import java.util.zip.ZipInputStream
import javax.inject.Inject

abstract class VerifyReleaseZeroFootprintTask
    @Inject
    constructor(
        private val execOperations: ExecOperations,
    ) : DefaultTask() {
        @get:InputFile
        @get:PathSensitive(PathSensitivity.NONE)
        abstract val sampleAppIntegratedApk: RegularFileProperty

        @get:InputFile
        @get:PathSensitive(PathSensitivity.NONE)
        abstract val sampleAppBaselineApk: RegularFileProperty

        @get:InputFile
        @get:PathSensitive(PathSensitivity.NONE)
        abstract val sampleAppMappingFile: RegularFileProperty

        @get:InputFile
        @get:PathSensitive(PathSensitivity.NONE)
        abstract val sampleBareboneIntegratedApk: RegularFileProperty

        @get:InputFile
        @get:PathSensitive(PathSensitivity.NONE)
        abstract val sampleBareboneBaselineApk: RegularFileProperty

        @get:InputFile
        @get:PathSensitive(PathSensitivity.NONE)
        abstract val sampleBareboneMappingFile: RegularFileProperty

        @get:InputFile
        @get:PathSensitive(PathSensitivity.NONE)
        abstract val droidXRayReleaseAar: RegularFileProperty

        @get:InputFile
        @get:PathSensitive(PathSensitivity.NONE)
        abstract val droidXRayDebugAar: RegularFileProperty

        @get:Internal
        abstract val buildToolsDirPath: Property<String>

        @get:Input
        abstract val maxDexDeltaBytes: Property<Long>

        @get:Input
        abstract val maxAarBytes: Property<Long>

        @get:Input
        abstract val maxWebConsoleBytes: Property<Long>

        @TaskAction
        fun verify() {
            val toolsDir = File(buildToolsDirPath.get())
            val exeSuffix =
                if (System.getProperty("os.name").lowercase(Locale.ROOT).contains("win")) ".exe" else ""
            val dexdump = File(toolsDir, "dexdump$exeSuffix")
            val aapt2 = File(toolsDir, "aapt2$exeSuffix")

            if (!dexdump.isFile) {
                throw GradleException("Missing dexdump at ${dexdump.absolutePath}")
            }
            if (!aapt2.isFile) {
                throw GradleException("Missing aapt2 at ${aapt2.absolutePath}")
            }

            val failures = mutableListOf<String>()
            val sampleAppReport =
                verifySample(
                    name = "sample-app",
                    integratedApk = sampleAppIntegratedApk.get().asFile,
                    baselineApk = sampleAppBaselineApk.get().asFile,
                    mappingFile = sampleAppMappingFile.get().asFile,
                    forbidInternetPermission = false,
                    dexdump = dexdump,
                    aapt2 = aapt2,
                    dexDeltaLimit = maxDexDeltaBytes.get(),
                    failures = failures,
                )
            val bareboneReport =
                verifySample(
                    name = "sample-barebone",
                    integratedApk = sampleBareboneIntegratedApk.get().asFile,
                    baselineApk = sampleBareboneBaselineApk.get().asFile,
                    mappingFile = sampleBareboneMappingFile.get().asFile,
                    forbidInternetPermission = true,
                    dexdump = dexdump,
                    aapt2 = aapt2,
                    dexDeltaLimit = maxDexDeltaBytes.get(),
                    failures = failures,
                )
            val releaseAarReport =
                verifyAar(
                    label = "droidxray-release.aar",
                    aarFile = droidXRayReleaseAar.get().asFile,
                    maxAarSizeBytes = maxAarBytes.get(),
                    maxWebBytes = maxWebConsoleBytes.get(),
                    verifyMinifiedPublicContract = true,
                    failures = failures,
                )
            val debugAarReport =
                verifyAar(
                    label = "droidxray-debug.aar",
                    aarFile = droidXRayDebugAar.get().asFile,
                    maxAarSizeBytes = maxAarBytes.get(),
                    maxWebBytes = maxWebConsoleBytes.get(),
                    verifyMinifiedPublicContract = false,
                    failures = failures,
                )

            logger.lifecycle("=== DroidXRay Release Zero-Footprint & Size Report ===")
            logger.lifecycle(sampleAppReport)
            logger.lifecycle(bareboneReport)
            logger.lifecycle(releaseAarReport)
            logger.lifecycle(debugAarReport)

            if (failures.isNotEmpty()) {
                val message =
                    buildString {
                        appendLine("Release zero-footprint verification failed:")
                        failures.forEach { appendLine("  - $it") }
                    }.trimEnd()
                throw GradleException(message)
            }
        }

        private fun verifySample(
            name: String,
            integratedApk: File,
            baselineApk: File,
            mappingFile: File,
            forbidInternetPermission: Boolean,
            dexdump: File,
            aapt2: File,
            dexDeltaLimit: Long,
            failures: MutableList<String>,
        ): String {
            val integratedDexBytes = sumDexBytes(integratedApk)
            val baselineDexBytes = sumDexBytes(baselineApk)
            val dexDelta = integratedDexBytes - baselineDexBytes

            val obfuscatedToOriginal = parseR8ClassMapping(mappingFile)
            val rawDescriptors = collectDexClasses(integratedApk, dexdump)
            if (rawDescriptors.isEmpty()) {
                failures.add("$name release APK produced zero DEX class descriptors from dexdump.")
            }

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

            val manifestTree = dumpBinaryManifest(integratedApk, aapt2)
            val hasDroidXRayProvider =
                manifestTree.contains("DroidXRayInitializer") ||
                    manifestTree.contains("io.droidxray.internal") ||
                    manifestTree.contains("androidx.startup.InitializationProvider") ||
                    manifestTree.contains("androidx-startup")
            val hasInternetPermission = manifestTree.contains("android.permission.INTERNET")

            if (internalClasses.isNotEmpty()) {
                failures.add(
                    "$name release APK contains ${internalClasses.size} io.droidxray.internal.* classes: $internalClasses",
                )
            }
            if (hasDroidXRayProvider) {
                failures.add("$name release merged manifest still contains DroidXRay/Startup provider or reference.")
            }
            if (forbidInternetPermission && hasInternetPermission) {
                failures.add("$name release merged manifest unexpectedly contains android.permission.INTERNET.")
            }
            if (dexDelta >= dexDeltaLimit) {
                failures.add(
                    "$name release DEX delta is $dexDelta bytes (integrated=$integratedDexBytes B, " +
                        "baseline=$baselineDexBytes B), exceeding limit < $dexDeltaLimit bytes.",
                )
            }

            return "[$name] dexClasses=${rawDescriptors.size}, internalClasses=${internalClasses.size}, " +
                "libraryClasses=$libraryClasses, droidXRayProvider=$hasDroidXRayProvider, " +
                "internetPermission=$hasInternetPermission, baselineDex=$baselineDexBytes B, " +
                "integratedDex=$integratedDexBytes B, dexDelta=$dexDelta B (limit < $dexDeltaLimit B)"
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
                        val originalName = match.groupValues[1]
                        val obfuscatedName = match.groupValues[2]
                        map[obfuscatedName] = originalName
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

        private fun verifyAar(
            label: String,
            aarFile: File,
            maxAarSizeBytes: Long,
            maxWebBytes: Long,
            verifyMinifiedPublicContract: Boolean,
            failures: MutableList<String>,
        ): String {
            val aarBytes = aarFile.length()
            if (aarBytes > maxAarSizeBytes) {
                failures.add(
                    "$label is $aarBytes bytes, exceeding hard budget <= $maxAarSizeBytes bytes (350 KB).",
                )
            }

            var webAssetBytes = -1L
            var validGzipHeader = false
            var classCount = 0
            ZipFile(aarFile).use { zip ->
                val assetEntry = zip.getEntry(EMBEDDED_WEB_ASSET_PATH)
                if (assetEntry == null) {
                    failures.add("$label is missing expected asset '$EMBEDDED_WEB_ASSET_PATH'.")
                } else {
                    val bytes = zip.getInputStream(assetEntry).use { it.readBytes() }
                    webAssetBytes = bytes.size.toLong()
                    validGzipHeader = bytes.size >= 2 && bytes[0] == 0x1F.toByte() && bytes[1] == 0x8B.toByte()
                    if (!validGzipHeader) {
                        failures.add("$label asset '$EMBEDDED_WEB_ASSET_PATH' does not start with gzip magic 1f 8b.")
                    }
                    if (webAssetBytes > maxWebBytes) {
                        failures.add(
                            "$label asset '$EMBEDDED_WEB_ASSET_PATH' is $webAssetBytes bytes, exceeding <= $maxWebBytes bytes.",
                        )
                    }
                }

                val classesJarEntry = zip.getEntry("classes.jar")
                if (classesJarEntry == null) {
                    failures.add("$label is missing classes.jar.")
                } else {
                    val jarClasses = collectJarClassEntries(zip, classesJarEntry)
                    classCount = jarClasses.size
                    if (verifyMinifiedPublicContract) {
                        val missingEntries = REQUIRED_RELEASE_AAR_CLASSES.filterNot { it in jarClasses }
                        if (missingEntries.isNotEmpty()) {
                            failures.add("$label classes.jar missing required kept classes: $missingEntries")
                        }
                    }
                }
                Unit
            }

            return "[$label] size=$aarBytes B (limit <= $maxAarSizeBytes B), classes=$classCount, " +
                "asset=$EMBEDDED_WEB_ASSET_PATH ($webAssetBytes B, gzipMagic=$validGzipHeader)"
        }

        private fun collectJarClassEntries(
            aarZip: ZipFile,
            classesJarEntry: java.util.zip.ZipEntry,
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

        private fun collectDexClasses(
            apkFile: File,
            dexdump: File,
        ): List<String> {
            val classes = mutableListOf<String>()
            val tempDir = File(temporaryDir, "dex-${apkFile.nameWithoutExtension}")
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

        private fun dumpBinaryManifest(
            apkFile: File,
            aapt2: File,
        ): String {
            val stdout = ByteArrayOutputStream()
            execOperations.exec {
                commandLine(aapt2.absolutePath, "dump", "xmltree", apkFile.absolutePath, "--file", "AndroidManifest.xml")
                standardOutput = stdout
            }
            return stdout.toString(Charsets.UTF_8.name())
        }

        companion object {
            const val MAX_DEX_DELTA_BYTES: Long = 2_048L
            const val MAX_AAR_BYTES: Long = 358_400L
            private const val EMBEDDED_WEB_ASSET_PATH: String = "assets/droidxray/index.html.gzip"
            private const val INTERNAL_PACKAGE_PREFIX: String = "io.droidxray.internal."
            private const val DROIDXRAY_PACKAGE_PREFIX: String = "io.droidxray."
            private const val SAMPLE_PACKAGE_PREFIX: String = "io.droidxray.sample."
            private val REQUIRED_RELEASE_AAR_CLASSES: List<String> =
                listOf(
                    "io/droidxray/DroidXRay.class",
                    "io/droidxray/DroidXRayConfig.class",
                    "io/droidxray/DroidXRayConfig\$Builder.class",
                    "io/droidxray/DroidXRayOkHttp.class",
                    "io/droidxray/DroidXRayDataStore.class",
                    "io/droidxray/DroidXRaySqlite.class",
                    "io/droidxray/internal/startup/DroidXRayInitializer.class",
                )
            private val DEX_ENTRY_REGEX: Regex = Regex("^classes\\d*\\.dex$")
            private val CLASS_DESCRIPTOR_REGEX: Regex = Regex("Class descriptor\\s+:\\s+'([^']+)'")
            private val MAPPING_CLASS_REGEX: Regex = Regex("^([^\\s#][^\\s]*) -> ([^\\s:]+):$")
        }
    }
