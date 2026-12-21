package io.droidxray.internal.util

import java.util.concurrent.ConcurrentHashMap

/**
 * Classpath probe gate for optional `compileOnly` host dependencies (OkHttp, DataStore, Room/SQLite,
 * MMKV, Compose). Uses `Class.forName(name, false, loader)` so class static initializers (`<clinit>`)
 * are never triggered during detection.
 */
internal object ClassPresenceGate {
    private val cache = ConcurrentHashMap<String, Boolean>()

    internal fun isPresent(
        className: String,
        classLoader: ClassLoader? = defaultClassLoader(),
    ): Boolean {
        if (className.isBlank()) {
            return false
        }
        val defaultLoader = defaultClassLoader()
        if (classLoader === defaultLoader) {
            return cache[className]
                ?: checkClass(className, classLoader).also { present ->
                    cache.putIfAbsent(className, present)
                }
        }
        return checkClass(className, classLoader)
    }

    internal fun areAllPresent(
        vararg classNames: String,
        classLoader: ClassLoader? = defaultClassLoader(),
    ): Boolean = classNames.all { isPresent(it, classLoader) }

    internal fun clearCache() {
        cache.clear()
    }

    private fun checkClass(
        className: String,
        classLoader: ClassLoader?,
    ): Boolean =
        SafeCatcher
            .runIsolated {
                Class.forName(className, false, classLoader)
                true
            }.getOrDefault(false)

    private fun defaultClassLoader(): ClassLoader? {
        val own = ClassPresenceGate::class.java.classLoader
        return own ?: Thread.currentThread().contextClassLoader
    }
}
