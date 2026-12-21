package io.droidxray.buildlogic

import com.diffplug.gradle.spotless.SpotlessExtension
import io.gitlab.arturbosch.detekt.Detekt
import io.gitlab.arturbosch.detekt.extensions.DetektExtension
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.kotlin.dsl.configure
import org.gradle.kotlin.dsl.withType

class DroidXRayQualityPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            val ktlintVersion = libsCatalog().findVersion("ktlint").get().requiredVersion
            val editorConfigFile = rootProject.file(".editorconfig")

            pluginManager.apply("com.diffplug.spotless")
            extensions.configure<SpotlessExtension> {
                kotlin {
                    if (project == rootProject) {
                        target("build-logic/**/*.kt")
                        targetExclude("build-logic/**/build/**")
                    } else {
                        target("src/**/*.kt")
                        targetExclude("**/build/**")
                    }
                    ktlint(ktlintVersion).setEditorConfigPath(editorConfigFile)
                }
                kotlinGradle {
                    if (project == rootProject) {
                        target("*.gradle.kts", "build-logic/**/*.kts")
                        targetExclude("build-logic/**/build/**")
                    } else {
                        target("*.gradle.kts")
                    }
                    ktlint(ktlintVersion).setEditorConfigPath(editorConfigFile)
                }
            }

            if (project != rootProject) {
                pluginManager.apply("io.gitlab.arturbosch.detekt")
                extensions.configure<DetektExtension> {
                    buildUponDefaultConfig = true
                    allRules = false
                    config.setFrom(rootProject.file("config/detekt/detekt.yml"))
                    parallel = true
                }
                tasks.withType<Detekt>().configureEach {
                    jvmTarget = "17"
                    reports {
                        xml.required.set(true)
                        html.required.set(true)
                        sarif.required.set(false)
                        md.required.set(false)
                    }
                }
            }
        }
    }
}
