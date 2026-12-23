package io.droidxray.internal.startup

import io.droidxray.DroidXRayConfig
import io.droidxray.internal.mcp.McpToolRegistry
import io.droidxray.internal.probes.files.SandboxRootsProvider
import io.droidxray.internal.probes.kv.KvAdapterResult
import io.droidxray.internal.probes.kv.KvEngine
import io.droidxray.internal.probes.kv.KvEngineAdapter
import io.droidxray.internal.probes.kv.KvEntry
import io.droidxray.internal.probes.kv.KvKeysPage
import io.droidxray.internal.probes.kv.KvMutationRequest
import io.droidxray.internal.probes.kv.KvProbeModule
import io.droidxray.internal.probes.kv.KvStoreInfo
import io.droidxray.internal.probes.kv.KvSupport
import io.droidxray.internal.probes.logcat.LogRingBuffer
import io.droidxray.internal.probes.overview.AppIdentity
import io.droidxray.internal.probes.overview.AppOverviewSnapshot
import io.droidxray.internal.probes.overview.DiscoveredStores
import io.droidxray.internal.probes.overview.MemoryWaterline
import io.droidxray.internal.probes.overview.OverviewDiscovery
import io.droidxray.internal.probes.overview.OverviewRuntimeState
import io.droidxray.internal.probes.overview.ProcessInfo
import io.droidxray.internal.probes.sqlite.SqlSecurityGuard
import io.droidxray.internal.probes.sqlite.SqliteBackend
import io.droidxray.internal.probes.sqlite.SqliteColumnInfo
import io.droidxray.internal.probes.sqlite.SqliteDatabaseInfo
import io.droidxray.internal.probes.sqlite.SqliteDatabaseSource
import io.droidxray.internal.probes.sqlite.SqliteMutationResult
import io.droidxray.internal.probes.sqlite.SqliteProbeModule
import io.droidxray.internal.probes.sqlite.SqliteQueryResult
import io.droidxray.internal.probes.sqlite.SqliteSchemaSnapshot
import io.droidxray.internal.probes.sqlite.SqliteTableSchema
import io.droidxray.internal.probes.ui.UiActionExecutor
import io.droidxray.internal.probes.ui.UiBounds
import io.droidxray.internal.probes.ui.UiCaptureSnapshot
import io.droidxray.internal.probes.ui.UiNodeIdentity
import io.droidxray.internal.probes.ui.UiNodeSnapshot
import io.droidxray.internal.probes.ui.UiNodeState
import io.droidxray.internal.probes.ui.UiProbeModule
import io.droidxray.internal.probes.ui.UiTargetEntry
import io.droidxray.internal.server.ConsoleAssetSource
import io.droidxray.internal.server.McpServerHost
import io.droidxray.internal.util.DroidXRayDispatchers
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class DroidXRayFullServerIntegrationTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    @Test
    fun `wires all 15 built-in tools, eager OkHttp capture and mock, and 3 MB streaming upload and download`() {
        val dispatchers = DroidXRayDispatchers.createIsolated("full-14")
        val ioExec = Executors.newSingleThreadExecutor()
        val host = McpServerHost(dispatchers)
        val engine =
            DroidXRayRuntimeEngine(
                serverHost = host,
                toolRegistry = McpToolRegistry(),
                ioExecutor = ioExec,
                logRingBuffer = LogRingBuffer(),
                pidProvider = { 4242 },
                processNameProvider = { "io.droidxray.fulltest" },
                foregroundActivityNameProvider = { "io.droidxray.sample.MainActivity" },
                bannerLogger = {},
                logcatSourceFactory = { null },
            )

        val originalHandler = Thread.getDefaultUncaughtExceptionHandler()
        try {
            // 1. Eager OkHttp interceptor resolves BEFORE deferred ServerSocket startup.
            val interceptor = engine.resolveOkHttpInterceptor() as? Interceptor
            assertNotNull("Expected real OkHttp Interceptor before server start", interceptor)

            val filesDir = tempFolder.newFolder("files")
            val cacheDir = tempFolder.newFolder("cache")
            val env = buildFakeEnvironment(filesDir = filesDir, cacheDir = cacheDir)
            val port = allocateFreePort()
            engine.configure(DroidXRayConfig.Builder().apply { this.port = port }.build())
            engine.registerSqliteDatabase("audit_log.db", Any())
            engine.registerDataStore("feature_flags", Any())
            engine.start(env)
            assertTrue("Expected full server to start", waitUntil { engine.isRunning && engine.activePort == port })

            // 2. Verify tools/list exposes all 15 built-in tools.
            verifyAll15ToolsListed(port)

            // 3. Verify all 6 domains end-to-end over /mcp JSON-RPC.
            verifyOverviewAndLogs(port)
            verifyNetworkMockAndCapture(port, interceptor!!)
            verifySqliteAndKvTools(port)
            verifyFilesAndUiTools(port, filesDir)
        } finally {
            engine.stop()
            ioExec.shutdownNow()
            Thread.setDefaultUncaughtExceptionHandler(originalHandler)
        }
    }

    private fun verifyAll15ToolsListed(port: Int) {
        val listResp = postJsonRpc(port, """{"jsonrpc":"2.0","id":1,"method":"tools/list"}""")
        assertEquals(200, listResp.statusCode)
        val toolsArray = JSONObject(listResp.bodyText()).getJSONObject("result").getJSONArray("tools")
        val toolNames = (0 until toolsArray.length()).map { toolsArray.getJSONObject(it).getString("name") }.toSet()
        assertEquals(EXPECTED_15_TOOLS, toolNames)
    }

    private fun verifyOverviewAndLogs(port: Int) {
        val overview = callTool(port, "app_get_overview")
        assertEquals("ACTIVE", overview.getJSONObject("probes").getJSONObject("network").getString("status"))
        val mmkvList = overview.getJSONObject("discovered").getJSONObject("kvNamespaces").getJSONArray("mmkv")
        assertEquals("auth_store", mmkvList.getString(0))
        assertTrue(callTool(port, "logs_query_recent").has("entries"))
    }

    private fun verifyNetworkMockAndCapture(
        port: Int,
        interceptor: Interceptor,
    ) {
        val upsert =
            callTool(
                port,
                "network_upsert_mock_rule",
                JSONObject()
                    .put("method", "GET")
                    .put("urlPattern", "/api/v1/profile")
                    .put("statusCode", 200)
                    .put("responseBody", """{"mocked":true,"user":"dev@example.com"}"""),
            )
        val ruleId = upsert.getJSONObject("rule").getString("ruleId")
        val client = OkHttpClient.Builder().addInterceptor(interceptor).build()
        client
            .newCall(
                Request
                    .Builder()
                    .url("http://127.0.0.1/api/v1/profile")
                    .get()
                    .build(),
            ).execute()
            .use {
                assertEquals(200, it.code)
                assertTrue(it.body!!.string().contains("mocked"))
            }
        val recent = callTool(port, "network_list_recent")
        val requestId = recent.getJSONArray("records").getJSONObject(0).getString("requestId")
        val detail = callTool(port, "network_get_detail", JSONObject().put("requestId", requestId))
        assertEquals(200, detail.getInt("statusCode"))
        assertTrue(detail.getBoolean("mocked"))
        val removed = callTool(port, "network_remove_mock_rules", JSONObject().put("ruleId", ruleId))
        assertEquals(1, removed.getInt("removedCount"))
    }

    private fun verifySqliteAndKvTools(port: Int) {
        val schema = callTool(port, "db_inspect_schema")
        assertEquals("shop.db", schema.getJSONArray("databases").getJSONObject(0).getString("name"))
        val query =
            callTool(
                port,
                "db_execute_query",
                JSONObject().put("dbName", "shop.db").put("sql", "SELECT id, name FROM cart_items"),
            )
        assertEquals(1, query.getInt("rowCount"))
        val mutation =
            callTool(
                port,
                "db_execute_mutation",
                JSONObject()
                    .put("dbName", "shop.db")
                    .put("sql", "UPDATE cart_items SET qty = 3 WHERE id = 1"),
            )
        assertEquals(1, mutation.getInt("affectedRows"))

        val kvStores = callTool(port, "kv_list_stores_and_keys")
        assertTrue(kvStores.getJSONArray("stores").length() >= 1)
        val kvMutate =
            callTool(
                port,
                "kv_mutate_entry",
                JSONObject()
                    .put("engine", "MMKV")
                    .put("storeName", "auth_store")
                    .put("action", "SET")
                    .put("key", "refresh_token")
                    .put("valueType", "STRING")
                    .put("value", "fresh_token_123"),
            )
        assertTrue(kvMutate.getBoolean("success"))
    }

    private fun verifyFilesAndUiTools(
        port: Int,
        filesDir: File,
    ) {
        callTool(
            port,
            "fs_write_or_delete",
            JSONObject()
                .put("root", "files")
                .put("relativePath", "hello.txt")
                .put("action", "WRITE_TEXT")
                .put("content", "hello-droidxray"),
        )
        val readFile =
            callTool(
                port,
                "fs_list_or_read",
                JSONObject().put("root", "files").put("relativePath", "hello.txt"),
            )
        assertEquals("hello-droidxray", readFile.getString("content"))

        val threeMb = ByteArray(3 * 1024 * 1024) { idx -> (idx * 31 and 0xFF).toByte() }
        val uploadResp = uploadStreamingBinary(port, "/api/v1/files/upload?root=files&path=big.bin", threeMb)
        assertEquals(200, uploadResp.statusCode)
        assertTrue(uploadResp.sawContinue)
        assertEquals(threeMb.size.toLong(), JSONObject(uploadResp.bodyText()).getLong("sizeBytes"))
        assertArrayEquals(threeMb, File(filesDir, "big.bin").readBytes())

        val downloadResp = sendRawHttpBytes(port, "GET", "/api/v1/files/download?root=files&path=big.bin")
        assertEquals(200, downloadResp.statusCode)
        assertEquals("application/octet-stream", downloadResp.headers["content-type"])
        assertArrayEquals(threeMb, downloadResp.bodyBytes)

        val oversizedMcp =
            sendRawHeadersOnly(
                port = port,
                rawHead =
                    "POST /mcp HTTP/1.1\r\n" +
                        "Host: 127.0.0.1:$port\r\n" +
                        "Content-Length: ${threeMb.size}\r\n\r\n",
            )
        assertEquals(413, oversizedMcp.statusCode)

        val uiDump = callTool(port, "ui_dump_hierarchy")
        assertEquals("io.droidxray.sample.MainActivity", uiDump.getString("foregroundActivity"))
        assertEquals("btn_login", uiDump.getJSONArray("roots").getJSONObject(0).getString("testTag"))
        assertFalse(uiDump.getBoolean("flutterDetected"))

        val uiAction =
            callTool(
                port,
                "ui_perform_action",
                JSONObject().put("action", "tap").put("nodeId", "compose_1"),
            )
        assertTrue(uiAction.getBoolean("success"))
        assertEquals("compose_1", uiAction.getString("target"))
    }

    @Test
    fun `LAN mode allows query token on GET files download only and rejects on upload`() {
        val lanPeer = InetAddress.getByName("192.168.1.77")
        val dispatchers = DroidXRayDispatchers.createIsolated("lan-files")
        val ioExec = Executors.newSingleThreadExecutor()
        val host = McpServerHost(dispatchers, remoteAddressResolver = { lanPeer })
        val engine =
            DroidXRayRuntimeEngine(
                serverHost = host,
                toolRegistry = McpToolRegistry(),
                ioExecutor = ioExec,
                pidProvider = { 4243 },
                bannerLogger = {},
                logcatSourceFactory = { null },
            )
        val originalHandler = Thread.getDefaultUncaughtExceptionHandler()
        try {
            val filesDir = tempFolder.newFolder("lan-files")
            File(filesDir, "secret.txt").writeText("lan-payload")
            val env = buildFakeEnvironment(filesDir = filesDir, cacheDir = tempFolder.newFolder("lan-cache"))
            val port = allocateFreePort()
            engine.configure(
                DroidXRayConfig
                    .Builder()
                    .apply {
                        this.port = port
                        allowLanAccess = true
                    }.build(),
            )
            engine.start(env)
            assertTrue(waitUntil { engine.isRunning && host.activeAuthToken != null })
            val token = host.activeAuthToken!!

            val noTokenDownload =
                sendRawHttpBytes(
                    port = port,
                    method = "GET",
                    path = "/api/v1/files/download?root=files&path=secret.txt",
                    hostHeader = "192.168.1.10:$port",
                )
            assertEquals(401, noTokenDownload.statusCode)

            val queryTokenDownload =
                sendRawHttpBytes(
                    port = port,
                    method = "GET",
                    path = "/api/v1/files/download?root=files&path=secret.txt&token=$token",
                    hostHeader = "192.168.1.10:$port",
                )
            assertEquals(200, queryTokenDownload.statusCode)
            assertEquals("lan-payload", queryTokenDownload.bodyText())

            val queryTokenUpload =
                sendRawHttpBytes(
                    port = port,
                    method = "POST",
                    path = "/api/v1/files/upload?root=files&path=x.bin&token=$token",
                    hostHeader = "192.168.1.10:$port",
                    body = "abc".toByteArray(),
                )
            assertEquals(401, queryTokenUpload.statusCode)
        } finally {
            engine.stop()
            ioExec.shutdownNow()
            Thread.setDefaultUncaughtExceptionHandler(originalHandler)
        }
    }

    private fun buildFakeEnvironment(
        filesDir: File,
        cacheDir: File,
    ): DroidXRayRuntimeEngine.RuntimeEnvironment {
        val kvEntries = LinkedHashMap<String, KvEntry>()
        kvEntries["access_token"] = KvEntry("access_token", "STRING", "expired")
        kvEntries["refresh_token"] = KvEntry("refresh_token", "STRING", "")
        val fakeMmkv =
            object : KvEngineAdapter {
                override val engine: KvEngine = KvEngine.MMKV

                override fun listStores(): List<KvStoreInfo> =
                    listOf(KvStoreInfo(KvEngine.MMKV, "auth_store", available = true, entryCount = kvEntries.size))

                override fun listKeys(
                    storeName: String,
                    keyContains: String?,
                    offset: Int,
                    limit: Int,
                ): KvAdapterResult<KvKeysPage> {
                    val page =
                        KvSupport.paginateEntries(
                            engine = KvEngine.MMKV,
                            storeName = storeName,
                            allEntries = kvEntries.values.toList(),
                            keyContains = keyContains,
                            offset = offset,
                            limit = limit,
                        )
                    return KvAdapterResult.ok(page)
                }

                override fun mutate(request: KvMutationRequest): KvAdapterResult<Unit> {
                    if (request.key != null && request.valueType != null && request.typedValue != null) {
                        kvEntries[request.key] = KvEntry(request.key, request.valueType.wireValue, request.typedValue)
                    }
                    return KvAdapterResult.ok(Unit)
                }
            }
        val fakeSqlite =
            object : SqliteBackend {
                override val source: SqliteDatabaseSource = SqliteDatabaseSource.DISCOVERED

                override fun listDatabases(): List<SqliteDatabaseInfo> =
                    listOf(SqliteDatabaseInfo("shop.db", source, writable = true, sizeBytes = 4096L))

                override fun containsDatabase(dbName: String): Boolean = dbName == "shop.db"

                override fun inspectSchema(dbName: String): SqliteSchemaSnapshot =
                    SqliteSchemaSnapshot(
                        dbName = dbName,
                        source = source,
                        version = 1,
                        tables =
                            listOf(
                                SqliteTableSchema(
                                    name = "cart_items",
                                    type = "table",
                                    sql = "CREATE TABLE cart_items(id INTEGER PRIMARY KEY)",
                                    columns = listOf(SqliteColumnInfo(0, "id", "INTEGER", true, null, 1)),
                                    indexes = emptyList(),
                                ),
                            ),
                    )

                override fun executeQuery(
                    dbName: String,
                    sql: String,
                    bindArgs: List<Any?>,
                    limit: Int,
                    offset: Int,
                ): SqliteQueryResult =
                    SqliteQueryResult(
                        columns = listOf("id", "name"),
                        rows = listOf(listOf(1L, "Cable")),
                        hasMore = false,
                    )

                override fun executeMutation(
                    dbName: String,
                    sql: String,
                    bindArgs: List<Any?>,
                    mutationKind: SqlSecurityGuard.SqlMutationKind,
                ): SqliteMutationResult = SqliteMutationResult(affectedRows = 1, lastInsertRowId = null)
            }
        val fakeUi =
            UiProbeModule.forTesting(
                targetResolver = { "MainActivity" },
                targetCapturer = { _, opts ->
                    UiCaptureSnapshot(
                        foregroundActivity = "io.droidxray.sample.MainActivity",
                        captureDurationMs = 1L,
                        options = opts,
                        totalNodes = 1,
                        composeDetected = true,
                        roots =
                            listOf(
                                UiNodeSnapshot(
                                    identity =
                                        UiNodeIdentity(
                                            id = "compose_1",
                                            framework = UiNodeSnapshot.FRAMEWORK_COMPOSE,
                                            className = "SemanticsNode",
                                            role = "Button",
                                            resourceId = null,
                                            testTag = "btn_login",
                                        ),
                                    text = "Login & Load Profile",
                                    contentDescription = null,
                                    bounds = UiBounds(0, 0, 200, 80),
                                    state =
                                        UiNodeState(
                                            visible = true,
                                            clickable = true,
                                            enabled = true,
                                            selected = false,
                                            focused = false,
                                        ),
                                    children = emptyList(),
                                ),
                            ),
                        targets = mapOf("compose_1" to UiTargetEntry(bounds = UiBounds(0, 0, 200, 80))),
                    )
                },
                mainThreadRunner = { _, task -> Result.success(task()) },
                actionDriverFactory = {
                    object : UiActionExecutor(null) {
                        override fun isOnMainThread(): Boolean = false

                        override fun windowBoundsOnScreen(): UiBounds = UiBounds(0, 0, 1080, 2400)

                        override fun dispatchTouch(
                            downTimeMs: Long,
                            eventTimeMs: Long,
                            action: Int,
                            windowX: Float,
                            windowY: Float,
                        ): Boolean = true

                        override fun dispatchKey(
                            keyCode: Int,
                            isBack: Boolean,
                        ): Boolean = true

                        override fun inputText(
                            target: UiTargetEntry?,
                            text: String,
                        ): String = "edit_text"

                        override fun postOnMain(
                            delayMs: Long,
                            task: Runnable,
                        ): Boolean {
                            task.run()
                            return true
                        }

                        override fun uptimeMillis(): Long = 100L
                    }
                },
            )
        val roots = SandboxRootsProvider.fromDirectories(filesDir = filesDir, cacheDir = cacheDir)
        return object : DroidXRayRuntimeEngine.RuntimeEnvironment {
            override val cacheDir: File = cacheDir
            override val assetSource: ConsoleAssetSource = ConsoleAssetSource.EMPTY
            override val sandboxRootsProvider: SandboxRootsProvider = roots

            override fun createSqliteProbeModule(provider: () -> Map<String, Any>): SqliteProbeModule =
                SqliteProbeModule(listOf(fakeSqlite))

            override fun createKvProbeModule(provider: () -> Map<String, Any>): KvProbeModule =
                KvProbeModule(
                    adapters = mapOf(KvEngine.MMKV to fakeMmkv),
                    mmkvStoreNamesProvider = { listOf("auth_store") },
                )

            override fun createUiProbeModule(): UiProbeModule = fakeUi

            override fun collectOverview(state: OverviewRuntimeState): AppOverviewSnapshot =
                AppOverviewSnapshot(
                    app = AppIdentity("io.droidxray.sample", "1.0.0", 1L, debuggable = true),
                    process = ProcessInfo(4242, "io.droidxray.sample", true, 35, "15", "JVM"),
                    foregroundActivity = state.foregroundActivityName,
                    memory = MemoryWaterline(1024L, 2048L, 4096L),
                    activePort = state.activePort,
                    allowLanAccess = state.allowLanAccess,
                    lastCrash = state.lastCrash,
                    discovered =
                        DiscoveredStores(
                            sqliteDatabases = state.registeredSqliteNames.sorted(),
                            sharedPreferences = emptyList(),
                            dataStores = state.registeredDataStoreNames.sorted(),
                            mmkvStores = state.discoveredMmkvStoreNames.sorted(),
                        ),
                    probes =
                        OverviewDiscovery.buildProbeMatrix(
                            registeredToolNames = state.registeredToolNames,
                            isClassPresent = { true },
                            isOkHttpAttached = state.isOkHttpAttached,
                            registeredDataStoreCount = state.registeredDataStoreNames.size,
                            registeredSqliteCount = state.registeredSqliteNames.size,
                        ),
                )
        }
    }

    private fun callTool(
        port: Int,
        toolName: String,
        arguments: JSONObject = JSONObject(),
    ): JSONObject {
        val rpc =
            JSONObject()
                .put("jsonrpc", "2.0")
                .put("id", 10)
                .put("method", "tools/call")
                .put("params", JSONObject().put("name", toolName).put("arguments", arguments))
                .toString()
        val reply = postJsonRpc(port, rpc)
        assertEquals("Tool $toolName HTTP status", 200, reply.statusCode)
        val result = JSONObject(reply.bodyText()).getJSONObject("result")
        assertFalse("Tool $toolName returned error: $result", result.optBoolean("isError", false))
        val text = result.getJSONArray("content").getJSONObject(0).getString("text")
        return JSONObject(text)
    }

    private fun postJsonRpc(
        port: Int,
        jsonBody: String,
    ): RawBytesReply =
        sendRawHttpBytes(
            port = port,
            method = "POST",
            path = "/mcp",
            headers = mapOf("Content-Type" to "application/json"),
            body = jsonBody.toByteArray(Charsets.UTF_8),
        )

    private fun uploadStreamingBinary(
        port: Int,
        path: String,
        payload: ByteArray,
    ): RawBytesReply {
        Socket("127.0.0.1", port).use { socket ->
            socket.soTimeout = 10_000
            val out = socket.getOutputStream()
            val head =
                "POST $path HTTP/1.1\r\n" +
                    "Host: 127.0.0.1:$port\r\n" +
                    "Expect: 100-continue\r\n" +
                    "Content-Type: application/octet-stream\r\n" +
                    "Content-Length: ${payload.size}\r\n" +
                    "Connection: close\r\n\r\n"
            out.write(head.toByteArray(Charsets.US_ASCII))
            out.flush()

            val input = BufferedInputStream(socket.getInputStream())
            val firstLine = readAsciiLine(input)
            val sawContinue = firstLine.startsWith("HTTP/1.1 100")
            if (sawContinue) {
                while (readAsciiLine(input).isNotEmpty()) {
                    // consume empty line after 100 Continue
                }
                out.write(payload)
                out.flush()
            }
            val preRead = if (sawContinue) null else firstLine
            return readHttpReply(input, preReadStatusLine = preRead, sawContinue = sawContinue)
        }
    }

    private fun sendRawHttpBytes(
        port: Int,
        method: String,
        path: String,
        hostHeader: String = "127.0.0.1:$port",
        headers: Map<String, String> = emptyMap(),
        body: ByteArray = ByteArray(0),
    ): RawBytesReply {
        Socket("127.0.0.1", port).use { socket ->
            socket.soTimeout = 10_000
            val out = socket.getOutputStream()
            val head =
                buildString {
                    append("$method $path HTTP/1.1\r\n")
                    append("Host: $hostHeader\r\n")
                    append("Connection: close\r\n")
                    for ((k, v) in headers) {
                        append("$k: $v\r\n")
                    }
                    if (body.isNotEmpty()) {
                        append("Content-Length: ${body.size}\r\n")
                    }
                    append("\r\n")
                }
            out.write(head.toByteArray(Charsets.US_ASCII))
            if (body.isNotEmpty()) {
                out.write(body)
            }
            out.flush()
            return readHttpReply(BufferedInputStream(socket.getInputStream()))
        }
    }

    private fun sendRawHeadersOnly(
        port: Int,
        rawHead: String,
    ): RawBytesReply {
        Socket("127.0.0.1", port).use { socket ->
            socket.soTimeout = 5_000
            socket.getOutputStream().write(rawHead.toByteArray(Charsets.US_ASCII))
            socket.getOutputStream().flush()
            return readHttpReply(BufferedInputStream(socket.getInputStream()))
        }
    }

    private fun readHttpReply(
        input: BufferedInputStream,
        preReadStatusLine: String? = null,
        sawContinue: Boolean = false,
    ): RawBytesReply {
        val statusLine = preReadStatusLine ?: readAsciiLine(input)
        val statusCode = statusLine.split(' ')[1].toInt()
        val headers = LinkedHashMap<String, String>()
        while (true) {
            val line = readAsciiLine(input)
            if (line.isEmpty()) break
            val colon = line.indexOf(':')
            if (colon > 0) {
                headers[line.substring(0, colon).trim().lowercase(Locale.ROOT)] = line.substring(colon + 1).trim()
            }
        }
        val contentLength = headers["content-length"]?.toIntOrNull()
        val body =
            if (contentLength != null && contentLength >= 0) {
                val buf = ByteArray(contentLength)
                var offset = 0
                while (offset < contentLength) {
                    val read = input.read(buf, offset, contentLength - offset)
                    if (read == -1) break
                    offset += read
                }
                if (offset == contentLength) buf else buf.copyOf(offset)
            } else {
                input.readBytes()
            }
        return RawBytesReply(statusCode, headers, body, sawContinue)
    }

    private fun readAsciiLine(input: BufferedInputStream): String {
        val out = ByteArrayOutputStream(128)
        while (true) {
            val b = input.read()
            if (b == -1 || b == '\n'.code) break
            if (b != '\r'.code) out.write(b)
        }
        return String(out.toByteArray(), Charsets.ISO_8859_1)
    }

    private fun allocateFreePort(): Int {
        repeat(64) {
            val candidate = NEXT_INTEGRATION_PORT.getAndAdd(25)
            val port = 30_100 + ((candidate - 30_100).mod(2_500))
            val free =
                runCatching {
                    ServerSocket().use { probe ->
                        probe.reuseAddress = true
                        probe.bind(java.net.InetSocketAddress(port))
                        true
                    }
                }.getOrDefault(false)
            if (free) return port
        }
        return ServerSocket(0).use { it.localPort }
    }

    private fun waitUntil(
        timeoutMs: Long = 3_000L,
        predicate: () -> Boolean,
    ): Boolean {
        val deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeoutMs)
        while (System.nanoTime() < deadline) {
            if (predicate()) return true
            Thread.sleep(10)
        }
        return predicate()
    }

    private class RawBytesReply(
        val statusCode: Int,
        val headers: Map<String, String>,
        val bodyBytes: ByteArray,
        val sawContinue: Boolean = false,
    ) {
        fun bodyText(): String = String(bodyBytes, Charsets.UTF_8)
    }

    private companion object {
        val NEXT_INTEGRATION_PORT: java.util.concurrent.atomic.AtomicInteger =
            java.util.concurrent.atomic
                .AtomicInteger(30_100)
        val EXPECTED_15_TOOLS: Set<String> =
            setOf(
                "app_get_overview",
                "logs_query_recent",
                "network_list_recent",
                "network_get_detail",
                "network_upsert_mock_rule",
                "network_remove_mock_rules",
                "db_inspect_schema",
                "db_execute_query",
                "db_execute_mutation",
                "kv_list_stores_and_keys",
                "kv_mutate_entry",
                "fs_list_or_read",
                "fs_write_or_delete",
                "ui_dump_hierarchy",
                "ui_perform_action",
            )
    }
}
