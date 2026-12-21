package io.droidxray.internal.startup

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StartupBannerTest {
    @Test
    fun `formats loopback banner with bound port and adb forward command`() {
        val banner =
            StartupBanner.format(
                host = "127.0.0.1",
                requestedPort = 18080,
                boundPort = 18080,
                pid = 24918,
                allowLanAccess = false,
                lanToken = null,
            )

        assertTrue(banner.contains("127.0.0.1:18080 (PID: 24918)"))
        assertTrue(banner.contains("adb forward tcp:18080 tcp:18080"))
        assertTrue(banner.contains("http://localhost:18080"))
        assertTrue(banner.contains("http://localhost:18080/mcp"))
        assertFalse(banner.contains("fallback"))
        assertFalse(banner.contains("Bearer"))
    }

    @Test
    fun `formats fallback port notice and LAN bearer token when enabled`() {
        val banner =
            StartupBanner.format(
                host = "0.0.0.0",
                requestedPort = 18080,
                boundPort = 18082,
                pid = 9999,
                allowLanAccess = true,
                lanToken = "secret-token-42",
            )

        assertTrue(banner.contains("0.0.0.0:18082 (PID: 9999)"))
        assertTrue(banner.contains("Requested port 18080 was busy; bound fallback port 18082"))
        assertTrue(banner.contains("adb forward tcp:18082 tcp:18082"))
        assertTrue(banner.contains("Authorization: Bearer secret-token-42"))
    }
}
