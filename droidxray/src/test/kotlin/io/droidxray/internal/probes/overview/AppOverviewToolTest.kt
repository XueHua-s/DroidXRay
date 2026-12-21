package io.droidxray.internal.probes.overview

import io.droidxray.internal.mcp.McpToolRegistry
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AppOverviewToolTest {
    @Test
    fun `registers app_get_overview in McpToolRegistry and returns expected JSON payload`() {
        val snapshot =
            AppOverviewSnapshot(
                app = AppIdentity("io.droidxray.sample", "0.1.0", 1L, debuggable = true),
                process = ProcessInfo(1024, "io.droidxray.sample", true, 35, "15", "Emulator"),
                foregroundActivity = "io.droidxray.sample.MainActivity",
                memory = MemoryWaterline(10_000L, 20_000L, 100_000L),
                activePort = 18080,
                allowLanAccess = false,
                lastCrash = null,
                discovered = DiscoveredStores(listOf("app.db"), listOf("prefs"), emptyList(), emptyList()),
                probes =
                    OverviewDiscovery.buildProbeMatrix(
                        registeredToolNames = setOf("app_get_overview", "logs_query_recent"),
                        isClassPresent = { false },
                        isOkHttpAttached = false,
                        registeredDataStoreCount = 0,
                        registeredSqliteCount = 0,
                    ),
            )

        val registry = McpToolRegistry()
        registry.registerBuiltIn(AppOverviewTool { snapshot }.toMcpTool())

        val tool = registry.get("app_get_overview")
        assertNotNull(tool)
        val result = tool!!.handler.execute(JSONObject())
        assertFalse(result.isError)

        val json = JSONObject(result.text)
        assertEquals("io.droidxray.sample", json.getJSONObject("app").getString("packageName"))
        assertEquals(18080, json.getJSONObject("server").getInt("activePort"))
        assertFalse(json.getJSONObject("crash").getBoolean("hasLastCrash"))
        assertEquals("ACTIVE", json.getJSONObject("probes").getJSONObject("overview_logcat").getString("status"))
        assertEquals("UNAVAILABLE", json.getJSONObject("probes").getJSONObject("network").getString("status"))
    }

    @Test
    fun `isolates snapshot provider failures into recoverable McpToolResult error`() {
        val tool =
            AppOverviewTool {
                error("context unavailable")
            }.toMcpTool()

        val result = tool.handler.execute(JSONObject())
        assertTrue(result.isError)
        val body = JSONObject(result.text)
        assertEquals("ERR_OVERVIEW_UNAVAILABLE", body.getString("errorCode"))
    }
}
