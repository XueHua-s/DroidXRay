import io.droidmcp.buildlogic.VerifyNoopApiParityTask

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

tasks.named("check") {
    dependsOn(verifyNoopApiParity)
}
