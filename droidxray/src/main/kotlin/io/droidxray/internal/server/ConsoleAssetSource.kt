package io.droidxray.internal.server

import java.io.InputStream

/**
 * Platform-independent abstraction over Android's `AssetManager` so the embedded HTTP kernel
 * carries zero Android framework dependencies and executes deterministically on the host JVM.
 */
internal fun interface ConsoleAssetSource {
    /**
     * Opens the static asset at [assetPath] (for example [DEFAULT_CONSOLE_ASSET_PATH]),
     * or returns `null` when unavailable. Caller owns closing the returned [InputStream].
     */
    fun openAsset(assetPath: String): InputStream?

    companion object {
        const val DEFAULT_CONSOLE_ASSET_PATH: String = "droidxray/index.html.gzip"
        val EMPTY: ConsoleAssetSource = ConsoleAssetSource { null }
    }
}
