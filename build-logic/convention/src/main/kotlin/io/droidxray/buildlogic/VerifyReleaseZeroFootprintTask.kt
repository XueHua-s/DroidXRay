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
import java.io.File
import java.util.Locale
import javax.inject.Inject

/**
 * Release zero-footprint and artifact-budget gate for DroidXRay.
 *
 * Enforces the project's red-line production invariants across both `:sample-app` and
 * `:sample-barebone` Release APKs (zero `io.droidxray.internal.*` classes, clean merged manifests,
 * DEX delta < 2 KB vs baseline) plus both `:droidxray` Release and Debug AARs (<= 350 KB total,
 * valid gzipped Web Console asset <= 180 KB, and required kept public API classes).
 *
 * Low-level binary APK/DEX/R8/Manifest/AAR parsing is delegated to [DexFootprintAnalyzer].
 */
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
            val analyzer = createAnalyzer()
            val failures = mutableListOf<String>()

            val sampleAppReport =
                verifySample(
                    name = "sample-app",
                    integratedApk = sampleAppIntegratedApk.get().asFile,
                    baselineApk = sampleAppBaselineApk.get().asFile,
                    mappingFile = sampleAppMappingFile.get().asFile,
                    forbidInternetPermission = false,
                    analyzer = analyzer,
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
                    analyzer = analyzer,
                    dexDeltaLimit = maxDexDeltaBytes.get(),
                    failures = failures,
                )
            val releaseAarReport =
                verifyAar(
                    label = "droidxray-release.aar",
                    aarFile = droidXRayReleaseAar.get().asFile,
                    analyzer = analyzer,
                    maxAarSizeBytes = maxAarBytes.get(),
                    maxWebBytes = maxWebConsoleBytes.get(),
                    verifyMinifiedPublicContract = true,
                    failures = failures,
                )
            val debugAarReport =
                verifyAar(
                    label = "droidxray-debug.aar",
                    aarFile = droidXRayDebugAar.get().asFile,
                    analyzer = analyzer,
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

        private fun createAnalyzer(): DexFootprintAnalyzer {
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
            return DexFootprintAnalyzer(
                execOperations = execOperations,
                dexdump = dexdump,
                aapt2 = aapt2,
                workDir = temporaryDir,
            )
        }

        private fun verifySample(
            name: String,
            integratedApk: File,
            baselineApk: File,
            mappingFile: File,
            forbidInternetPermission: Boolean,
            analyzer: DexFootprintAnalyzer,
            dexDeltaLimit: Long,
            failures: MutableList<String>,
        ): String {
            val snapshot = analyzer.analyzeApk(integratedApk, baselineApk, mappingFile)

            if (snapshot.totalDexClasses == 0) {
                failures.add("$name release APK produced zero DEX class descriptors from dexdump.")
            }
            if (snapshot.internalClasses.isNotEmpty()) {
                failures.add(
                    "$name release APK contains ${snapshot.internalClasses.size} " +
                        "io.droidxray.internal.* classes: ${snapshot.internalClasses}",
                )
            }
            if (snapshot.hasDroidXRayProvider) {
                failures.add("$name release merged manifest still contains DroidXRay/Startup provider or reference.")
            }
            if (forbidInternetPermission && snapshot.hasInternetPermission) {
                failures.add("$name release merged manifest unexpectedly contains android.permission.INTERNET.")
            }
            if (snapshot.dexDeltaBytes >= dexDeltaLimit) {
                failures.add(
                    "$name release DEX delta is ${snapshot.dexDeltaBytes} bytes " +
                        "(integrated=${snapshot.integratedDexBytes} B, baseline=${snapshot.baselineDexBytes} B), " +
                        "exceeding limit < $dexDeltaLimit bytes.",
                )
            }

            return "[$name] dexClasses=${snapshot.totalDexClasses}, " +
                "internalClasses=${snapshot.internalClasses.size}, " +
                "libraryClasses=${snapshot.libraryClasses}, " +
                "droidXRayProvider=${snapshot.hasDroidXRayProvider}, " +
                "internetPermission=${snapshot.hasInternetPermission}, " +
                "baselineDex=${snapshot.baselineDexBytes} B, " +
                "integratedDex=${snapshot.integratedDexBytes} B, " +
                "dexDelta=${snapshot.dexDeltaBytes} B (limit < $dexDeltaLimit B)"
        }

        private fun verifyAar(
            label: String,
            aarFile: File,
            analyzer: DexFootprintAnalyzer,
            maxAarSizeBytes: Long,
            maxWebBytes: Long,
            verifyMinifiedPublicContract: Boolean,
            failures: MutableList<String>,
        ): String {
            val snapshot = analyzer.inspectAar(aarFile, EMBEDDED_WEB_ASSET_PATH)

            if (snapshot.aarBytes > maxAarSizeBytes) {
                failures.add(
                    "$label is ${snapshot.aarBytes} bytes, exceeding hard budget <= $maxAarSizeBytes bytes (350 KB).",
                )
            }

            val webAssetBytes = snapshot.webAssetBytes
            if (webAssetBytes == null) {
                failures.add("$label is missing expected asset '$EMBEDDED_WEB_ASSET_PATH'.")
            } else {
                if (!snapshot.hasValidGzipMagic) {
                    failures.add("$label asset '$EMBEDDED_WEB_ASSET_PATH' does not start with gzip magic 1f 8b.")
                }
                if (webAssetBytes > maxWebBytes) {
                    failures.add(
                        "$label asset '$EMBEDDED_WEB_ASSET_PATH' is $webAssetBytes bytes, " +
                            "exceeding <= $maxWebBytes bytes.",
                    )
                }
            }

            if (!snapshot.hasClassesJar) {
                failures.add("$label is missing classes.jar.")
            } else if (verifyMinifiedPublicContract) {
                val missingEntries = REQUIRED_RELEASE_AAR_CLASSES.filterNot { it in snapshot.jarClassEntries }
                if (missingEntries.isNotEmpty()) {
                    failures.add("$label classes.jar missing required kept classes: $missingEntries")
                }
            }

            return "[$label] size=${snapshot.aarBytes} B (limit <= $maxAarSizeBytes B), " +
                "classes=${snapshot.jarClassEntries.size}, " +
                "asset=$EMBEDDED_WEB_ASSET_PATH (${webAssetBytes ?: -1L} B, gzipMagic=${snapshot.hasValidGzipMagic})"
        }

        companion object {
            const val MAX_DEX_DELTA_BYTES: Long = 2_048L
            const val MAX_AAR_BYTES: Long = 358_400L
            private const val EMBEDDED_WEB_ASSET_PATH: String = "assets/droidxray/index.html.gzip"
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
        }
    }
