import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    `kotlin-dsl`
}

group = "io.droidmcp.buildlogic"

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation(libs.android.gradlePlugin)
    implementation(libs.kotlin.gradlePlugin)
    implementation(libs.detekt.gradlePlugin)
    implementation(libs.spotless.gradlePlugin)
    implementation(libs.binaryCompatibilityValidator.gradlePlugin)
}

gradlePlugin {
    plugins {
        register("droidmcpAndroidLibrary") {
            id = "droidmcp.android.library"
            implementationClass = "io.droidmcp.buildlogic.DroidMcpAndroidLibraryPlugin"
        }
        register("droidmcpAndroidApplication") {
            id = "droidmcp.android.application"
            implementationClass = "io.droidmcp.buildlogic.DroidMcpAndroidAppPlugin"
        }
        register("droidmcpQuality") {
            id = "droidmcp.quality"
            implementationClass = "io.droidmcp.buildlogic.DroidMcpQualityPlugin"
        }
        register("droidmcpApiValidation") {
            id = "droidmcp.api.validation"
            implementationClass = "io.droidmcp.buildlogic.DroidMcpApiValidationPlugin"
        }
        register("droidmcpMavenPublish") {
            id = "droidmcp.maven.publish"
            implementationClass = "io.droidmcp.buildlogic.DroidMcpMavenPublishPlugin"
        }
    }
}
