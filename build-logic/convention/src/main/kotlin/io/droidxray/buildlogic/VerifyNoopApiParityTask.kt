package io.droidxray.buildlogic

import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.tasks.InputFile
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction
import kotlin.math.max

abstract class VerifyNoopApiParityTask : DefaultTask() {
    @get:InputFile
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val droidXRayApiFile: RegularFileProperty

    @get:InputFile
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val droidXRayNoopApiFile: RegularFileProperty

    @TaskAction
    fun verifyParity() {
        val mainFile = droidXRayApiFile.get().asFile
        val noopFile = droidXRayNoopApiFile.get().asFile

        if (!mainFile.isFile) {
            throw GradleException("Missing API dump file: ${mainFile.absolutePath}. Run ./gradlew apiDump.")
        }
        if (!noopFile.isFile) {
            throw GradleException("Missing API dump file: ${noopFile.absolutePath}. Run ./gradlew apiDump.")
        }

        val mainLines = normalizeApiLines(mainFile.readText(Charsets.UTF_8))
        val noopLines = normalizeApiLines(noopFile.readText(Charsets.UTF_8))

        if (mainLines == noopLines) {
            logger.lifecycle(
                "API parity verified: ${mainFile.name} and ${noopFile.name} match (${mainLines.size} lines).",
            )
            return
        }

        val diffBuilder =
            StringBuilder().apply {
                appendLine("Binary API mismatch between :droidxray (${mainFile.name}) and :droidxray-noop (${noopFile.name}):")
                val maxLines = max(mainLines.size, noopLines.size)
                for (index in 0 until maxLines) {
                    val left = mainLines.getOrNull(index)
                    val right = noopLines.getOrNull(index)
                    if (left != right) {
                        appendLine("Line ${index + 1}:")
                        appendLine("  - droidxray     : ${left ?: "<EOF>"}")
                        appendLine("  + droidxray-noop: ${right ?: "<EOF>"}")
                    }
                }
            }
        throw GradleException(diffBuilder.toString().trimEnd())
    }

    private fun normalizeApiLines(rawContent: String): List<String> {
        val normalized = rawContent.replace("\r\n", "\n").replace("\r", "\n")
        val lines = normalized.split("\n")
        return lines.mapIndexed { index, line ->
            val isHeaderComment = line.startsWith("//") || line.startsWith("#")
            if (index == 0 || isHeaderComment) {
                line.replace("droidxray-noop", "droidxray")
            } else {
                line
            }
        }
    }
}
