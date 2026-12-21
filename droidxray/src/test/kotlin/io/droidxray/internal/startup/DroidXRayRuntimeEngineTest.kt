package io.droidxray.internal.startup

import io.droidxray.DroidXRayConfig
import io.droidxray.internal.mcp.McpToolRegistry
import io.droidxray.internal.probes.logcat.LogRingBuffer
import io.droidxray.internal.probes.overview.AppIdentity
import io.droidxray.internal.probes.overview.AppOverviewSnapshot
import io.droidxray.internal.probes.overview.DiscoveredStores
import io.droidxray.internal.probes.overview.MemoryWaterline
import io.droidxray.internal.probes.overview.OverviewDiscovery
import io.droidxray.internal.probes.overview.OverviewRuntimeState
import io.droidxray.internal.probes.overview.ProcessInfo
import io.droidxray.internal.server.ConsoleAssetSource
import io.droidxray.internal.server.McpServerHost
import io.droidxray.internal.util.DroidXRayDispatchers
import io.droidxray.internal.util.ServerDispatchers
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine

class DroidXRayRuntimeEngineTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    // Allocate outside Linux's net.ipv4.ip_local_port_range (32768..60999) so concurrent outbound
    // client sockets in parallel test suites cannot grab the candidate port before bind.
    private fun allocateFreePort(): Int {
        repeat(64) {
            val candidate = NEXT_PORT_CURSOR.getAndAdd(25)
            val port = 22_000 + ((candidate - 22_000).mod(8_000))
            val free =
                runCatching {
                    ServerSocket().use { probe ->
                        probe.reuseAddress = true
                        probe.bind(InetSocketAddress(port))
                        true
                    }
                }.getOrDefault(false)
            if (free) {
                return port
            }
        }
        return ServerSocket(0).use { it.localPort }
    }

    private fun fakeEnvironment(cacheDir: File): DroidXRayRuntimeEngine.RuntimeEnvironment =
        object : DroidXRayRuntimeEngine.RuntimeEnvironment {
            override val cacheDir: File = cacheDir
            override val assetSource: ConsoleAssetSource = ConsoleAssetSource.EMPTY

            override fun collectOverview(state: OverviewRuntimeState): AppOverviewSnapshot =
                AppOverviewSnapshot(
                    app = AppIdentity("io.droidxray.test", "1.0.0", 1L, debuggable = true),
                    process = ProcessInfo(5555, "io.droidxray.test", true, 35, "15", "JVM"),
                    foregroundActivity = state.foregroundActivityName,
                    memory = MemoryWaterline(1_024L, 2_048L, 4_096L),
                    activePort = state.activePort,
                    allowLanAccess = state.allowLanAccess,
                    lastCrash = state.lastCrash,
                    discovered =
                        DiscoveredStores(
                            sqliteDatabases = state.registeredSqliteNames.sorted(),
                            sharedPreferences = emptyList(),
                            dataStores = state.registeredDataStoreNames.sorted(),
                            mmkvStores = emptyList(),
                        ),
                    probes =
                        OverviewDiscovery.buildProbeMatrix(
                            registeredToolNames = state.registeredToolNames,
                            isClassPresent = { false },
                            isOkHttpAttached = state.isOkHttpAttached,
                            registeredDataStoreCount = state.registeredDataStoreNames.size,
                            registeredSqliteCount = state.registeredSqliteNames.size,
                        ),
                )
        }

    private fun waitUntil(
        timeoutMs: Long = 3_000L,
        predicate: () -> Boolean,
    ): Boolean {
        val deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeoutMs)
        while (System.nanoTime() < deadline) {
            if (predicate()) {
                return true
            }
            Thread.sleep(10)
        }
        return predicate()
    }

    @Test
    fun `defers auto-start until end-of-frame honors configure and registers built-in tools`() {
        val dispatchers = DroidXRayDispatchers.createIsolated("test-rt-1")
        val registry = McpToolRegistry()
        val banners = CopyOnWriteArrayList<DroidXRayRuntimeEngine.BannerInfo>()
        val ioExec: ExecutorService = Executors.newSingleThreadExecutor()
        val engine =
            DroidXRayRuntimeEngine(
                serverHost = McpServerHost(dispatchers),
                toolRegistry = registry,
                ioExecutor = ioExec,
                logRingBuffer = LogRingBuffer(),
                pidProvider = { 5555 },
                processNameProvider = { "io.droidxray.test" },
                foregroundActivityNameProvider = { "io.droidxray.test.HomeActivity" },
                bannerLogger = { banners.add(it) },
                logcatSourceFactory = { null },
            )

        val originalHandler = Thread.getDefaultUncaughtExceptionHandler()
        try {
            val env = fakeEnvironment(tempFolder.newFolder("cache1"))
            var endOfFrameTask: (() -> Unit)? = null

            assertTrue(engine.scheduleAutoStart(env) { endOfFrameTask = it })
            assertFalse("Server must not bind synchronously during App Startup", engine.isRunning)

            val configuredPort = allocateFreePort()
            engine.configure(
                DroidXRayConfig
                    .Builder()
                    .apply {
                        port = configuredPort
                        allowLanAccess = true
                    }.build(),
            )
            engine.registerDataStore("user_prefs", Any())
            engine.registerSqliteDatabase("cipher_db", Any())

            endOfFrameTask!!.invoke()
            assertTrue(
                "Expected server to start and emit banner on background IO thread",
                waitUntil { engine.isRunning && banners.size == 1 },
            )
            assertEquals(configuredPort, engine.activePort)
            assertEquals(1, banners.size)
            assertEquals("0.0.0.0", banners.first().host)
            assertFalse(banners.first().lanToken.isNullOrBlank())

            assertNotNull(registry.get("logs_query_recent"))
            val overviewTool = registry.get("app_get_overview")
            assertNotNull(overviewTool)
            val overviewJson = JSONObject(overviewTool!!.handler.execute(JSONObject()).text)
            assertEquals("io.droidxray.test.HomeActivity", overviewJson.getString("foregroundActivity"))
            assertEquals(configuredPort, overviewJson.getJSONObject("server").getInt("activePort"))
            val discovered = overviewJson.getJSONObject("discovered")
            assertEquals("user_prefs", discovered.getJSONObject("kvNamespaces").getJSONArray("dataStore").getString(0))
            assertEquals("cipher_db", discovered.getJSONArray("sqliteDatabases").getString(0))
        } finally {
            engine.stop()
            ioExec.shutdownNow()
            Thread.setDefaultUncaughtExceptionHandler(originalHandler)
        }
    }

    @Test
    fun `registerCustomTool notifies registry listeners and executes suspend handler`() {
        val registry = McpToolRegistry()
        val ioExec: ExecutorService = Executors.newSingleThreadExecutor()
        val engine =
            DroidXRayRuntimeEngine(
                serverHost = McpServerHost(DroidXRayDispatchers.createIsolated("test-rt-custom")),
                toolRegistry = registry,
                ioExecutor = ioExec,
                pidProvider = { 5555 },
                logcatSourceFactory = { null },
            )
        try {
            var changeNotifications = 0
            registry.addChangeListener { changeNotifications += 1 }
            engine.registerCustomTool(
                name = "reset_demo_user",
                description = "Resets demo user state",
                inputJsonSchema = """{"type":"object","properties":{"userId":{"type":"string"}}}""",
            ) { argsJson ->
                suspendCoroutine { cont ->
                    cont.resume("reset:$argsJson")
                }
            }

            assertEquals(1, changeNotifications)
            val customTool = registry.get("reset_demo_user")
            assertNotNull(customTool)
            val result = customTool!!.handler.execute(JSONObject().put("userId", "u1"))
            assertFalse(result.isError)
            assertEquals("""reset:{"userId":"u1"}""", result.text)
        } finally {
            engine.stop()
            ioExec.shutdownNow()
        }
    }

    @Test
    fun `foreground return self-heals stopped server socket and configure rebinds live port`() {
        val rawDispatchers = DroidXRayDispatchers.createIsolated("test-rt-2")
        val reusableDispatchers =
            object : ServerDispatchers by rawDispatchers {
                override fun shutdownIfIsolated() = Unit
            }
        val host = McpServerHost(reusableDispatchers)
        val banners = CopyOnWriteArrayList<DroidXRayRuntimeEngine.BannerInfo>()
        val ioExec: ExecutorService = Executors.newSingleThreadExecutor()
        val ringBuffer = LogRingBuffer()
        val engine =
            DroidXRayRuntimeEngine(
                serverHost = host,
                toolRegistry = McpToolRegistry(),
                ioExecutor = ioExec,
                logRingBuffer = ringBuffer,
                pidProvider = { 6666 },
                processNameProvider = { "io.droidxray.heal" },
                bannerLogger = { banners.add(it) },
                logcatSourceFactory = { null },
            )

        val originalHandler = Thread.getDefaultUncaughtExceptionHandler()
        try {
            val env = fakeEnvironment(tempFolder.newFolder("cache2"))
            val port1 = allocateFreePort()
            engine.configure(DroidXRayConfig.Builder().apply { port = port1 }.build())
            engine.start(env)
            assertTrue(waitUntil { engine.isRunning && engine.activePort == port1 })

            host.stop()
            assertFalse(engine.isRunning)

            engine.onForegroundReturn()
            assertTrue("Expected foreground return to self-heal socket", waitUntil { engine.isRunning })
            assertEquals(port1, engine.activePort)

            val port2 = allocateFreePort()
            engine.configure(DroidXRayConfig.Builder().apply { port = port2 }.build())
            assertTrue(waitUntil { engine.isRunning && engine.activePort == port2 })

            engine.stop()
            assertFalse(engine.isRunning)
            assertEquals(-1, engine.activePort)
            assertTrue("Expected async teardown to clear ring buffer", waitUntil { ringBuffer.size() == 0 })
        } finally {
            engine.stop()
            rawDispatchers.shutdownIfIsolated()
            ioExec.shutdownNow()
            Thread.setDefaultUncaughtExceptionHandler(originalHandler)
        }
    }

    @Test
    fun `stop returns immediately without blocking on busy ioExecutor and foreground self-heal revives probes`() {
        val rawDispatchers = DroidXRayDispatchers.createIsolated("test-rt-3")
        val reusableDispatchers =
            object : ServerDispatchers by rawDispatchers {
                override fun shutdownIfIsolated() = Unit
            }
        val ioExec: ExecutorService = Executors.newSingleThreadExecutor()
        var logcatStarts = 0
        val registry = McpToolRegistry()
        val engine =
            DroidXRayRuntimeEngine(
                serverHost = McpServerHost(reusableDispatchers),
                toolRegistry = registry,
                ioExecutor = ioExec,
                pidProvider = { 7777 },
                bannerLogger = {},
                logcatSourceFactory = {
                    logcatStarts += 1
                    null
                },
            )

        val originalHandler = Thread.getDefaultUncaughtExceptionHandler()
        try {
            val env = fakeEnvironment(tempFolder.newFolder("cache3"))
            val port = allocateFreePort()
            engine.configure(DroidXRayConfig.Builder().apply { this.port = port }.build())
            engine.start(env)
            assertTrue(waitUntil { engine.isRunning })
            assertNotNull(registry.get("app_get_overview"))
            assertNotNull(registry.get("logs_query_recent"))
            val initialLogcatStarts = logcatStarts
            assertTrue(initialLogcatStarts >= 1)

            // Foreground return when logcat exited revives LogcatReader as well as checking socket.
            engine.onForegroundReturn()
            assertTrue(waitUntil { logcatStarts > initialLogcatStarts })

            // Block ioExecutor to prove stop() never blocks the caller thread on ioLock.
            val ioBlocked = java.util.concurrent.CountDownLatch(1)
            val releaseIo = java.util.concurrent.CountDownLatch(1)
            ioExec.execute {
                ioBlocked.countDown()
                releaseIo.await(2, TimeUnit.SECONDS)
            }
            assertTrue(ioBlocked.await(2, TimeUnit.SECONDS))

            val startNs = System.nanoTime()
            engine.stop()
            val stopElapsedMs = (System.nanoTime() - startNs) / 1_000_000.0
            assertTrue("stop() must be non-blocking (< 50ms), took ${stopElapsedMs}ms", stopElapsedMs < 50.0)
            assertFalse(engine.isRunning)
            assertEquals(-1, engine.activePort)

            releaseIo.countDown()
        } finally {
            engine.stop()
            rawDispatchers.shutdownIfIsolated()
            ioExec.shutdownNow()
            Thread.setDefaultUncaughtExceptionHandler(originalHandler)
        }
    }

    private companion object {
        val NEXT_PORT_CURSOR: AtomicInteger = AtomicInteger(22_100)
    }
}
