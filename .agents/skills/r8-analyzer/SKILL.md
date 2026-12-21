---
name: r8-analyzer
description: >-
  Audit Android build configs, R8 keep rules, and DroidXRay consumer ProGuard
  rules to guarantee Release zero-footprint (< 2 KB DEX delta, zero internal
  classes) and prevent redundant or overly broad keep rules. Use when auditing
  or fixing consumer-rules.pro, R8 shrinking, or Release APK size regressions.
license: Complete terms in LICENSE.txt
metadata:
  author: Google LLC
  upstream: android/skills@r8-analyzer
  optimized-for: DroidXRay Context Engineering
  modified-by: DroidXRay Contributors (Apache-2.0 §4(b); see LICENSE.txt)
  last-updated: '2026-12-21'
---

# R8 & Release Zero-Footprint Analyzer

## DroidXRay R8 Invariants (Check First)

Before general R8 analysis, verify DroidXRay's hard Release guarantees ([docs/07-Golden-Verification.md](../../../docs/07-Golden-Verification.md) §3 & [docs/08-Engineering-Guardrails.md](../../../docs/08-Engineering-Guardrails.md) §1):

1. **`droidxray-noop/consumer-rules.pro`**: Apply `-assumenosideeffects` **only** to `Unit` (`void`)-returning methods (`configure`, `start`, `stop`, `registerCustomTool`, `registerCustomTool$default`, `DroidXRayDataStore.register/unregister`, `DroidXRaySqlite.register/unregister`) plus `-dontwarn` for optional facade types (`okhttp3.**`, `androidx.datastore.**`, `androidx.sqlite.**`). Never apply `-assumenosideeffects` to value-returning methods (`interceptor()`, `isRunning`, `activePort`); let R8 inline their trivial constant returns.
2. **`droidxray/consumer-rules.pro`**: Keep `io.droidxray.internal.startup.DroidXRayInitializer`, retain `-keepclassmembers` on referenced optional facades (`DroidXRayOkHttp`, `DroidXRayDataStore`, `DroidXRaySqlite`), and declare `-dontwarn` for all `compileOnly` packages (`okhttp3.**`, `okio.**`, `androidx.datastore.**`, `androidx.sqlite.**`, `androidx.compose.ui.**`, `com.tencent.mmkv.**`, `kotlinx.coroutines.**`) so debug builds with R8 enabled never fail on absent optional libraries.
3. **Release APK assertions (`:sample-app` & `:sample-barebone`)**:
   - `io.droidxray.internal.*` classes in Release DEX == `0`
   - Merged Release `AndroidManifest.xml` has no `DroidXRayInitializer` and (in `:sample-barebone`) no injected `INTERNET` permission
   - DEX size delta vs removing `droidxray-noop` is `< 2048 Bytes`

## Quantitative R8 Keep-Rule Audit Workflow

1. **Inspect build setup**: Read `build.gradle.kts`, `settings.gradle.kts`, `gradle.properties`, and `libs.versions.toml` against [references/CONFIGURATION.md](references/CONFIGURATION.md) and Google's [AGP optimization DSL reference](references/android/topic/performance/app-optimization/enable-app-optimization.md) (confirm `android.enableR8.fullMode=false` is absent and inspect AGP/R8 versions).
2. **Choose measurement path** (requires Python with `protobuf>=6.33.4`):
   - **AGP >= 9.3.0 (Path A)**: Run `./gradlew :<module>:analyze<Variant>R8Config`, then convert and analyze:
     ```bash
     python3 .agents/skills/r8-analyzer/scripts/convert_pb_to_json.py <module>/build/reports/r8 tmp/keepradius/keepruleradius.json
     python3 .agents/skills/r8-analyzer/scripts/analyze.py tmp/keepradius/keepruleradius.json
     ```
   - **AGP < 9.3.0 (Path B)**: Follow [references/FULL_BUILD_CONFIG_ANALYZER.md](references/FULL_BUILD_CONFIG_ANALYZER.md) to collect the keep-radius report in `tmp/r8analysis/` (ask before temporarily pinning R8 in `settings.gradle.kts` and always revert afterward).
3. **Inspect rule patterns**: Cross-check flagged rules against [references/INSPECT-RULES.md](references/INSPECT-RULES.md).

## Output & Edit Mode

- **Audit-only requests**: Stay read-only (only write scratch output under `tmp/`), report real measured metrics (no placeholder `N/A%` scores), omit empty sections, and follow [references/REPORT_FORMAT.md](references/REPORT_FORMAT.md) when producing a formal audit report.
- **Remediation requests**: Propose or apply targeted rule fixes directly, then re-run Release minification and DroidXRay's zero-footprint assertions to verify.
