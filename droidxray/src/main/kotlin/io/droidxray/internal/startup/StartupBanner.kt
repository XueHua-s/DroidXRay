package io.droidxray.internal.startup

import android.util.Log

/**
 * Formats and logs the DroidXRay connection banner with the actual bound port, ADB forward command,
 * and optional LAN Bearer token.
 */
internal object StartupBanner {
    private const val LOG_TAG: String = "DroidXRay"
    private const val INNER_WIDTH: Int = 74

    fun logStarted(
        host: String,
        requestedPort: Int,
        boundPort: Int,
        pid: Int,
        allowLanAccess: Boolean,
        lanToken: String?,
    ) {
        if (boundPort != requestedPort) {
            Log.w(
                LOG_TAG,
                "Requested port $requestedPort is in use; fell back to port $boundPort.",
            )
        }
        Log.i(
            LOG_TAG,
            format(
                host = host,
                requestedPort = requestedPort,
                boundPort = boundPort,
                pid = pid,
                allowLanAccess = allowLanAccess,
                lanToken = lanToken,
            ),
        )
    }

    internal fun format(
        host: String,
        requestedPort: Int,
        boundPort: Int,
        pid: Int,
        allowLanAccess: Boolean,
        lanToken: String?,
    ): String {
        val lines = mutableListOf<String>()
        lines += "DroidXRay Server started on $host:$boundPort (PID: $pid)"
        if (boundPort != requestedPort) {
            lines += "Note: Requested port $requestedPort was busy; bound fallback port $boundPort"
        }
        lines += ""
        lines += "1. Forward port via ADB:"
        lines += "   adb forward tcp:$boundPort tcp:$boundPort"
        lines += "2. Open Web Console:"
        lines += "   http://localhost:$boundPort"
        lines += "3. Connect Claude Code (MCP):"
        lines += "   claude mcp add --transport http droidxray http://localhost:$boundPort/mcp"
        if (allowLanAccess) {
            lines += "4. LAN Access Enabled (Bearer Token required for non-loopback):"
            lines += "   Authorization: Bearer ${lanToken.orEmpty()}"
        }

        val border = "─".repeat(INNER_WIDTH)
        val builder = StringBuilder()
        builder.append("┌").append(border).append("┐\n")
        for (line in lines) {
            val padded =
                if (line.length < INNER_WIDTH - 2) {
                    line + " ".repeat(INNER_WIDTH - 2 - line.length)
                } else {
                    line
                }
            builder.append("│ ").append(padded).append(" │\n")
        }
        builder.append("└").append(border).append("┘")
        return builder.toString()
    }
}
