package io.droidxray.buildlogic

import com.android.build.api.dsl.LibraryExtension
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.kotlin.dsl.configure

/**
 * Convention plugin for published DroidXRay Android library modules (`:droidxray`, `:droidxray-noop`).
 *
 * Enforces `explicitApi()`, binary compatibility validation (`apiCheck`/`apiDump`), and Maven
 * publishing together so no library module can drift from dual-package API parity.
 */
class DroidXRayAndroidLibraryPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            pluginManager.apply("com.android.library")
            pluginManager.apply("org.jetbrains.kotlin.android")

            extensions.configure<LibraryExtension> {
                configureCommonAndroid(this)
                buildFeatures {
                    buildConfig = false
                    resValues = false
                }
            }

            configureKotlinAndroid(project = this, strictExplicitApi = true)
            pluginManager.apply("org.jetbrains.kotlinx.binary-compatibility-validator")
            pluginManager.apply(DroidXRayMavenPublishPlugin::class.java)
        }
    }
}
