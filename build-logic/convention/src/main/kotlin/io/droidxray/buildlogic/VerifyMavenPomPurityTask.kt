package io.droidxray.buildlogic

import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.provider.Property
import org.gradle.api.provider.SetProperty
import org.gradle.api.tasks.CacheableTask
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.InputFile
import org.gradle.api.tasks.OutputFile
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction
import org.w3c.dom.Element
import javax.xml.parsers.DocumentBuilderFactory

@CacheableTask
abstract class VerifyMavenPomPurityTask : DefaultTask() {
    @get:InputFile
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val pomFile: RegularFileProperty

    @get:Input
    abstract val expectedArtifactId: Property<String>

    @get:Input
    abstract val allowedDependencies: SetProperty<String>

    @get:OutputFile
    abstract val reportFile: RegularFileProperty

    @TaskAction
    fun verify() {
        val pom = pomFile.get().asFile
        if (!pom.exists()) {
            throw GradleException("Generated POM file not found: ${pom.absolutePath}")
        }

        val document = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(pom)
        document.documentElement.normalize()

        val actualDeps = linkedSetOf<String>()
        val depNodes = document.getElementsByTagName("dependency")
        for (i in 0 until depNodes.length) {
            val element = depNodes.item(i) as? Element ?: continue
            val groupId = element.childText("groupId")
            val artifactId = element.childText("artifactId")
            if (groupId.isNotEmpty() && artifactId.isNotEmpty()) {
                actualDeps.add("$groupId:$artifactId")
            }
        }

        val allowed = allowedDependencies.get()
        val unexpected = actualDeps - allowed
        val missing = allowed - actualDeps

        val report =
            buildString {
                appendLine("artifactId=${expectedArtifactId.get()}")
                appendLine("pomFile=${pom.name}")
                appendLine("dependencies=${actualDeps.sorted().joinToString(",")}")
                appendLine("allowed=${allowed.sorted().joinToString(",")}")
            }

        val outFile = reportFile.get().asFile
        outFile.parentFile.mkdirs()
        outFile.writeText(report)

        if (unexpected.isNotEmpty() || missing.isNotEmpty()) {
            throw GradleException(
                buildString {
                    appendLine("POM purity check failed for '${expectedArtifactId.get()}':")
                    if (unexpected.isNotEmpty()) {
                        appendLine("  Unexpected leaked dependencies: ${unexpected.sorted().joinToString(", ")}")
                    }
                    if (missing.isNotEmpty()) {
                        appendLine("  Missing required dependencies: ${missing.sorted().joinToString(", ")}")
                    }
                },
            )
        }

        logger.lifecycle(
            "[DroidXRay] POM purity verified for ${expectedArtifactId.get()}: " +
                actualDeps.sorted().joinToString(", "),
        )
    }

    private fun Element.childText(tagName: String): String {
        val nodes = getElementsByTagName(tagName)
        return if (nodes.length > 0) nodes.item(0).textContent.trim() else ""
    }
}
