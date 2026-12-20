plugins {
    alias(libs.plugins.droidmcp.android.application)
    alias(libs.plugins.droidmcp.quality)
}

android {
    namespace = "io.droidmcp.sample.barebone"

    defaultConfig {
        applicationId = "io.droidmcp.sample.barebone"
        versionCode = 1
        versionName = "0.1.0"
    }

    flavorDimensions += "footprint"
    productFlavors {
        create("integrated") {
            dimension = "footprint"
            isDefault = true
        }
        create("baseline") {
            dimension = "footprint"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.getByName("debug")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }
}

val integratedDebugImplementation by configurations.creating
val integratedReleaseImplementation by configurations.creating

dependencies {
    // Strictly zero third-party dependencies.
    integratedDebugImplementation(project(":droidmcp"))
    integratedReleaseImplementation(project(":droidmcp-noop"))
}
