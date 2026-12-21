package io.droidxray.internal.probes.files

import android.system.Os
import io.droidxray.internal.util.SafeCatcher
import java.io.File
import java.util.Locale

internal sealed class SandboxPathResult {
    internal class Allowed(
        val rootName: String,
        val rootCanonical: File,
        val targetCanonical: File,
        val normalizedRelativePath: String,
    ) : SandboxPathResult()

    internal class Denied(
        val httpStatus: Int,
        val errorCode: String,
        val message: String,
    ) : SandboxPathResult()
}

/**
 * Enforces canonical-path sandbox containment (G-SEC-01) and blocks writes/deletes targeting
 * Android-managed `databases` or `shared_prefs` directories (docs/06 §2.13).
 *
 * Combines `File.canonicalFile` (API 1) with per-component symlink inspection (`android.system.Os.readlink`
 * on Android API 21+ and reflection fallback to `java.nio.file.Files.readSymbolicLink` on JVM hosts)
 * so both live and dangling symlinks pointing outside the sandbox are rejected before any disk mutation.
 */
internal object SandboxPathGuard {
    const val ERR_PATH_TRAVERSAL_DENIED: String = "ERR_PATH_TRAVERSAL_DENIED"
    const val ERR_INVALID_ARGUMENT: String = "ERR_INVALID_ARGUMENT"
    const val ERR_ROOT_UNAVAILABLE: String = "ERR_ROOT_UNAVAILABLE"

    private const val MAX_SYMLINK_HOPS: Int = 8
    private val MANAGED_DIRECTORIES: Set<String> = setOf("databases", "shared_prefs")

    internal fun resolveForRead(
        rootsProvider: SandboxRootsProvider,
        rootName: String,
        relativePath: String,
    ): SandboxPathResult =
        resolve(
            rootsProvider = rootsProvider,
            rootName = rootName,
            relativePath = relativePath,
            forWriteOrDelete = false,
        )

    internal fun resolveForWriteOrDelete(
        rootsProvider: SandboxRootsProvider,
        rootName: String,
        relativePath: String,
    ): SandboxPathResult =
        resolve(
            rootsProvider = rootsProvider,
            rootName = rootName,
            relativePath = relativePath,
            forWriteOrDelete = true,
        )

    internal fun isInsideRoot(
        rootCanonical: File,
        candidateCanonical: File,
    ): Boolean {
        val rootPath = rootCanonical.path
        val candidatePath = candidateCanonical.path
        if (candidatePath == rootPath) {
            return true
        }
        val prefix = if (rootPath.endsWith(File.separator)) rootPath else rootPath + File.separator
        return candidatePath.startsWith(prefix)
    }

    private fun resolve(
        rootsProvider: SandboxRootsProvider,
        rootName: String,
        relativePath: String,
        forWriteOrDelete: Boolean,
    ): SandboxPathResult {
        val rootValidation = validateRootAndInput(rootsProvider, rootName, relativePath, forWriteOrDelete)
        if (rootValidation is SandboxPathResult.Denied) {
            return rootValidation
        }
        val rootDir = (rootValidation as RootLookup.Found).rootDir
        return resolveCanonical(rootName, rootDir, relativePath, forWriteOrDelete)
    }

    private fun validateRootAndInput(
        rootsProvider: SandboxRootsProvider,
        rootName: String,
        relativePath: String,
        forWriteOrDelete: Boolean,
    ): Any {
        if (!SandboxRootsProvider.isKnownRoot(rootName)) {
            return SandboxPathResult.Denied(
                httpStatus = 400,
                errorCode = ERR_INVALID_ARGUMENT,
                message = "Unknown sandbox root '$rootName'. Expected one of: ${SandboxRootsProvider.SUPPORTED_ROOTS}.",
            )
        }
        if (relativePath.indexOf('\u0000') >= 0) {
            return SandboxPathResult.Denied(
                httpStatus = 403,
                errorCode = ERR_PATH_TRAVERSAL_DENIED,
                message = "Null byte in path is forbidden.",
            )
        }
        if (forWriteOrDelete && relativePath.isBlank()) {
            return SandboxPathResult.Denied(
                httpStatus = 400,
                errorCode = ERR_INVALID_ARGUMENT,
                message = "relativePath must not be blank for write or delete operations.",
            )
        }
        val rootDir =
            rootsProvider.resolveRoot(rootName)
                ?: return SandboxPathResult.Denied(
                    httpStatus = 404,
                    errorCode = ERR_ROOT_UNAVAILABLE,
                    message = "Sandbox root '$rootName' is not available on this device.",
                )
        return RootLookup.Found(rootDir)
    }

    private fun resolveCanonical(
        rootName: String,
        rootDir: File,
        relativePath: String,
        forWriteOrDelete: Boolean,
    ): SandboxPathResult {
        val resolvedFiles =
            SafeCatcher
                .runIsolated {
                    val rootCanonical = rootDir.canonicalFile
                    val targetRaw = if (relativePath.isEmpty()) rootCanonical else File(rootCanonical, relativePath)
                    val targetCanonical = targetRaw.canonicalFile
                    Triple(rootCanonical, targetRaw, targetCanonical)
                }.getOrElse { err ->
                    return SandboxPathResult.Denied(
                        httpStatus = 403,
                        errorCode = ERR_PATH_TRAVERSAL_DENIED,
                        message = "Unable to canonicalize sandbox path: ${err.message}",
                    )
                }

        val (rootCanonical, targetRaw, targetCanonical) = resolvedFiles
        if (!isInsideRoot(rootCanonical, targetCanonical) || hasEscapingSymlink(rootCanonical, targetRaw)) {
            return SandboxPathResult.Denied(
                httpStatus = 403,
                errorCode = ERR_PATH_TRAVERSAL_DENIED,
                message = "Path '$relativePath' escapes sandbox root '$rootName'.",
            )
        }

        val normalizedRel = computeNormalizedRelativePath(rootCanonical, targetCanonical)
        if (forWriteOrDelete) {
            val writeDenied = checkWriteTargetRules(rootName, normalizedRel)
            if (writeDenied != null) {
                return writeDenied
            }
        }

        return SandboxPathResult.Allowed(
            rootName = rootName,
            rootCanonical = rootCanonical,
            targetCanonical = targetCanonical,
            normalizedRelativePath = normalizedRel,
        )
    }

    private fun hasEscapingSymlink(
        rootCanonical: File,
        targetRaw: File,
    ): Boolean {
        var cursor: File? = targetRaw
        val rootPath = rootCanonical.path
        while (cursor != null && cursor.path != rootPath) {
            if (isSymlinkEscapingRoot(rootCanonical, cursor)) {
                return true
            }
            cursor = cursor.parentFile
        }
        return false
    }

    private fun isSymlinkEscapingRoot(
        rootCanonical: File,
        candidate: File,
    ): Boolean {
        var current = candidate
        var hops = 0
        while (hops < MAX_SYMLINK_HOPS) {
            val linkTargetPath = readSymlinkTarget(current) ?: return false
            val rawTarget = File(linkTargetPath)
            val resolved =
                if (rawTarget.isAbsolute) {
                    rawTarget
                } else {
                    File(current.parentFile ?: rootCanonical, linkTargetPath)
                }
            val canonicalTarget = SafeCatcher.runIsolatedOrNull { resolved.canonicalFile } ?: return true
            if (!isInsideRoot(rootCanonical, canonicalTarget)) {
                return true
            }
            current = canonicalTarget
            hops++
        }
        return true
    }

    private fun readSymlinkTarget(file: File): String? {
        val fromAndroidOs = SafeCatcher.runIsolatedOrNull { Os.readlink(file.path) }
        if (fromAndroidOs != null) {
            return fromAndroidOs
        }
        return readSymlinkViaJvmNio(file)
    }

    private fun readSymlinkViaJvmNio(file: File): String? =
        SafeCatcher.runIsolatedOrNull {
            val toPathMethod = File::class.java.getMethod("toPath")
            val nioPath = toPathMethod.invoke(file)
            val pathClass = Class.forName("java.nio.file.Path")
            val filesClass = Class.forName("java.nio.file.Files")
            val isSymlink = filesClass.getMethod("isSymbolicLink", pathClass).invoke(null, nioPath) as Boolean
            if (!isSymlink) {
                null
            } else {
                filesClass.getMethod("readSymbolicLink", pathClass).invoke(null, nioPath)?.toString()
            }
        }

    private fun checkWriteTargetRules(
        rootName: String,
        normalizedRel: String,
    ): SandboxPathResult.Denied? {
        if (normalizedRel.isEmpty()) {
            return SandboxPathResult.Denied(
                httpStatus = 403,
                errorCode = ERR_PATH_TRAVERSAL_DENIED,
                message = "Refusing to overwrite or delete sandbox root '$rootName'.",
            )
        }
        val firstSegment = normalizedRel.substringBefore('/').lowercase(Locale.ROOT)
        if (firstSegment in MANAGED_DIRECTORIES) {
            return SandboxPathResult.Denied(
                httpStatus = 403,
                errorCode = ERR_PATH_TRAVERSAL_DENIED,
                message = "Writes or deletes targeting managed directory '$firstSegment' are forbidden.",
            )
        }
        return null
    }

    private fun computeNormalizedRelativePath(
        rootCanonical: File,
        targetCanonical: File,
    ): String {
        val rootPath = rootCanonical.path
        val targetPath = targetCanonical.path
        if (targetPath == rootPath) {
            return ""
        }
        val prefix = if (rootPath.endsWith(File.separator)) rootPath else rootPath + File.separator
        val rawRelative = targetPath.substring(prefix.length)
        return if (File.separatorChar == '/') {
            rawRelative
        } else {
            rawRelative.replace(File.separatorChar, '/')
        }
    }

    private sealed class RootLookup {
        class Found(
            val rootDir: File,
        ) : RootLookup()
    }
}
