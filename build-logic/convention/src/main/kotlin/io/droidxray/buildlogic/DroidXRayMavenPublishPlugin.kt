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

            val coordinates = resolveMavenCoordinates()

            group = coordinates.groupId
            version = coordinates.version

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
                            groupId = coordinates.groupId
                            artifactId = artifactName
                            version = coordinates.version
                            configurePom(
                                artifactId = artifactName,
                                coordinates = coordinates,
                            )
                        }
                    }
                }

                registerPomPurityVerification(artifactId = artifactName)
            }
        }
    }

    private fun Project.resolveMavenCoordinates(): MavenCoordinates {
        val isJitPack =
            providers
                .environmentVariable("JITPACK")
                .orNull
                ?.trim()
                .equals("true", ignoreCase = true)
        val configuredGroupId =
            providers
                .gradleProperty("POM_GROUP_ID")
                .orElse(PUBLISHED_GROUP_ID)
                .get()
                .trim()
        val configuredVersion =
            providers
                .gradleProperty("VERSION_NAME")
                .orElse(DEFAULT_VERSION)
                .get()
                .trim()
        val pomUrl =
            providers
                .gradleProperty("POM_URL")
                .orElse(DEFAULT_PROJECT_URL)
                .get()
                .trim()
        val scmUrl =
            providers
                .gradleProperty("POM_SCM_URL")
                .orElse(pomUrl)
                .get()
                .trim()
        val groupId =
            if (isJitPack) {
                deriveJitPackMultiModuleGroupId(
                    jitpackGroup = providers.environmentVariable("GROUP").orNull,
                    jitpackArtifact = providers.environmentVariable("ARTIFACT").orNull,
                    scmUrl = scmUrl,
                )
            } else {
                configuredGroupId
            }
        val version =
            if (isJitPack) {
                providers
                    .environmentVariable("VERSION")
                    .orNull
                    ?.trim()
                    ?.takeIf(String::isNotEmpty)
                    ?: configuredVersion
            } else {
                configuredVersion
            }
        val scmConnection =
            providers
                .gradleProperty("POM_SCM_CONNECTION")
                .orElse(deriveScmConnection(scmUrl))
                .get()
                .trim()
        val scmDevConnection =
            providers
                .gradleProperty("POM_SCM_DEV_CONNECTION")
                .orElse(deriveScmDevConnection(scmUrl))
                .get()
                .trim()
        val developerId =
            providers
                .gradleProperty("POM_DEVELOPER_ID")
                .orElse(DEFAULT_DEVELOPER_ID)
                .get()
                .trim()
        val developerName =
            providers
                .gradleProperty("POM_DEVELOPER_NAME")
                .orElse(DEFAULT_DEVELOPER_NAME)
                .get()
                .trim()

        return MavenCoordinates(
            groupId = groupId,
            version = version,
            pomUrl = pomUrl,
            scmUrl = scmUrl,
            scmConnection = scmConnection,
            scmDevConnection = scmDevConnection,
            developerId = developerId,
            developerName = developerName,
        )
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
        val localKeyringKeyId = normalizePgpKeyId(providers.gradleProperty("signing.keyId").orNull)
        val signingKeyId =
            normalizePgpKeyId(
                providers
                    .gradleProperty("signing.keyId")
                    .orElse(providers.gradleProperty("signingInMemoryKeyId"))
                    .orElse(providers.environmentVariable("ORG_GRADLE_PROJECT_signingInMemoryKeyId"))
                    .orNull,
            )

        if (!signingKey.isNullOrBlank() || !localKeyringKeyId.isNullOrBlank()) {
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

    private fun MavenPublication.configurePom(
        artifactId: String,
        coordinates: MavenCoordinates,
    ) {
        val (displayName, descriptionText) =
            when (artifactId) {
                "droidxray-noop" ->
                    "DroidXRay No-Op" to
                        "Zero-footprint < 2 KB release stub mirroring the DroidXRay public API for " +
                        "Android release builds (zero sockets, threads, I/O, or permissions)."

                else ->
                    "DroidXRay" to
                        "In-process Android debug runtime embedding a Claude Code & Cursor MCP server " +
                        "and single-file Web inspector: OkHttp live mocking, SQLite/Room/SQLCipher, " +
                        "SharedPreferences/DataStore/MMKV, and Jetpack Compose UI inspector."
            }

        pom {
            name.set(displayName)
            description.set(descriptionText)
            url.set(coordinates.pomUrl)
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
                    id.set(coordinates.developerId)
                    name.set(coordinates.developerName)
                    url.set(coordinates.pomUrl)
                }
            }
            scm {
                url.set(coordinates.scmUrl)
                connection.set(coordinates.scmConnection)
                developerConnection.set(coordinates.scmDevConnection)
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

    private data class MavenCoordinates(
        val groupId: String,
        val version: String,
        val pomUrl: String,
        val scmUrl: String,
        val scmConnection: String,
        val scmDevConnection: String,
        val developerId: String,
        val developerName: String,
    )

    companion object {
        const val PUBLISHED_GROUP_ID: String = "io.github.xuehua-s"
        const val DEFAULT_JITPACK_GROUP_ID: String = "com.github.XueHua-s.DroidXRay"
        const val DEFAULT_VERSION: String = "0.1.0"
        const val LOCAL_STAGING_REPO_NAME: String = "LocalStaging"
        private const val DEFAULT_PROJECT_URL: String = "https://github.com/XueHua-s/DroidXRay"
        private const val DEFAULT_DEVELOPER_ID: String = "droidxray"
        private const val DEFAULT_DEVELOPER_NAME: String = "DroidXRay Contributors"

        internal fun deriveJitPackMultiModuleGroupId(
            jitpackGroup: String?,
            jitpackArtifact: String?,
            scmUrl: String,
        ): String {
            val cleanGroup = jitpackGroup?.trim().orEmpty()
            val cleanArtifact = jitpackArtifact?.trim().orEmpty()
            if (cleanGroup.isNotEmpty() && cleanArtifact.isNotEmpty()) {
                return if (cleanGroup.endsWith(".$cleanArtifact", ignoreCase = true)) {
                    cleanGroup
                } else {
                    "$cleanGroup.$cleanArtifact"
                }
            }

            val cleanScm = scmUrl.trim().removeSuffix("/").removeSuffix(".git")
            val githubSlug =
                when {
                    cleanScm.startsWith("https://github.com/") -> cleanScm.removePrefix("https://github.com/")
                    cleanScm.startsWith("http://github.com/") -> cleanScm.removePrefix("http://github.com/")
                    else -> ""
                }
            val segments = githubSlug.split('/').filter(String::isNotBlank)
            return if (segments.size >= 2) {
                "com.github.${segments[0]}.${segments[1]}"
            } else {
                DEFAULT_JITPACK_GROUP_ID
            }
        }

        internal fun deriveScmConnection(scmUrl: String): String {
            val clean = scmUrl.trim().removeSuffix("/").removeSuffix(".git")
            return when {
                clean.startsWith("https://github.com/") -> {
                    val slug = clean.removePrefix("https://github.com/")
                    "scm:git:https://github.com/$slug.git"
                }

                clean.startsWith("http://github.com/") -> {
                    val slug = clean.removePrefix("http://github.com/")
                    "scm:git:https://github.com/$slug.git"
                }

                else -> "scm:git:$clean.git"
            }
        }

        internal fun deriveScmDevConnection(scmUrl: String): String {
            val clean = scmUrl.trim().removeSuffix("/").removeSuffix(".git")
            return if (clean.startsWith("https://github.com/")) {
                val slug = clean.removePrefix("https://github.com/")
                "scm:git:ssh://git@github.com/$slug.git"
            } else {
                "scm:git:$clean.git"
            }
        }

        internal fun normalizePgpKeyId(rawKeyId: String?): String? {
            val compact =
                rawKeyId
                    ?.filterNot(Char::isWhitespace)
                    ?.removePrefix("0x")
                    ?.removePrefix("0X")
                    .orEmpty()
            if (compact.isEmpty()) {
                return null
            }
            val isHex = compact.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }
            return when {
                isHex && compact.length > 8 -> compact.takeLast(8).uppercase()
                isHex -> compact.uppercase()
                else -> compact
            }
        }
    }
}
