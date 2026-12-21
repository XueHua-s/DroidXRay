import io.droidxray.buildlogic.AndroidDefaults
import io.droidxray.buildlogic.VerifyNoopApiParityTask
import io.droidxray.buildlogic.VerifyReleaseZeroFootprintTask
import io.droidxray.buildlogic.VerifyWebConsoleSizeTask

plugins {
    base
    alias(libs.plugins.droidxray.quality)
}

val verifyNoopApiParity =
    tasks.register<VerifyNoopApiParityTask>("verifyNoopApiParity") {
        group = "verification"
        description = "Verifies 100% binary API parity between :droidxray and :droidxray-noop."
        droidXRayApiFile.set(layout.projectDirectory.file("droidxray/api/droidxray.api"))
        droidXRayNoopApiFile.set(layout.projectDirectory.file("droidxray-noop/api/droidxray-noop.api"))
        mustRunAfter(":droidxray:apiCheck", ":droidxray-noop:apiCheck")
    }

tasks.register<VerifyReleaseZeroFootprintTask>("verifyReleaseZeroFootprint") {
    group = "verification"
    description =
        "Verifies Release R8 APKs have zero io.droidxray.internal classes, clean manifests, " +
        "DEX delta < 2048 B vs baseline, and published Release + Debug AARs <= 350 KB."

    dependsOn(
        ":sample-app:assembleIntegratedRelease",
        ":sample-app:assembleBaselineRelease",
        ":sample-barebone:assembleIntegratedRelease",
        ":sample-barebone:assembleBaselineRelease",
        ":droidxray:assembleRelease",
        ":droidxray:assembleDebug",
    )

    sampleAppIntegratedApk.set(
        layout.projectDirectory.file("sample-app/build/outputs/apk/integrated/release/sample-app-integrated-release.apk"),
    )
    sampleAppBaselineApk.set(
        layout.projectDirectory.file("sample-app/build/outputs/apk/baseline/release/sample-app-baseline-release.apk"),
    )
    sampleAppMappingFile.set(
        layout.projectDirectory.file("sample-app/build/outputs/mapping/integratedRelease/mapping.txt"),
    )
    sampleBareboneIntegratedApk.set(
        layout.projectDirectory.file(
            "sample-barebone/build/outputs/apk/integrated/release/sample-barebone-integrated-release.apk",
        ),
    )
    sampleBareboneBaselineApk.set(
        layout.projectDirectory.file(
            "sample-barebone/build/outputs/apk/baseline/release/sample-barebone-baseline-release.apk",
        ),
    )
    sampleBareboneMappingFile.set(
        layout.projectDirectory.file("sample-barebone/build/outputs/mapping/integratedRelease/mapping.txt"),
    )
    droidXRayReleaseAar.set(
        layout.projectDirectory.file("droidxray/build/outputs/aar/droidxray-release.aar"),
    )
    droidXRayDebugAar.set(
        layout.projectDirectory.file("droidxray/build/outputs/aar/droidxray-debug.aar"),
    )
    buildToolsDirPath.set(AndroidDefaults.resolveBuildToolsDirPath(project))
    maxDexDeltaBytes.set(VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES)
    maxAarBytes.set(VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES)
    maxWebConsoleBytes.set(VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES)
}

tasks.named("check") {
    dependsOn(verifyNoopApiParity)
}
