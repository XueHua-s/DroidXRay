import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    `kotlin-dsl`
}

group = "io.droidxray.buildlogic"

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
        register("droidxrayAndroidLibrary") {
            id = "droidxray.android.library"
            implementationClass = "io.droidxray.buildlogic.DroidXRayAndroidLibraryPlugin"
        }
        register("droidxrayAndroidApplication") {
            id = "droidxray.android.application"
            implementationClass = "io.droidxray.buildlogic.DroidXRayAndroidAppPlugin"
        }
        register("droidxrayQuality") {
            id = "droidxray.quality"
            implementationClass = "io.droidxray.buildlogic.DroidXRayQualityPlugin"
        }
        register("droidxrayApiValidation") {
            id = "droidxray.api.validation"
            implementationClass = "io.droidxray.buildlogic.DroidXRayApiValidationPlugin"
        }
        register("droidxrayMavenPublish") {
            id = "droidxray.maven.publish"
            implementationClass = "io.droidxray.buildlogic.DroidXRayMavenPublishPlugin"
        }
    }
}
