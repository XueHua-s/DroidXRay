package io.droidxray.internal.util

import java.util.concurrent.CancellationException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicReference
import kotlin.coroutines.Continuation
import kotlin.coroutines.CoroutineContext
import kotlin.coroutines.EmptyCoroutineContext
import kotlin.coroutines.startCoroutine

/**
 * Sole permitted `catch (Throwable)` boundary inside `io.droidxray.internal` (enforced by Detekt).
 *
 * Isolates recoverable [Exception]s and optional-dependency linkage failures
 * ([NoClassDefFoundError], [NoSuchMethodError]) while unconditionally propagating
 * [CancellationException] and fatal JVM [Error]s such as [OutOfMemoryError].
 */
internal object SafeCatcher {
    internal const val DEFAULT_SUSPEND_TIMEOUT_MS: Long = 15_000L

    internal inline fun <T> runIsolated(block: () -> T): Result<T> =
        try {
            Result.success(block())
        } catch (t: Throwable) {
            rethrowIfFatal(t)
            Result.failure(t)
        }

    internal inline fun <T> runIsolatedOrNull(block: () -> T): T? =
        try {
            block()
        } catch (t: Throwable) {
            rethrowIfFatal(t)
            null
        }

    internal inline fun <T> runIsolatedOrDefault(
        defaultValue: T,
        block: () -> T,
    ): T =
        try {
            block()
        } catch (t: Throwable) {
            rethrowIfFatal(t)
            defaultValue
        }

    internal fun rethrowIfFatal(throwable: Throwable) {
        if (throwable is CancellationException) {
            throw throwable
        }
        if (throwable is InterruptedException) {
            Thread.currentThread().interrupt()
            return
        }
        if (throwable !is Exception && throwable !is NoClassDefFoundError && throwable !is NoSuchMethodError) {
            throw throwable
        }
    }

    /**
     * Bridges a stdlib `suspend () -> T` (such as a host custom tool handler) onto the current
     * worker thread without depending on `kotlinx-coroutines`, applying the same isolation rules
     * as [runIsolated] and bounding wait time to [timeoutMs].
     */
    internal fun <T> runSuspendIsolated(
        timeoutMs: Long = DEFAULT_SUSPEND_TIMEOUT_MS,
        block: suspend () -> T,
    ): Result<T> {
        require(timeoutMs > 0L) { "timeoutMs must be > 0, got $timeoutMs" }
        val latch = CountDownLatch(1)
        val outcome = AtomicReference<Result<T>?>()

        val continuation =
            object : Continuation<T> {
                override val context: CoroutineContext = EmptyCoroutineContext

                override fun resumeWith(result: Result<T>) {
                    outcome.compareAndSet(null, result)
                    latch.countDown()
                }
            }

        val startResult = runIsolated { block.startCoroutine(continuation) }
        val startFailure = startResult.exceptionOrNull()
        val rawResult =
            when {
                startFailure != null -> Result.failure(startFailure)
                else -> awaitSuspendResult(latch, outcome, timeoutMs)
            }
        val failure = rawResult.exceptionOrNull() ?: return rawResult
        rethrowIfFatal(failure)
        return Result.failure(failure)
    }

    private fun <T> awaitSuspendResult(
        latch: CountDownLatch,
        outcome: AtomicReference<Result<T>?>,
        timeoutMs: Long,
    ): Result<T> {
        val completed =
            try {
                latch.await(timeoutMs, TimeUnit.MILLISECONDS)
            } catch (ie: InterruptedException) {
                Thread.currentThread().interrupt()
                return Result.failure(ie)
            }
        return if (!completed) {
            Result.failure(TimeoutException("Suspend operation timed out after ${timeoutMs}ms"))
        } else {
            outcome.get() ?: Result.failure(IllegalStateException("Suspend operation produced no result"))
        }
    }

    internal fun isUnavailableError(throwable: Throwable): Boolean {
        val isMissingClass = throwable is NoClassDefFoundError
        return isMissingClass || throwable is NoSuchMethodError
    }
}
