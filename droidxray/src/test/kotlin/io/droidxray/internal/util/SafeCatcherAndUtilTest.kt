package io.droidxray.internal.util

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.concurrent.CancellationException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class SafeCatcherAndUtilTest {
    @Test
    fun `SafeCatcher isolates Exception and optional dependency linkage errors`() {
        val runtimeFailure = SafeCatcher.runIsolated { error("boom") }
        assertTrue(runtimeFailure.isFailure)
        assertFalse(SafeCatcher.isUnavailableError(runtimeFailure.exceptionOrNull()!!))

        val ncdfe = SafeCatcher.runIsolated { throw NoClassDefFoundError("com/tencent/mmkv/MMKV") }
        assertTrue(ncdfe.isFailure)
        assertTrue(SafeCatcher.isUnavailableError(ncdfe.exceptionOrNull()!!))

        val nsme = SafeCatcher.runIsolated { throw NoSuchMethodError("missingMethod") }
        assertTrue(nsme.isFailure)
        assertTrue(SafeCatcher.isUnavailableError(nsme.exceptionOrNull()!!))
    }

    @Test
    fun `SafeCatcher propagates CancellationException and fatal JVM Errors`() {
        try {
            SafeCatcher.runIsolated { throw CancellationException("cancelled") }
            fail("Expected CancellationException to propagate")
        } catch (expected: CancellationException) {
            assertEquals("cancelled", expected.message)
        }

        try {
            SafeCatcher.runIsolated { throw OutOfMemoryError("fatal oom") }
            fail("Expected OutOfMemoryError to propagate")
        } catch (expected: OutOfMemoryError) {
            assertEquals("fatal oom", expected.message)
        }
    }

    @Test
    fun `SafeCatcher runSuspendIsolated executes suspend block and propagates CancellationException`() {
        val ok = SafeCatcher.runSuspendIsolated { "hello-suspend" }
        assertEquals("hello-suspend", ok.getOrNull())

        val isolated = SafeCatcher.runSuspendIsolated { throw NoClassDefFoundError("missing/SuspendDep") }
        assertTrue(isolated.isFailure)
        assertTrue(SafeCatcher.isUnavailableError(isolated.exceptionOrNull()!!))

        try {
            SafeCatcher.runSuspendIsolated { throw CancellationException("suspend-cancel") }
            fail("Expected CancellationException to propagate")
        } catch (expected: CancellationException) {
            assertEquals("suspend-cancel", expected.message)
        }
    }

    @Test
    fun `ClassPresenceGate detects existing and missing classes without triggering clinit`() {
        ClassPresenceGate.clearCache()
        assertTrue(ClassPresenceGate.isPresent("java.lang.String"))
        assertFalse(ClassPresenceGate.isPresent("com.nonexistent.MissingOptionalLib"))
        assertTrue(ClassPresenceGate.areAllPresent("java.lang.String", "java.util.List"))
        assertFalse(ClassPresenceGate.areAllPresent("java.lang.String", "com.nonexistent.Foo"))

        // Verify <clinit> is NOT triggered on probe check
        assertTrue(ClassPresenceGate.isPresent(UnloadedSentinel::class.java.name))
        assertFalse(UnloadedSentinelHolder.initialized.get())
    }

    @Test
    fun `DroidXRayDispatchers provides daemon threads for acceptor, io, and sseWriter`() {
        val latch = CountDownLatch(3)
        val allDaemon = AtomicBoolean(true)

        DroidXRayDispatchers.acceptor.execute {
            if (!Thread.currentThread().isDaemon) allDaemon.set(false)
            latch.countDown()
        }
        DroidXRayDispatchers.io.execute {
            if (!Thread.currentThread().isDaemon) allDaemon.set(false)
            latch.countDown()
        }
        DroidXRayDispatchers.sseWriter.execute {
            if (!Thread.currentThread().isDaemon) allDaemon.set(false)
            latch.countDown()
        }

        assertTrue(latch.await(5, TimeUnit.SECONDS))
        assertTrue(allDaemon.get())
    }

    @Test
    fun `JsonHelpers handles null fields, type safety, and trailing garbage strictly`() {
        val obj =
            JsonHelpers.obj {
                put("str", "hello")
                put("nullVal", null)
                put("num", 42)
                put("flag", true)
                putIfNotNull("omitted", null)
                putArray("tags") {
                    add("a")
                    add("b")
                }
            }

        assertEquals("hello", obj.optStringOrNull("str"))
        assertNull(obj.optStringOrNull("nullVal"))
        assertNull(obj.optStringOrNull("missing"))
        assertTrue(obj.has("nullVal"))
        assertFalse(obj.has("omitted"))
        assertEquals(42, obj.optIntOrNull("num"))
        assertNull(obj.optStringOrNull("num"))
        assertEquals(true, obj.optBooleanOrNull("flag"))
        assertEquals(listOf("a", "b"), obj.optStringList("tags"))
        assertEquals(10, obj.optIntInRange("num", default = 5, min = 1, max = 10))

        assertTrue(JsonHelpers.parseObject("""{"a":1}""").isSuccess)
        assertTrue(JsonHelpers.parseObject("""{"a":1} trailing""").isFailure)
        assertTrue(JsonHelpers.parseObject("""[1,2,3]""").isFailure)
        assertTrue(JsonHelpers.parseValue("""[1,2,3]""").isSuccess)
        assertNotNull(JSONObject(obj.toString()))
    }
}

private object UnloadedSentinelHolder {
    val initialized = AtomicBoolean(false)
}

@Suppress("unused")
private object UnloadedSentinel {
    init {
        UnloadedSentinelHolder.initialized.set(true)
    }
}
