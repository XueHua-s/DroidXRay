import com.android.build.api.variant.HostTestBuilder
import io.droidmcp.buildlogic.BuildWebConsoleTask
import io.droidmcp.buildlogic.VerifyWebConsoleSizeTask

plugins {
    alias(libs.plugins.droidmcp.android.library)
    alias(libs.plugins.droidmcp.quality)
    alias(libs.plugins.droidmcp.api.validation)
}

val generatedAssetsDir = layout.buildDirectory.dir("generated/assets")
// Packaged as .gzip (not .gz) because AGP's AssetItem.shouldBeUnGzipped unconditionally
// gunzips and strips .gz assets during asset merging.
val generatedWebConsoleAsset = layout.buildDirectory.file("generated/assets/droidmcp/index.html.gzip")

android {
    namespace = "io.droidmcp"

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
        description = "Verifies that generated droidmcp/index.html.gzip does not exceed 184,320 bytes (180 KB)."
        webConsoleAsset.set(buildWebConsole.flatMap { it.outputGzFile })
        maxSizeBytes.set(VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES)
        reportFile.set(layout.buildDirectory.file("reports/droidmcp/web-console-size.txt"))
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
