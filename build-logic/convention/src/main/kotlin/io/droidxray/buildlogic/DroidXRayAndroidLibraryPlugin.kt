package io.droidxray.buildlogic

import com.android.build.api.dsl.LibraryExtension
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.kotlin.dsl.configure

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
            pluginManager.apply(DroidXRayMavenPublishPlugin::class.java)
        }
    }
}
