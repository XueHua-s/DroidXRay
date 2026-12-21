package io.droidxray.buildlogic

import org.gradle.api.Plugin
import org.gradle.api.Project

class DroidXRayApiValidationPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        target.pluginManager.apply("org.jetbrains.kotlinx.binary-compatibility-validator")
    }
}
