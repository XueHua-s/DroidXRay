plugins {
    alias(libs.plugins.droidmcp.android.library)
    alias(libs.plugins.droidmcp.quality)
    alias(libs.plugins.droidmcp.api.validation)
}

android {
    namespace = "io.droidmcp.noop"

    defaultConfig {
        consumerProguardFiles("consumer-rules.pro")
    }
}

dependencies {
    // Zero runtime dependencies beyond kotlin-stdlib.
    // compileOnly types required solely by public no-op facades.
    compileOnly(libs.okhttp)
    compileOnly(libs.androidx.datastore.preferences)
    compileOnly(libs.androidx.sqlite)

    testImplementation(libs.junit4)
}
