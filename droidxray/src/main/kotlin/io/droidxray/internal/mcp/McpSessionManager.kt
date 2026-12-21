package io.droidxray.internal.mcp

import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

internal data class McpSession(
    val id: String,
    val protocolVersion: String,
    val createdAtMs: Long,
    val initialized: AtomicBoolean = AtomicBoolean(false),
)

/**
 * Tracks MCP Streamable HTTP sessions issued on `initialize` and torn down on `DELETE /mcp`.
 *
 * Per docs/06 §1.2.3, stateless clients that omit `Mcp-Session-Id` remain tolerated while stateful
 * clients receive deterministic session tracking and bounded session memory.
 */
internal class McpSessionManager(
    private val maxSessions: Int = DEFAULT_MAX_SESSIONS,
) {
    private val sessions = ConcurrentHashMap<String, McpSession>()

    internal fun negotiateProtocolVersion(requested: String?): String {
        if (requested != null && requested in SUPPORTED_PROTOCOL_VERSIONS) {
            return requested
        }
        return LATEST_PROTOCOL_VERSION
    }

    internal fun createSession(protocolVersion: String): McpSession {
        evictOldestIfNeeded()
        val session =
            McpSession(
                id = UUID.randomUUID().toString(),
                protocolVersion = protocolVersion,
                createdAtMs = System.currentTimeMillis(),
            )
        sessions[session.id] = session
        return session
    }

    internal fun getSession(sessionId: String?): McpSession? {
        if (sessionId.isNullOrBlank()) {
            return null
        }
        return sessions[sessionId]
    }

    internal fun markInitialized(sessionId: String?) {
        getSession(sessionId)?.initialized?.set(true)
    }

    internal fun deleteSession(sessionId: String?): Boolean {
        if (sessionId.isNullOrBlank()) {
            return false
        }
        return sessions.remove(sessionId) != null
    }

    internal fun clear() {
        sessions.clear()
    }

    internal val activeSessionCount: Int
        get() = sessions.size

    private fun evictOldestIfNeeded() {
        if (sessions.size < maxSessions) {
            return
        }
        val oldest = sessions.values.minByOrNull { it.createdAtMs }
        if (oldest != null) {
            sessions.remove(oldest.id)
        }
    }

    internal companion object {
        const val HEADER_SESSION_ID: String = "Mcp-Session-Id"
        const val LATEST_PROTOCOL_VERSION: String = "2025-03-26"
        const val DEFAULT_MAX_SESSIONS: Int = 64
        val SUPPORTED_PROTOCOL_VERSIONS: Set<String> =
            setOf(
                "2025-03-26",
                "2024-11-05",
            )
    }
}
