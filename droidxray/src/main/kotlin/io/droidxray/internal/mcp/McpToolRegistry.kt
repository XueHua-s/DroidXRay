package io.droidxray.internal.mcp

import io.droidxray.internal.util.SafeCatcher
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.locks.ReentrantReadWriteLock
import kotlin.concurrent.read
import kotlin.concurrent.write

/**
 * Thread-safe registry of built-in and host-registered custom MCP tools.
 *
 * Maintains deterministic listing order (built-in tools first, followed by custom tools per
 * docs/06 §2) and notifies change listeners outside the lock whenever the tool set mutates so
 * the SSE hub can broadcast `notifications/tools/list_changed`.
 */
internal class McpToolRegistry {
    private val lock = ReentrantReadWriteLock()
    private val builtInTools = LinkedHashMap<String, McpTool>()
    private val customTools = LinkedHashMap<String, McpTool>()
    private val changeListeners = CopyOnWriteArrayList<() -> Unit>()

    internal val size: Int
        get() = lock.read { builtInTools.size + customTools.size }

    internal fun registerBuiltIn(tool: McpTool) {
        lock.write {
            customTools.remove(tool.name)
            builtInTools[tool.name] = tool
        }
        notifyChanged()
    }

    internal fun registerBuiltIns(tools: Collection<McpTool>) {
        if (tools.isEmpty()) {
            return
        }
        lock.write {
            for (tool in tools) {
                customTools.remove(tool.name)
                builtInTools[tool.name] = tool
            }
        }
        notifyChanged()
    }

    internal fun registerCustom(tool: McpTool) {
        lock.write {
            require(!builtInTools.containsKey(tool.name)) {
                "Custom tool name '${tool.name}' conflicts with a built-in DroidXRay tool"
            }
            customTools[tool.name] = tool
        }
        notifyChanged()
    }

    internal fun unregister(name: String): Boolean {
        val removed =
            lock.write {
                customTools.remove(name) != null || builtInTools.remove(name) != null
            }
        if (removed) {
            notifyChanged()
        }
        return removed
    }

    internal fun clearCustomTools(): Boolean {
        val hadCustom =
            lock.write {
                if (customTools.isEmpty()) {
                    false
                } else {
                    customTools.clear()
                    true
                }
            }
        if (hadCustom) {
            notifyChanged()
        }
        return hadCustom
    }

    internal fun get(name: String): McpTool? =
        lock.read {
            builtInTools[name] ?: customTools[name]
        }

    internal fun listTools(): List<McpTool> =
        lock.read {
            val result = ArrayList<McpTool>(builtInTools.size + customTools.size)
            result.addAll(builtInTools.values)
            result.addAll(customTools.values)
            result
        }

    internal fun addChangeListener(listener: () -> Unit): AutoCloseable {
        changeListeners.add(listener)
        return AutoCloseable { changeListeners.remove(listener) }
    }

    internal fun removeChangeListener(listener: () -> Unit) {
        changeListeners.remove(listener)
    }

    private fun notifyChanged() {
        for (listener in changeListeners) {
            SafeCatcher.runIsolated { listener() }
        }
    }
}
