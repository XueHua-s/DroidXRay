package io.droidxray.internal.mcp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.concurrent.atomic.AtomicInteger

class McpToolRegistryTest {
    @Test
    fun `registry keeps built-ins before custom tools and notifies listeners on change`() {
        val registry = McpToolRegistry()
        val notifications = AtomicInteger(0)
        val subscription = registry.addChangeListener { notifications.incrementAndGet() }

        registry.registerBuiltIn(sampleTool("app_get_overview"))
        registry.registerBuiltIn(sampleTool("logs_query_recent"))
        registry.registerCustom(sampleTool("custom_demo_tool"))

        assertEquals(3, registry.size)
        assertEquals(
            listOf("app_get_overview", "logs_query_recent", "custom_demo_tool"),
            registry.listTools().map { it.name },
        )
        assertEquals(3, notifications.get())
        assertNotNull(registry.get("custom_demo_tool"))

        try {
            registry.registerCustom(sampleTool("app_get_overview"))
            fail("Expected collision with built-in tool to throw")
        } catch (expected: IllegalArgumentException) {
            assertTrue(expected.message!!.contains("conflicts"))
        }

        assertTrue(registry.unregister("custom_demo_tool"))
        assertFalse(registry.unregister("custom_demo_tool"))
        assertEquals(4, notifications.get())

        subscription.close()
        registry.registerCustom(sampleTool("after_unsubscribe"))
        assertEquals(4, notifications.get())
    }

    @Test
    fun `McpTool validates tool names and schema JSON`() {
        assertTrue(McpTool.isValidName("app_get_overview"))
        assertFalse(McpTool.isValidName("BadName"))
        assertFalse(McpTool.isValidName("ab"))

        val parsed =
            McpTool.fromSchemaJson(
                name = "custom_ping",
                description = "Ping test tool",
                inputSchemaJson = """{"type":"object","properties":{"msg":{"type":"string"}}}""",
                annotations = McpToolAnnotations.READ_ONLY,
                handler = { McpToolResult.success("pong") },
            )
        val entry = parsed.toListEntryJson()
        assertEquals("custom_ping", entry.getString("name"))
        assertTrue(entry.getJSONObject("annotations").getBoolean("readOnlyHint"))
    }

    private fun sampleTool(name: String): McpTool =
        McpTool(
            name = name,
            description = "Description for $name",
            inputSchema = McpTool.emptyObjectSchema(),
            handler = { McpToolResult.success("ok") },
        )
}
