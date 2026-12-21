package io.droidxray.internal.probes.logcat

import io.droidxray.internal.mcp.McpToolRegistry
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class LogsQueryRecentToolTest {
    @get:Rule
    val tempFolder: TemporaryFolder = TemporaryFolder()

    @Test
    fun `registers as McpTool and returns filtered logs with persisted crash snapshot`() {
        val cacheDir = tempFolder.newFolder("cache")
        val crashStore = CrashSnapshotStore(cacheDir = cacheDir, pidProvider = { 777 })
        crashStore.handleUncaughtException(
            thread = Thread.currentThread(),
            throwable = IllegalArgumentException("bad token"),
            delegate = null,
        )

        val ringBuffer = LogRingBuffer(maxEntries = 50)
        ringBuffer.append(LogEntry("12-20 10:00:00.001", 777, 777, LogLevel.INFO, "Auth", "info msg"))
        ringBuffer.append(LogEntry("12-20 10:00:00.002", 777, 777, LogLevel.WARN, "Auth", "token expiring"))
        ringBuffer.append(LogEntry("12-20 10:00:00.003", 777, 777, LogLevel.ERROR, "Auth", "HTTP 401"))

        val registry = McpToolRegistry()
        val mcpTool = LogsQueryRecentTool(ringBuffer, crashStore) { 777 }.toMcpTool()
        registry.registerBuiltIn(mcpTool)

        val resolved = registry.get("logs_query_recent")
        assertNotNull(resolved)
        val listJson = resolved!!.toListEntryJson()
        assertEquals("logs_query_recent", listJson.getString("name"))
        val props = listJson.getJSONObject("inputSchema").getJSONObject("properties")
        assertTrue(props.has("minLevel"))
        assertTrue(props.has("tagContains"))
        assertTrue(props.has("messageContains"))
        assertTrue(props.has("includeLastCrash"))
        assertTrue(props.has("limit"))

        val result = resolved.handler.execute(JSONObject())
        assertFalse(result.isError)
        val body = JSONObject(result.text)
        assertEquals(777, body.getInt("pid"))
        assertEquals("W", body.getString("minLevel"))
        assertTrue(body.getBoolean("hasLastCrash"))
        assertEquals(
            "java.lang.IllegalArgumentException",
            body.getJSONObject("lastCrash").getString("exceptionClass"),
        )
        assertEquals(2, body.getInt("returnedCount"))
        assertEquals(2, body.getJSONArray("entries").length())

        val withoutCrash =
            resolved.handler.execute(JSONObject().put("includeLastCrash", false).put("minLevel", "E"))
        assertFalse(withoutCrash.isError)
        val withoutCrashBody = JSONObject(withoutCrash.text)
        assertFalse(withoutCrashBody.has("lastCrash"))
        assertEquals(1, withoutCrashBody.getInt("returnedCount"))
    }

    @Test
    fun `returns recoverable McpToolResult error on invalid arguments`() {
        val tool =
            LogsQueryRecentTool(
                ringBuffer = LogRingBuffer(),
                crashSnapshotStore = CrashSnapshotStore(cacheDir = tempFolder.newFolder("cache2")),
                pidProvider = { 1 },
            ).toMcpTool()

        val badLevel = tool.handler.execute(JSONObject().put("minLevel", "CRITICAL"))
        assertTrue(badLevel.isError)
        assertEquals("ERR_INVALID_ARGUMENT", JSONObject(badLevel.text).getString("errorCode"))

        val badLimit = tool.handler.execute(JSONObject().put("limit", 999))
        assertTrue(badLimit.isError)
        assertEquals("ERR_INVALID_ARGUMENT", JSONObject(badLimit.text).getString("errorCode"))

        val zeroLimit = tool.handler.execute(JSONObject().put("limit", 0))
        assertTrue(zeroLimit.isError)
    }
}
