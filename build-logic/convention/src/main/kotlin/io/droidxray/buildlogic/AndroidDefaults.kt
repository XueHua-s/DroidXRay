package io.droidxray.buildlogic

import com.android.build.api.dsl.CommonExtension
import org.gradle.api.GradleException
import org.gradle.api.JavaVersion
import org.gradle.api.Project
import org.gradle.api.artifacts.VersionCatalog
import org.gradle.api.artifacts.VersionCatalogsExtension
import org.gradle.api.provider.Provider
import org.gradle.kotlin.dsl.configure
import org.gradle.kotlin.dsl.getByType
import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import org.jetbrains.kotlin.gradle.dsl.KotlinAndroidProjectExtension
import java.util.Properties

object AndroidDefaults {
    const val COMPILE_SDK: Int = 35
    const val MIN_SDK: Int = 23
    const val TARGET_SDK: Int = 35
    const val BUILD_TOOLS_VERSION: String = "35.0.0"

    fun resolveBuildToolsDirPath(project: Project): Provider<String> =
        project.providers
            .fileContents(project.layout.projectDirectory.file("local.properties"))
            .asText
            .map { text ->
                val props = Properties().apply { load(text.reader()) }
                props.getProperty("sdk.dir").orEmpty().trim()
            }.orElse(project.providers.environmentVariable("ANDROID_HOME"))
            .orElse(project.providers.environmentVariable("ANDROID_SDK_ROOT"))
            .map { sdkPath ->
                if (sdkPath.isBlank()) {
                    throw GradleException(
                        "Unable to resolve Android SDK directory from local.properties or ANDROID_HOME.",
                    )
                }
                "$sdkPath/build-tools/$BUILD_TOOLS_VERSION"
            }
}

internal fun Project.libsCatalog(): VersionCatalog = extensions.getByType<VersionCatalogsExtension>().named("libs")

internal fun configureCommonAndroid(extension: CommonExtension<*, *, *, *, *, *>) {
    extension.apply {
        compileSdk = AndroidDefaults.COMPILE_SDK
        buildToolsVersion = AndroidDefaults.BUILD_TOOLS_VERSION

        defaultConfig {
            minSdk = AndroidDefaults.MIN_SDK
        }

        compileOptions {
            sourceCompatibility = JavaVersion.VERSION_17
            targetCompatibility = JavaVersion.VERSION_17
        }
    }
}

internal fun configureKotlinAndroid(
    project: Project,
    strictExplicitApi: Boolean,
) {
    project.extensions.configure<KotlinAndroidProjectExtension> {
        if (strictExplicitApi) {
            explicitApi()
        }
        compilerOptions {
            jvmTarget.set(JvmTarget.JVM_17)
        }
    }
}
