package io.droidxray.internal.startup

import androidx.startup.Initializer
import org.junit.Assert.assertTrue
import org.junit.Test

class DroidXRayInitializerTest {
    @Test
    fun `is reflectively instantiable via public no-arg constructor for AndroidX Startup`() {
        val clazz = Class.forName("io.droidxray.internal.startup.DroidXRayInitializer")
        val instance = clazz.getDeclaredConstructor().newInstance() as Initializer<*>
        assertTrue(instance.dependencies().isEmpty())
    }
}
