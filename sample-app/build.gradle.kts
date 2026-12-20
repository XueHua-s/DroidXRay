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

dependencies {
    debugImplementation(project(":droidmcp"))
    releaseImplementation(project(":droidmcp-noop"))
}
