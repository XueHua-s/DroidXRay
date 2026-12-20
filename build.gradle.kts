import io.droidmcp.buildlogic.AndroidDefaults
import io.droidmcp.buildlogic.VerifyNoopApiParityTask
import io.droidmcp.buildlogic.VerifyReleaseZeroFootprintTask
import io.droidmcp.buildlogic.VerifyWebConsoleSizeTask

plugins {
    base
    alias(libs.plugins.droidmcp.quality)
}

val verifyNoopApiParity =
    tasks.register<VerifyNoopApiParityTask>("verifyNoopApiParity") {
        group = "verification"
        description = "Verifies 100% binary API parity between :droidmcp and :droidmcp-noop."
        droidMcpApiFile.set(layout.projectDirectory.file("droidmcp/api/droidmcp.api"))
        droidMcpNoopApiFile.set(layout.projectDirectory.file("droidmcp-noop/api/droidmcp-noop.api"))
        mustRunAfter(":droidmcp:apiCheck", ":droidmcp-noop:apiCheck")
    }

tasks.register<VerifyReleaseZeroFootprintTask>("verifyReleaseZeroFootprint") {
    group = "verification"
    description =
        "Verifies Release R8 APKs have zero io.droidmcp.internal classes, clean manifests, " +
        "DEX delta < 2048 B vs baseline, and published Release + Debug AARs <= 350 KB."

    dependsOn(
        ":sample-app:assembleIntegratedRelease",
        ":sample-app:assembleBaselineRelease",
        ":sample-barebone:assembleIntegratedRelease",
        ":sample-barebone:assembleBaselineRelease",
        ":droidmcp:assembleRelease",
        ":droidmcp:assembleDebug",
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
    droidMcpReleaseAar.set(
        layout.projectDirectory.file("droidmcp/build/outputs/aar/droidmcp-release.aar"),
    )
    droidMcpDebugAar.set(
        layout.projectDirectory.file("droidmcp/build/outputs/aar/droidmcp-debug.aar"),
    )
    buildToolsDirPath.set(AndroidDefaults.resolveBuildToolsDirPath(project))
    maxDexDeltaBytes.set(VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES)
    maxAarBytes.set(VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES)
    maxWebConsoleBytes.set(VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES)
}

tasks.named("check") {
    dependsOn(verifyNoopApiParity)
}
