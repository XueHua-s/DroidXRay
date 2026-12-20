plugins {
    alias(libs.plugins.droidmcp.android.application)
    alias(libs.plugins.droidmcp.quality)
}

android {
    namespace = "io.droidmcp.sample"

    defaultConfig {
        applicationId = "io.droidmcp.sample"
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
    implementation(libs.okhttp)
    integratedDebugImplementation(project(":droidmcp"))
    integratedReleaseImplementation(project(":droidmcp-noop"))
}
