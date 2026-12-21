package io.droidxray.buildlogic

import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.file.ConfigurableFileCollection
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.tasks.CacheableTask
import org.gradle.api.tasks.InputFiles
import org.gradle.api.tasks.Internal
import org.gradle.api.tasks.OutputFile
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction
import org.gradle.process.ExecOperations
import java.io.ByteArrayOutputStream
import java.util.Locale
import java.util.zip.GZIPOutputStream
import javax.inject.Inject

@CacheableTask
abstract class BuildWebConsoleTask
    @Inject
    constructor(
        private val execOperations: ExecOperations,
    ) : DefaultTask() {
        @get:InputFiles
        @get:PathSensitive(PathSensitivity.RELATIVE)
        abstract val webConsoleSourceFiles: ConfigurableFileCollection

        @get:Internal
        abstract val repoRootDir: DirectoryProperty

        @get:Internal
        abstract val packageJsonFile: RegularFileProperty

        @get:Internal
        abstract val distGzFile: RegularFileProperty

        @get:OutputFile
        abstract val outputGzFile: RegularFileProperty

        @TaskAction
        fun buildWebConsole() {
            val outFile = outputGzFile.get().asFile
            outFile.parentFile?.mkdirs()

            val packageJson = packageJsonFile.get().asFile
            val distGz = distGzFile.get().asFile

            when {
                packageJson.exists() -> {
                    val isWindows =
                        System
                            .getProperty("os.name")
                            .lowercase(Locale.ROOT)
                            .contains("win")
                    val pnpmCmd = if (isWindows) "pnpm.cmd" else "pnpm"

                    execOperations.exec {
                        workingDir = repoRootDir.get().asFile
                        commandLine(pnpmCmd, "--filter", "@droidxray/web-console", "build")
                    }

                    if (!distGz.isFile) {
                        throw GradleException(
                            "Web console build completed but expected artifact was not found: ${distGz.absolutePath}",
                        )
                    }
                    distGz.copyTo(outFile, overwrite = true)
                    logger.lifecycle(
                        "DroidXRay web-console built and copied to ${outFile.absolutePath} (${outFile.length()} bytes).",
                    )
                }

                distGz.isFile -> {
                    distGz.copyTo(outFile, overwrite = true)
                    logger.lifecycle(
                        "web-console/package.json not found; copied prebuilt ${distGz.absolutePath} " +
                            "(${outFile.length()} bytes).",
                    )
                }

                else -> {
                    logger.warn(
                        "web-console/package.json not found; writing placeholder gzipped HTML to ${outFile.absolutePath}.",
                    )
                    outFile.writeBytes(gzipPlaceholderHtml())
                }
            }
        }

        private fun gzipPlaceholderHtml(): ByteArray {
            val html =
                "<!doctype html><html><head><meta charset=\"utf-8\"><title>DroidXRay</title></head>" +
                    "<body><p>DroidXRay Web Console bundle not built yet.</p></body></html>"
            val buffer = ByteArrayOutputStream()
            GZIPOutputStream(buffer).use { gzip ->
                gzip.write(html.toByteArray(Charsets.UTF_8))
            }
            return buffer.toByteArray()
        }
    }
