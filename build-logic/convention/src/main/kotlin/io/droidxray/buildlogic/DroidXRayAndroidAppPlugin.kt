package io.droidxray.buildlogic

import com.android.build.api.dsl.ApplicationExtension
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.kotlin.dsl.configure

class DroidXRayAndroidAppPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            pluginManager.apply("com.android.application")
            pluginManager.apply("org.jetbrains.kotlin.android")

            extensions.configure<ApplicationExtension> {
                configureCommonAndroid(this)
                defaultConfig {
                    targetSdk = AndroidDefaults.TARGET_SDK
                }
                buildFeatures {
                    buildConfig = false
                }
            }

            configureKotlinAndroid(project = this, strictExplicitApi = false)
        }
    }
}
