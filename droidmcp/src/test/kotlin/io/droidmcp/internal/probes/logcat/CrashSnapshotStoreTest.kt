package io.droidmcp.internal.probes.logcat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class CrashSnapshotStoreTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    @Test
    fun `chains previous UncaughtExceptionHandler and persists snapshot to cacheDir`() {
        val cacheDir = tempFolder.newFolder("cache")
        val store =
            CrashSnapshotStore(
                cacheDir = cacheDir,
                processNameProvider = { "io.droidmcp.sample" },
                pidProvider = { 4242 },
                clockMs = { 1_766_260_000_000L },
            )

        var delegatedThread: Thread? = null
        var delegatedThrowable: Throwable? = null
        val previous =
            Thread.UncaughtExceptionHandler { thread, throwable ->
                delegatedThread = thread
                delegatedThrowable = throwable
            }

        val originalSystemDefault = Thread.getDefaultUncaughtExceptionHandler()
        try {
            Thread.setDefaultUncaughtExceptionHandler(previous)
            store.install()
            assertTrue(store.isInstalled())

            val boom = IllegalStateException("Login token null")
            val activeHandler = Thread.getDefaultUncaughtExceptionHandler()
            assertNotNull(activeHandler)
            activeHandler!!.uncaughtException(Thread.currentThread(), boom)

            // Previous handler MUST be invoked unconditionally.
            assertSame(Thread.currentThread(), delegatedThread)
            assertSame(boom, delegatedThrowable)

            // Snapshot file must exist at cacheDir/droidmcp_last_crash.json.
            val file = File(cacheDir, CrashSnapshotStore.SNAPSHOT_FILE_NAME)
            assertTrue(file.isFile)
            assertTrue(store.hasLastCrash())

            // Simulate process restart with a brand-new store reading from disk only.
            val restartedStore = CrashSnapshotStore(cacheDir = cacheDir)
            val persisted = restartedStore.readLastCrash()
            assertNotNull(persisted)
            assertEquals(1_766_260_000_000L, persisted!!.timestampMs)
            assertEquals("java.lang.IllegalStateException", persisted.exceptionClass)
            assertEquals("Login token null", persisted.message)
            assertEquals("io.droidmcp.sample", persisted.processName)
            assertEquals(4242, persisted.pid)
            assertTrue(persisted.stackTrace.contains("IllegalStateException: Login token null"))
        } finally {
            store.uninstall()
            assertFalse(store.isInstalled())
            assertSame(previous, Thread.getDefaultUncaughtExceptionHandler())
            Thread.setDefaultUncaughtExceptionHandler(originalSystemDefault)
        }
    }

    @Test
    fun `still delegates to previous handler when disk persistence fails`() {
        // Use a regular file as "cacheDir" so writing a child file fails with IOException.
        val invalidCacheDir = tempFolder.newFile("not-a-directory")
        val store = CrashSnapshotStore(cacheDir = invalidCacheDir)

        var delegated = false
        val previous =
            Thread.UncaughtExceptionHandler { _, _ ->
                delegated = true
            }

        store.handleUncaughtException(
            thread = Thread.currentThread(),
            throwable = RuntimeException("disk blocked"),
            delegate = previous,
        )

        assertTrue("Previous handler must still run when disk write fails", delegated)
        assertNotNull(store.lastPersistenceError)
        assertNotNull("In-memory snapshot should still be captured", store.readLastCrash())
    }
}
