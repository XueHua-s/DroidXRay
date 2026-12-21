import com.android.build.api.variant.HostTestBuilder
import io.droidxray.buildlogic.BuildWebConsoleTask
import io.droidxray.buildlogic.VerifyWebConsoleSizeTask
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.File
import java.util.zip.CRC32
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream

plugins {
    alias(libs.plugins.droidxray.android.library)
    alias(libs.plugins.droidxray.quality)
    alias(libs.plugins.droidxray.api.validation)
}

val generatedAssetsDir = layout.buildDirectory.dir("generated/assets")
// Packaged as .gzip (not .gz) because AGP's AssetItem.shouldBeUnGzipped unconditionally
// gunzips and strips .gz assets during asset merging.
val generatedWebConsoleAsset = layout.buildDirectory.file("generated/assets/droidxray/index.html.gzip")

android {
    namespace = "io.droidxray"

    defaultConfig {
        consumerProguardFiles("consumer-rules.pro")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }

    androidResources {
        noCompress += "gzip"
    }

    sourceSets {
        named("main") {
            assets.srcDir(generatedAssetsDir)
        }
    }
}

androidComponents {
    // Release runs library-level R8 shrinking on internal APIs; unit tests run on unminified debug classes.
    beforeVariants(selector().withBuildType("release")) { variantBuilder ->
        variantBuilder.hostTests[HostTestBuilder.UNIT_TEST_TYPE]?.enable = false
        variantBuilder.enableAndroidTest = false
    }
}

kotlin {
    compilerOptions {
        freeCompilerArgs.addAll(
            "-Xno-param-assertions",
            "-Xno-call-assertions",
            "-Xno-receiver-assertions",
        )
    }
}

val buildWebConsole =
    tasks.register<BuildWebConsoleTask>("buildWebConsole") {
        group = "build"
        description = "Builds web-console via pnpm and copies index.html.gz into generated assets."

        val rootDir = rootProject.layout.projectDirectory
        val webPackageJson = rootDir.file("web-console/package.json")
        val webDistGz = rootDir.file("web-console/dist/index.html.gz")

        webConsoleSourceFiles.from(
            rootProject.fileTree("web-console/src"),
            rootDir.file("web-console/index.html"),
            webPackageJson,
            rootDir.file("web-console/vite.config.ts"),
            rootDir.file("pnpm-lock.yaml"),
            rootDir.file("web-console/pnpm-lock.yaml"),
        )
        if (!webPackageJson.asFile.exists()) {
            webConsoleSourceFiles.from(webDistGz)
        }

        repoRootDir.set(rootDir)
        packageJsonFile.set(webPackageJson)
        distGzFile.set(webDistGz)
        outputGzFile.set(generatedWebConsoleAsset)
    }

val verifyWebConsoleSize =
    tasks.register<VerifyWebConsoleSizeTask>("verifyWebConsoleSize") {
        group = "verification"
        description = "Verifies that generated droidxray/index.html.gzip does not exceed 184,320 bytes (180 KB)."
        webConsoleAsset.set(buildWebConsole.flatMap { it.outputGzFile })
        maxSizeBytes.set(VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES)
        reportFile.set(layout.buildDirectory.file("reports/droidxray/web-console-size.txt"))
    }

tasks
    .matching { task ->
        val isAssetsTask =
            (task.name.startsWith("generate") || task.name.startsWith("package") || task.name.startsWith("merge")) &&
                task.name.endsWith("Assets")
        val isLintTask =
            task.name.contains("LintModel") ||
                task.name.contains("LintReportModel") ||
                task.name.startsWith("lintAnalyze") ||
                task.name.startsWith("lintVitalAnalyze")
        isAssetsTask || isLintTask
    }.configureEach {
        dependsOn(buildWebConsole)
    }

class RepackAarWithSolidClassesJarAction(
    private val aarProvider: Provider<RegularFile>,
    private val classesJarProvider: Provider<RegularFile>,
) : Action<Task> {
    override fun execute(task: Task) {
        val aarFile = aarProvider.get().asFile
        val classesJarSource = classesJarProvider.get().asFile
        val storedClassesJar =
            ByteArrayOutputStream().use { jarBytes ->
                ZipOutputStream(jarBytes).use { jarOut ->
                    jarOut.setMethod(ZipOutputStream.STORED)
                    ZipFile(classesJarSource).use { srcJar ->
                        val entries = srcJar.entries().toList().sortedBy { it.name }
                        for (entry in entries) {
                            val rawData = srcJar.getInputStream(entry).use { it.readBytes() }
                            val data =
                                if (entry.name.startsWith("io/droidxray/internal/r8/") && entry.name.endsWith(".class")) {
                                    stripObfuscatedDebugAttributes(rawData)
                                } else {
                                    rawData
                                }
                            val storedEntry =
                                ZipEntry(entry.name).apply {
                                    method = ZipEntry.STORED
                                    size = data.size.toLong()
                                    compressedSize = data.size.toLong()
                                    crc = CRC32().apply { update(data) }.value
                                    time = 0L
                                }
                            jarOut.putNextEntry(storedEntry)
                            jarOut.write(data)
                            jarOut.closeEntry()
                        }
                    }
                }
                jarBytes.toByteArray()
            }

        val tempAar = File(aarFile.parentFile, "${aarFile.name}.repack.tmp")
        ZipFile(aarFile).use { srcAar ->
            ZipOutputStream(tempAar.outputStream().buffered()).use { aarOut ->
                aarOut.setLevel(Deflater.BEST_COMPRESSION)
                val entries = srcAar.entries().toList()
                for (entry in entries) {
                    val data =
                        if (entry.name == "classes.jar") {
                            storedClassesJar
                        } else {
                            srcAar.getInputStream(entry).use { it.readBytes() }
                        }
                    val outEntry =
                        ZipEntry(entry.name).apply {
                            time = entry.time
                            if (entry.name.endsWith(".gzip")) {
                                method = ZipEntry.STORED
                                size = data.size.toLong()
                                compressedSize = data.size.toLong()
                                crc = CRC32().apply { update(data) }.value
                            }
                        }
                    aarOut.putNextEntry(outEntry)
                    aarOut.write(data)
                    aarOut.closeEntry()
                }
            }
        }
        check(tempAar.renameTo(aarFile)) { "Failed to replace ${aarFile.absolutePath}" }
    }

    /**
     * Strips optional JVM debug attributes (`LineNumberTable`, `LocalVariableTable`,
     * `LocalVariableTypeTable`, `SourceFile`, `SourceDebugExtension`) from obfuscated
     * `io.droidxray.internal.r8.*` class bytecode emitted by R8, saving ~30 KB in the final AAR
     * while leaving all 6 public API classes and `DroidXRayInitializer` completely untouched.
     */
    private fun stripObfuscatedDebugAttributes(data: ByteArray): ByteArray {
        if (data.size < 10 || readU4(data, 0) != 0xCAFEBABE.toInt()) {
            return data
        }
        val cpCount = readU2(data, 8)
        val cp = arrayOfNulls<String>(cpCount)
        var pos = 10
        var i = 1
        while (i < cpCount) {
            if (pos >= data.size) return data
            when (data[pos++].toInt() and 0xFF) {
                1 -> {
                    val len = readU2(data, pos)
                    pos += 2
                    cp[i] = String(data, pos, len, Charsets.UTF_8)
                    pos += len
                }
                3, 4, 9, 10, 11, 12, 17, 18 -> pos += 4
                5, 6 -> {
                    pos += 8
                    i += 1
                }
                7, 8, 16, 19, 20 -> pos += 2
                15 -> pos += 3
                else -> return data
            }
            i += 1
        }
        val out = ByteArrayOutputStream(data.size)
        val dos = DataOutputStream(out)
        val ifacesCount = readU2(data, pos + 6)
        val headerEnd = pos + 8 + ifacesCount * 2
        dos.write(data, 0, headerEnd)
        pos = headerEnd

        val codeDrop = setOf("LineNumberTable", "LocalVariableTable", "LocalVariableTypeTable")
        val classDrop = setOf("SourceFile", "SourceDebugExtension")
        repeat(2) {
            val memberCount = readU2(data, pos)
            pos += 2
            dos.writeShort(memberCount)
            repeat(memberCount) {
                dos.write(data, pos, 6)
                pos += 6
                pos = writeFilteredAttributes(data, pos, cp, codeDrop, dos, recurseCode = true)
            }
        }
        pos = writeFilteredAttributes(data, pos, cp, classDrop, dos, recurseCode = false)
        return if (pos == data.size) out.toByteArray() else data
    }

    private fun writeFilteredAttributes(
        data: ByteArray,
        startPos: Int,
        cp: Array<String?>,
        dropNames: Set<String>,
        out: DataOutputStream,
        recurseCode: Boolean,
    ): Int {
        var pos = startPos
        val count = readU2(data, pos)
        pos += 2
        val kept = ArrayList<Pair<Int, ByteArray>>(count)
        repeat(count) {
            val nameIdx = readU2(data, pos)
            val length = readU4(data, pos + 2)
            val bodyStart = pos + 6
            pos = bodyStart + length
            val name = cp.getOrNull(nameIdx)
            if (name == null || name !in dropNames) {
                val body =
                    if (recurseCode && name == "Code") {
                        filterCodeAttribute(data, bodyStart, length, cp, dropNames)
                    } else {
                        data.copyOfRange(bodyStart, bodyStart + length)
                    }
                kept.add(nameIdx to body)
            }
        }
        out.writeShort(kept.size)
        for ((nameIdx, body) in kept) {
            out.writeShort(nameIdx)
            out.writeInt(body.size)
            out.write(body)
        }
        return pos
    }

    private fun filterCodeAttribute(
        data: ByteArray,
        bodyStart: Int,
        length: Int,
        cp: Array<String?>,
        dropNames: Set<String>,
    ): ByteArray {
        val codeLength = readU4(data, bodyStart + 4)
        val excPos = bodyStart + 8 + codeLength
        val excCount = readU2(data, excPos)
        val subAttrPos = excPos + 2 + excCount * 8
        val codeOut = ByteArrayOutputStream(length)
        val dos = DataOutputStream(codeOut)
        dos.write(data, bodyStart, subAttrPos - bodyStart)
        writeFilteredAttributes(data, subAttrPos, cp, dropNames, dos, recurseCode = false)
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
}

val minifiedReleaseClassesJar =
    layout.buildDirectory.file("intermediates/aar_main_jar/release/syncReleaseLibJars/classes.jar")
val releaseAarOutput = layout.buildDirectory.file("outputs/aar/droidxray-release.aar")
val debugAarOutput = layout.buildDirectory.file("outputs/aar/droidxray-debug.aar")

tasks.matching { it.name == "bundleReleaseAar" }.configureEach {
    doLast(RepackAarWithSolidClassesJarAction(releaseAarOutput, minifiedReleaseClassesJar))
}

tasks.matching { it.name == "bundleDebugAar" }.configureEach {
    // Repack debug AAR with the unobfuscated R8-shrunk classes.jar so both release & debug AARs
    // stay well within the 350 KB budget while unit tests still execute on unminified debug classes.
    dependsOn("syncReleaseLibJars")
    doLast(RepackAarWithSolidClassesJarAction(debugAarOutput, minifiedReleaseClassesJar))
}

tasks.named("check") {
    dependsOn(buildWebConsole, verifyWebConsoleSize)
}

dependencies {
    // ONLY permitted runtime dependency besides kotlin-stdlib
    implementation(libs.androidx.startup.runtime)

    // Optional host ecosystem libraries — strictly compileOnly (docs/03 §2)
    compileOnly(libs.okhttp)
    compileOnly(libs.androidx.datastore.preferences)
    compileOnly(libs.androidx.sqlite)
    compileOnly(libs.mmkv)
    compileOnly(libs.androidx.compose.ui)

    // JVM unit test dependencies
    testImplementation(libs.junit4)
    testImplementation(libs.org.json)
    testImplementation(libs.okhttp)
}
