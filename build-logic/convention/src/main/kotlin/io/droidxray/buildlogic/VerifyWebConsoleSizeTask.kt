package io.droidxray.buildlogic

import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.provider.Property
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.InputFile
import org.gradle.api.tasks.OutputFile
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction

abstract class VerifyWebConsoleSizeTask : DefaultTask() {
    @get:InputFile
    @get:PathSensitive(PathSensitivity.NONE)
    abstract val webConsoleAsset: RegularFileProperty

    @get:Input
    abstract val maxSizeBytes: Property<Long>

    @get:OutputFile
    abstract val reportFile: RegularFileProperty

    @TaskAction
    fun verifySize() {
        val assetFile = webConsoleAsset.get().asFile
        val limit = maxSizeBytes.get()

        if (!assetFile.isFile) {
            throw GradleException("Missing web console asset: ${assetFile.absolutePath}")
        }

        val actualSize = assetFile.length()
        if (actualSize <= 0L) {
            throw GradleException("Web console asset is empty: ${assetFile.absolutePath}")
        }

        if (actualSize > limit) {
            throw GradleException(
                "Web console asset ${assetFile.name} is $actualSize bytes, exceeding the $limit-byte " +
                    "(180 KB) hard budget by ${actualSize - limit} bytes.",
            )
        }

        val report = reportFile.get().asFile
        report.parentFile?.mkdirs()
        report.writeText("asset=${assetFile.name}\nsizeBytes=$actualSize\nlimitBytes=$limit\nstatus=OK\n")

        logger.lifecycle(
            "Verified ${assetFile.name} size: $actualSize / $limit bytes (OK).",
        )
    }

    companion object {
        const val MAX_WEB_CONSOLE_BYTES: Long = 184_320L
    }
}
