plugins {
    alias(libs.plugins.droidxray.android.library)
    alias(libs.plugins.droidxray.quality)
    alias(libs.plugins.droidxray.api.validation)
}

android {
    namespace = "io.droidxray.noop"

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
