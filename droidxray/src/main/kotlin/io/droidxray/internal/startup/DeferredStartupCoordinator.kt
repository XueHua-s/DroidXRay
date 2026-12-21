package io.droidxray.internal.startup

/**
 * Coordinates App Startup deferred launch with explicit manual `start()` / `stop()` calls.
 *
 * Ensures:
 * 1. Non-main processes skip initialization immediately with zero scheduling overhead.
 * 2. Auto-start is deferred to the end of the main-thread startup frame so synchronous
 *    `DroidXRay.configure { ... }` calls inside `Application.onCreate()` take effect before binding.
 * 3. If the host calls `DroidXRay.start(context)` or `DroidXRay.stop()` before the posted frame
 *    callback runs, the deferred auto-start becomes a no-op instead of double-starting or overriding `stop()`.
 */
internal class DeferredStartupCoordinator {
    private val lock = Any()
    private var generation: Long = 0L
    private var manuallyStarted: Boolean = false
    private var explicitlyStopped: Boolean = false

    fun scheduleAutoStart(
        isMainProcess: Boolean,
        postEndOfFrame: (() -> Unit) -> Unit,
        onLaunchBackground: () -> Unit,
    ): Boolean {
        if (!isMainProcess) {
            return false
        }
        val scheduledGen =
            synchronized(lock) {
                if (manuallyStarted || explicitlyStopped) {
                    return false
                }
                generation += 1L
                generation
            }
        postEndOfFrame {
            val shouldLaunch =
                synchronized(lock) {
                    !manuallyStarted && !explicitlyStopped && generation == scheduledGen
                }
            if (shouldLaunch) {
                onLaunchBackground()
            }
        }
        return true
    }

    fun recordManualStart() {
        synchronized(lock) {
            manuallyStarted = true
            explicitlyStopped = false
            generation += 1L
        }
    }

    fun recordExplicitStop() {
        synchronized(lock) {
            manuallyStarted = false
            explicitlyStopped = true
            generation += 1L
        }
    }

    fun reset() {
        synchronized(lock) {
            manuallyStarted = false
            explicitlyStopped = false
            generation += 1L
        }
    }
}
