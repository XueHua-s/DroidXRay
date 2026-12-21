package io.droidxray.internal.probes.files

import android.content.Context
import io.droidxray.internal.util.SafeCatcher
import java.io.File

/**
 * Resolves the three permitted app-private sandbox root directories (`files`, `cache`,
 * `external_files`) defined in docs/06 §2.12–13.
 */
internal interface SandboxRootsProvider {
    fun resolveRoot(rootName: String): File?

    companion object {
        const val ROOT_FILES: String = "files"
        const val ROOT_CACHE: String = "cache"
        const val ROOT_EXTERNAL_FILES: String = "external_files"

        val SUPPORTED_ROOTS: List<String> = listOf(ROOT_FILES, ROOT_CACHE, ROOT_EXTERNAL_FILES)

        internal fun isKnownRoot(rootName: String): Boolean = rootName in SUPPORTED_ROOTS

        internal fun fromContext(context: Context): SandboxRootsProvider {
            val appContext = context.applicationContext ?: context
            return object : SandboxRootsProvider {
                override fun resolveRoot(rootName: String): File? =
                    when (rootName) {
                        ROOT_FILES -> SafeCatcher.runIsolatedOrNull { appContext.filesDir }
                        ROOT_CACHE -> SafeCatcher.runIsolatedOrNull { appContext.cacheDir }
                        ROOT_EXTERNAL_FILES ->
                            SafeCatcher.runIsolatedOrNull { appContext.getExternalFilesDir(null) }
                        else -> null
                    }
            }
        }

        internal fun fromDirectories(
            filesDir: File?,
            cacheDir: File? = null,
            externalFilesDir: File? = null,
        ): SandboxRootsProvider =
            object : SandboxRootsProvider {
                override fun resolveRoot(rootName: String): File? =
                    when (rootName) {
                        ROOT_FILES -> filesDir
                        ROOT_CACHE -> cacheDir
                        ROOT_EXTERNAL_FILES -> externalFilesDir
                        else -> null
                    }
            }
    }
}
