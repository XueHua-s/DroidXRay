package io.droidmcp.internal.startup

import android.app.Activity
import android.app.Application
import android.os.Bundle
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Pure weak-reference state machine tracking the active foreground window without retaining strong references.
 *
 * Prefers the currently `RESUMED` instance and falls back to the last `STARTED` instance.
 * Triggers [onForegroundReturn] whenever the active started count transitions from `0 -> 1`.
 */
internal class ForegroundTracker<T : Any>(
    private val onForegroundReturn: () -> Unit,
    private val nameResolver: (T) -> String = { it.javaClass.name },
) {
    private val lock = Any()
    private var resumedRef: WeakReference<T>? = null
    private var startedRef: WeakReference<T>? = null
    private var startedCount: Int = 0

    fun onStarted(target: T) {
        val enteredForeground =
            synchronized(lock) {
                startedRef = WeakReference(target)
                val previous = startedCount
                startedCount = previous + 1
                previous == 0
            }
        if (enteredForeground) {
            onForegroundReturn()
        }
    }

    fun onResumed(target: T) {
        synchronized(lock) {
            resumedRef = WeakReference(target)
            if (startedRef?.get() == null) {
                startedRef = WeakReference(target)
            }
        }
    }

    fun onPaused(target: T) {
        synchronized(lock) {
            if (resumedRef?.get() === target) {
                resumedRef = null
            }
        }
    }

    fun onStopped(target: T) {
        synchronized(lock) {
            if (startedRef?.get() === target) {
                startedRef = null
            }
            if (resumedRef?.get() === target) {
                resumedRef = null
            }
            if (startedCount > 0) {
                startedCount -= 1
            }
        }
    }

    fun onDestroyed(target: T) {
        synchronized(lock) {
            if (resumedRef?.get() === target) {
                resumedRef = null
            }
            if (startedRef?.get() === target) {
                startedRef = null
            }
        }
    }

    fun currentTarget(): T? =
        synchronized(lock) {
            resumedRef?.get() ?: startedRef?.get()
        }

    fun currentTargetName(): String? = currentTarget()?.let(nameResolver)

    fun activeStartedCount(): Int = synchronized(lock) { startedCount }

    fun reset() {
        synchronized(lock) {
            resumedRef = null
            startedRef = null
            startedCount = 0
        }
    }
}

/**
 * Android [Application.ActivityLifecycleCallbacks] adapter backed by [ForegroundTracker].
 *
 * Registration is idempotent so repeated start/stop cycles never leak duplicate callbacks.
 */
internal class ForegroundActivityTracker(
    onForegroundReturn: () -> Unit,
) : Application.ActivityLifecycleCallbacks {
    private val tracker = ForegroundTracker<Activity>(onForegroundReturn = onForegroundReturn)
    private val registered = AtomicBoolean(false)

    fun register(application: Application) {
        if (registered.compareAndSet(false, true)) {
            application.registerActivityLifecycleCallbacks(this)
        }
    }

    fun unregister(application: Application) {
        if (registered.compareAndSet(true, false)) {
            application.unregisterActivityLifecycleCallbacks(this)
            tracker.reset()
        }
    }

    fun currentActivity(): Activity? = tracker.currentTarget()

    fun currentActivityName(): String? = tracker.currentTargetName()

    override fun onActivityCreated(
        activity: Activity,
        savedInstanceState: Bundle?,
    ) = Unit

    override fun onActivityStarted(activity: Activity) {
        tracker.onStarted(activity)
    }

    override fun onActivityResumed(activity: Activity) {
        tracker.onResumed(activity)
    }

    override fun onActivityPaused(activity: Activity) {
        tracker.onPaused(activity)
    }

    override fun onActivityStopped(activity: Activity) {
        tracker.onStopped(activity)
    }

    override fun onActivitySaveInstanceState(
        activity: Activity,
        outState: Bundle,
    ) = Unit

    override fun onActivityDestroyed(activity: Activity) {
        tracker.onDestroyed(activity)
    }
}
