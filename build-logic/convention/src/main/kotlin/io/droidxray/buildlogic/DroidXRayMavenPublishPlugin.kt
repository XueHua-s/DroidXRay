package io.droidxray.buildlogic

import com.android.build.api.dsl.LibraryExtension
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.api.publish.PublishingExtension
import org.gradle.api.publish.maven.MavenPublication
import org.gradle.api.publish.maven.tasks.GenerateMavenPom
import org.gradle.kotlin.dsl.configure
import org.gradle.kotlin.dsl.create
import org.gradle.kotlin.dsl.get
import org.gradle.kotlin.dsl.getByType
import org.gradle.kotlin.dsl.named
import org.gradle.kotlin.dsl.register
import org.gradle.plugins.signing.SigningExtension

class DroidXRayMavenPublishPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            pluginManager.apply("maven-publish")

            val resolvedVersion =
                providers
                    .gradleProperty("VERSION_NAME")
                    .orElse(DEFAULT_VERSION)
                    .get()

            group = PUBLISHED_GROUP_ID
            version = resolvedVersion

            extensions.configure<LibraryExtension> {
                publishing {
                    singleVariant("release") {
                        withSourcesJar()
                        withJavadocJar()
                    }
                }
            }

            val stagingRepoUri =
                rootProject.layout.buildDirectory
                    .dir("maven-staging")
                    .get()
                    .asFile
                    .toURI()

            extensions.configure<PublishingExtension> {
                repositories {
                    maven {
                        name = LOCAL_STAGING_REPO_NAME
                        url = stagingRepoUri
                    }
                }
            }

            configureOptionalSigning()

            afterEvaluate {
                val artifactName = project.name
                extensions.configure<PublishingExtension> {
                    publications {
                        create<MavenPublication>("release") {
                            from(components["release"])
                            groupId = PUBLISHED_GROUP_ID
                            artifactId = artifactName
                            version = resolvedVersion
                            configurePom(artifactId = artifactName)
                        }
                    }
                }

                registerPomPurityVerification(artifactId = artifactName)
            }
        }
    }

    private fun Project.configureOptionalSigning() {
        val signingKey =
            providers
                .gradleProperty("signingInMemoryKey")
                .orElse(providers.environmentVariable("ORG_GRADLE_PROJECT_signingInMemoryKey"))
                .orNull
        val signingPassword =
            providers
                .gradleProperty("signingInMemoryKeyPassword")
                .orElse(providers.environmentVariable("ORG_GRADLE_PROJECT_signingInMemoryKeyPassword"))
                .orNull
        val signingKeyId =
            providers
                .gradleProperty("signing.keyId")
                .orElse(providers.gradleProperty("signingInMemoryKeyId"))
                .orElse(providers.environmentVariable("ORG_GRADLE_PROJECT_signingInMemoryKeyId"))
                .orNull

        if (!signingKey.isNullOrBlank() || !signingKeyId.isNullOrBlank()) {
            pluginManager.apply("signing")
            extensions.configure<SigningExtension> {
                if (!signingKey.isNullOrBlank()) {
                    if (!signingKeyId.isNullOrBlank()) {
                        useInMemoryPgpKeys(signingKeyId, signingKey, signingPassword.orEmpty())
                    } else {
                        useInMemoryPgpKeys(signingKey, signingPassword.orEmpty())
                    }
                }
                val publishing = extensions.getByType<PublishingExtension>()
                sign(publishing.publications)
            }
        }
    }

    private fun MavenPublication.configurePom(artifactId: String) {
        val (displayName, descriptionText) =
            when (artifactId) {
                "droidxray-noop" ->
                    "DroidXRay No-Op" to
                        "Zero-footprint no-op stub mirroring the DroidXRay public API for Android release builds."

                else ->
                    "DroidXRay" to
                        "In-process MCP Streamable HTTP server and single-file Web inspector for Android debug builds."
            }

        pom {
            name.set(displayName)
            description.set(descriptionText)
            url.set(PROJECT_URL)
            inceptionYear.set("2026")
            licenses {
                license {
                    name.set("The Apache License, Version 2.0")
                    url.set("https://www.apache.org/licenses/LICENSE-2.0.txt")
                    distribution.set("repo")
                }
            }
            developers {
                developer {
                    id.set("droidxray")
                    name.set("DroidXRay Contributors")
                    url.set(PROJECT_URL)
                }
            }
            scm {
                url.set(PROJECT_URL)
                connection.set(SCM_CONNECTION)
                developerConnection.set(SCM_DEV_CONNECTION)
            }
        }
    }

    private fun Project.registerPomPurityVerification(artifactId: String) {
        val allowedDeps =
            when (artifactId) {
                "droidxray-noop" -> setOf("org.jetbrains.kotlin:kotlin-stdlib")
                else -> setOf("org.jetbrains.kotlin:kotlin-stdlib", "androidx.startup:startup-runtime")
            }

        val generatePomTask = tasks.named<GenerateMavenPom>("generatePomFileForReleasePublication")
        tasks.register<VerifyMavenPomPurityTask>("verifyMavenPomPurity") {
            group = "verification"
            description = "Verifies that the published POM for $artifactId contains only permitted runtime deps."
            dependsOn(generatePomTask)
            pomFile.set(layout.file(generatePomTask.map { it.destination }))
            expectedArtifactId.set(artifactId)
            allowedDependencies.set(allowedDeps)
            reportFile.set(layout.buildDirectory.file("reports/droidxray/pom-purity-$artifactId.txt"))
        }
    }

    companion object {
        const val PUBLISHED_GROUP_ID: String = "io.github.droidxray"
        const val DEFAULT_VERSION: String = "0.1.0"
        const val LOCAL_STAGING_REPO_NAME: String = "LocalStaging"
        private const val PROJECT_URL: String = "https://github.com/droidxray/droidxray"
        private const val SCM_CONNECTION: String = "scm:git:git://github.com/droidxray/droidxray.git"
        private const val SCM_DEV_CONNECTION: String = "scm:git:ssh://git@github.com/droidxray/droidxray.git"
    }
}
