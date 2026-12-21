package io.droidxray.internal.startup

import android.app.Activity
import android.app.Application
import android.os.Bundle
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Pure weak-reference state machine tracking the active foreground window without retaining strong references.
 *
 * Prefers the currently `RESUMED` instance, falls back to `STARTED`, and finally falls back to the
 * last live (`activePredicate`) created/started/resumed instance (`retainedTopRef`) so `ui_dump_hierarchy`
 * still works when a USB test device's screen sleeps behind the keyguard.
 * Triggers [onForegroundReturn] whenever the active started count transitions from `0 -> 1`.
 */
internal class ForegroundTracker<T : Any>(
    private val onForegroundReturn: () -> Unit,
    private val nameResolver: (T) -> String = { it.javaClass.name },
    private val activePredicate: (T) -> Boolean = { true },
) {
    private val lock = Any()
    private var resumedRef: WeakReference<T>? = null
    private var startedRef: WeakReference<T>? = null
    private var retainedTopRef: WeakReference<T>? = null
    private var startedCount: Int = 0

    fun onCreated(target: T) {
        synchronized(lock) {
            retainedTopRef = WeakReference(target)
        }
    }

    fun onStarted(target: T) {
        val enteredForeground =
            synchronized(lock) {
                val ref = WeakReference(target)
                startedRef = ref
                retainedTopRef = ref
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
            val ref = WeakReference(target)
            resumedRef = ref
            retainedTopRef = ref
            if (startedRef?.get() == null) {
                startedRef = ref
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
            if (retainedTopRef?.get() === target) {
                retainedTopRef = null
            }
        }
    }

    fun currentTarget(): T? =
        synchronized(lock) {
            resumedRef?.get()?.takeIf(activePredicate)
                ?: startedRef?.get()?.takeIf(activePredicate)
                ?: retainedTopRef?.get()?.takeIf(activePredicate)
        }

    fun currentTargetName(): String? = currentTarget()?.let(nameResolver)

    fun activeStartedCount(): Int = synchronized(lock) { startedCount }

    fun reset() {
        synchronized(lock) {
            resumedRef = null
            startedRef = null
            retainedTopRef = null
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
    private val tracker =
        ForegroundTracker<Activity>(
            onForegroundReturn = onForegroundReturn,
            activePredicate = { activity -> !activity.isFinishing && !activity.isDestroyed },
        )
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
    ) {
        tracker.onCreated(activity)
    }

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
