plugins {
    alias(libs.plugins.droidmcp.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.droidmcp.quality)
}

android {
    namespace = "io.droidmcp.sample"

    defaultConfig {
        applicationId = "io.droidmcp.sample"
        versionCode = 1
        versionName = "0.1.0"
    }

    buildFeatures {
        compose = true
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
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.androidx.sqlite)
    implementation(libs.androidx.sqlite.framework)
    implementation(libs.mmkv)
    implementation(libs.androidx.activity.compose)
    implementation(libs.sample.compose.ui)
    implementation(libs.sample.compose.foundation)
    implementation(libs.kotlinx.coroutines.android)

    integratedDebugImplementation(project(":droidmcp"))
    integratedReleaseImplementation(project(":droidmcp-noop"))
}
