# Verified Footprint, Latency & Release Safety Benchmarks

<p><a href="../README.md">← Back to README</a> · <a href="./README.md">Docs Index</a> · <a href="./01-PRD-and-Scope.md">PRD &amp; SLOs</a> · <a href="./07-Golden-Verification.md">Golden Verification</a> · <a href="https://xuehua-s.github.io/DroidXRay/benchmarks/">Web Docs</a></p>

This page documents **reproducible artifact measurements** and **CI-enforced runtime/release budgets** for **DroidXRay `v0.1.0`**. Every byte count below was measured directly from local build outputs produced by the repository's own verification tasks — no numbers are estimated or fabricated.

> **Reading guide:** Section 1 reports **measured artifact sizes & Release APK DEX deltas** captured from `v0.1.0` builds. Section 2 reports **CI-enforced budgets, code-level constants, and SLO targets**. Section 3 provides **copy-paste reproduction commands**. Section 4 explains **architectural latency and footprint trade-offs** against external `adb` and desktop-heavy debugging tools without inventing unverified third-party timings.

---

## 1. Measured Artifact Sizes & Release Footprint (`v0.1.0`)

Measured from a clean build of `v0.1.0` using `pnpm check` (`Vite 8.4.4`, `tsdown 0.23.11`, `Node.js >= 22.12.0`) and `./gradlew verifyReleaseZeroFootprint verifyMavenPomPurity verifyNoopApiParity :droidxray-noop:assembleRelease --no-daemon` (`JDK 21`, `AGP 8.13.2`, `Kotlin 2.1.21`, Android SDK `35`, R8 `isMinifyEnabled = true`).

### 1.1 Published Artifacts & Embedded Assets

| Artifact / Asset | Measured Size | Hard Budget / Policy | Utilization | Verification Gate |
| :--- | ---: | ---: | ---: | :--- |
| **Embedded Web Console (`index.html.gz` / `assets/droidxray/index.html.gzip`)** | **`116,373 B`** (`113.6 KiB`) | `<= 184,320 B` (`180 KiB`) | `63.1%` | `web-console/scripts/verify-bundle.mjs` & `VerifyWebConsoleSizeTask` |
| **Web Console Uncompressed Single-File HTML (`web-console/dist/index.html`)** | **`398,971 B`** (`389.6 KiB`) | Single-file, `0` external `<script src>` / `<link href>` | Pass | `web-console/scripts/verify-bundle.mjs` |
| **MCP Stdio Bridge CLI (`tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs`)** | **`23,266 B`** (`22.7 KiB`, `6.88 kB` gzip) | `0` runtime npm deps (strictly `node:readline`, `node:child_process`) | Pass | `tools/mcp-stdio-bridge/scripts/verify-bridge.mjs` |
| **Debug / Runtime AAR (`droidxray-release.aar` & `droidxray-debug.aar`)** | **`345,491 B`** (`337.4 KiB`, `247` classes) | `<= 358,400 B` (`350 KiB`) | `96.4%` | `VerifyReleaseZeroFootprintTask` (`MAX_AAR_BYTES`) |
| **Release No-Op AAR (`droidxray-noop-release.aar`)** | **`8,345 B`** (`8.1 KiB`) | `100%` `.api` parity, `0` sockets/threads/I/O/manifest entries | Pass | `VerifyNoopApiParityTask` & `VerifyMavenPomPurityTask` |

*Why `.gzip` inside the AAR?* AGP's `AssetItem.shouldBeUnGzipped` unconditionally decompresses `.gz` files during asset merging. DroidXRay packages `web-console/dist/index.html.gz` as `assets/droidxray/index.html.gzip` with `androidResources { noCompress += "gzip" }` ([`droidxray/build.gradle.kts`](../droidxray/build.gradle.kts)) and streams those pre-compressed bytes directly with `Content-Encoding: gzip`.

### 1.2 Release APK Zero-Footprint Measurements (R8 Minified)

`VerifyReleaseZeroFootprintTask` ([source](../build-logic/convention/src/main/kotlin/io/droidxray/buildlogic/VerifyReleaseZeroFootprintTask.kt)) compiles **two pairs** of R8-minified Release APKs (`integratedRelease` with `releaseImplementation(project(":droidxray-noop"))` vs `baselineRelease` without any DroidXRay dependency) and inspects every `classes*.dex`, R8 `mapping.txt`, and binary `AndroidManifest.xml` via `dexdump` and `aapt2`:

| Sample App Variant Pair | Baseline Release DEX | Integrated Release DEX (`droidxray-noop`) | Measured DEX Delta | Hard Limit | `io.droidxray.internal.*` Classes | Merged Manifest Pollutions |
| :--- | ---: | ---: | ---: | ---: | :---: | :--- |
| **`:sample-app`** *(Compose + OkHttp + Room + DataStore + MMKV; calls all 5 public facades)* | `1,514,704 B` | `1,515,096 B` | **`+392 B`** | `< 2,048 B` | **`0`** (`1,816` total DEX classes) | `DroidXRayInitializer`: **`false`** |
| **`:sample-barebone`** *(pure Android host; zero optional deps, no `INTERNET` permission)* | `8,648 B` | `8,648 B` | **`0 B`** | `< 2,048 B` | **`0`** (`7` total DEX classes, `0` library classes) | `DroidXRayInitializer`: **`false`**; `INTERNET` perm: **`false`** |

*Note on `:sample-app` (`+392 B`):* R8 eliminates every `Unit`-returning no-op call (`DroidXRay.configure`, `registerCustomTool`, `DroidXRayDataStore.register`, `DroidXRaySqlite.register`) via conservative `-assumenosideeffects` rules ([`08-Engineering-Guardrails.md`](./08-Engineering-Guardrails.md)). The only remaining symbols in `:sample-app` are the two stateless pass-through `okhttp3.Interceptor` descriptors (`io.droidxray.DroidXRayOkHttp` and its lambda) intentionally kept safe from stack-verification issues — totaling `392 bytes`.

### 1.3 Maven POM Transitive Dependency Purity & API Parity

Verified automatically by `./gradlew verifyMavenPomPurity verifyNoopApiParity`:

| Published Artifact | Exact Runtime POM Dependencies | Optional Libraries (`compileOnly`, Never Leaked) | Binary `.api` Parity |
| :--- | :--- | :--- | :--- |
| `io.github.xuehua-s:droidxray:0.1.0` | `org.jetbrains.kotlin:kotlin-stdlib`, `androidx.startup:startup-runtime` | `okhttp`, `datastore-preferences`, `sqlite`, `mmkv`, `compose-ui` | `100%` identical to `droidxray-noop.api` (`5` public types) |
| `io.github.xuehua-s:droidxray-noop:0.1.0` | `org.jetbrains.kotlin:kotlin-stdlib` *(only)* | `okhttp`, `datastore-preferences`, `sqlite` | `100%` identical to `droidxray.api` (`5` public types) |

---

## 2. CI-Enforced Budgets, Runtime Guardrails & SLO Targets

Unlike Section 1 (exact measured build outputs), the values below are **hard-coded runtime limits** in `:droidxray` and **target SLOs** defined in [`01-PRD-and-Scope.md`](./01-PRD-and-Scope.md) and [`07-Golden-Verification.md`](./07-Golden-Verification.md):

| Dimension | Enforced Limit or SLO Target | Category | Enforcement Mechanism / Source of Truth |
| :--- | :--- | :--- | :--- |
| **Cold startup main-thread overhead** | **`< 3 ms`** | SLO Target | `DroidXRayInitializer.create()` checks `ProcessDetector.isMainProcess()` and defers server startup to end of frame via `Handler(Looper.getMainLooper()).post` → `DroidXRayDispatchers.io` |
| **Runtime JVM heap increment** | **`<= 8 MB`** | SLO Target | Bounded buffers + 30-second stress spec (`50` concurrent 200 KB requests + `25 QPS` probes in [`07-Golden-Verification.md`](./07-Golden-Verification.md)) |
| **Network ring buffer memory cap** | **`4,194,304 B` (`4 MiB`)** & **`200` records** | Code Constant | `NetworkRingBuffer.MAX_TOTAL_BYTES` & `DroidXRayConfig.Builder.maxNetworkRecords`; evicts oldest entries first |
| **Per-HTTP-body capture cap** | **`262,144 B` (`256 KiB`)** (configurable) | Code Constant | `DroidXRayConfig.Builder.maxBodyCaptureBytes`; binary media (`image/*`, `video/*`, `audio/*`, `octet-stream`, `zip`) and `text/event-stream` are skipped with **zero-byte body copy** (`G-MCP-03`) |
| **MCP tool response context guard** | **`32,768 B` (`32 KiB` UTF-8)** (configurable) | Code Constant | `McpOutputGuard.DEFAULT_MAX_BYTES`; structured truncation with `truncated: true` and pagination offsets (`G-MCP-02`) |
| **UI hierarchy capture budget** | **`< 8 ms` target / `1,500 ms` hard timeout** | SLO + Code Constant | `UiProbeModule.DEFAULT_CAPTURE_TIMEOUT_MS = 1_500L`; JSON serialization always runs off the main thread on `DroidXRayDispatchers.io` |
| **Live screen capture budget** | **`400 ms` `PixelCopy` / `1,000 ms` Canvas fallback** | Code Constant | `UiScreenCapturer.PIXEL_COPY_TIMEOUT_MS` / `MAIN_THREAD_DRAW_TIMEOUT_MS`; WebP compression runs off main thread; isolated from MCP `32 KiB` channel |
| **Dedicated daemon thread pools** | **`1` acceptor + `4` RPC/IO + `1` SSE writer** | Code Constant | `DroidXRayDispatchers.IO_POOL_SIZE = 4` (`THREAD_PRIORITY_BACKGROUND`); `McpServerConfig.DEFAULT_MAX_SSE_CLIENTS = 4`, `15,000 ms` socket timeout |
| **Post-crash disk forensics** | **`16,384` stack chars + `20` logs + `12` failed requests** | Code Constant | `CrashSnapshotStore` (`droidxray_last_crash.json`) + `NetworkFailureDiskJournal` (`droidxray_last_failed_network.json`, `8,192` chars/body, `200 KiB` total cap) |
| **Sandbox file write / upload ceiling** | **`512 KiB` (MCP) / `32 MiB` (Web streaming)** | Code Constant | `fs_write_or_delete` (`512 KiB`) & `ConsoleFilesHttpHandler.MAX_UPLOAD_BYTES` (`33,554,432 B`) |
| **Android API compatibility** | **`API 23` (Android 6.0) – `API 36` (Android 16)** | Build Config | `minSdk = 23`, `compileSdk = 35` |

---

## 3. Reproduce Every Measurement Locally

Requirements: **`JDK 21`**, **`Android SDK 35`** (`ANDROID_HOME` set), **`Node.js >= 22.12.0`**, **`pnpm 10+`**.

```bash
# 1. Build and verify the single-file Web Console (<= 180 KiB gzip) and zero-dep MCP stdio bridge
pnpm install --frozen-lockfile && pnpm check

# Inspect exact JS/HTML bundle byte sizes
ls -la web-console/dist/index.html web-console/dist/index.html.gz tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs

# 2. Run full JVM tests (G-MCP/G-SEC/G-SQL/G-MASK), API parity, POM purity, and Release R8 zero-footprint audit
./gradlew check verifyReleaseZeroFootprint verifyMavenPomPurity verifyNoopApiParity :droidxray-noop:assembleRelease --no-daemon

# Inspect exact AAR byte sizes and generated POM purity reports
ls -la droidxray/build/outputs/aar/*.aar droidxray-noop/build/outputs/aar/*.aar
cat droidxray/build/reports/droidxray/pom-purity-droidxray.txt
cat droidxray-noop/build/reports/droidxray/pom-purity-droidxray-noop.txt
```

`verifyReleaseZeroFootprint` prints the exact per-APK `dexdump` / `aapt2` summary directly to stdout:

```text
=== DroidXRay Release Zero-Footprint & Size Report ===
[sample-app] dexClasses=1816, internalClasses=0, libraryClasses=[io.droidxray.DroidXRayOkHttp, io.droidxray.DroidXRayOkHttp$$ExternalSyntheticLambda0], droidXRayProvider=false, internetPermission=true, baselineDex=1514704 B, integratedDex=1515096 B, dexDelta=392 B (limit < 2048 B)
[sample-barebone] dexClasses=7, internalClasses=0, libraryClasses=[], droidXRayProvider=false, internetPermission=false, baselineDex=8648 B, integratedDex=8648 B, dexDelta=0 B (limit < 2048 B)
[droidxray-release.aar] size=345491 B (limit <= 358400 B), classes=247, asset=assets/droidxray/index.html.gzip (116373 B, gzipMagic=true)
[droidxray-debug.aar] size=345491 B (limit <= 358400 B), classes=247, asset=assets/droidxray/index.html.gzip (116373 B, gzipMagic=true)
```

---

## 4. Architectural Latency & Footprint Comparison

DroidXRay does not publish synthetic benchmark claims for third-party tools whose numbers depend heavily on host machine, device OEM, and app complexity. Instead, the table below summarizes **verifiable architectural mechanisms** that govern round-trip latency, dependency footprint, and diagnostic visibility:

| Tooling Class | Transport & Execution Path | UI Hierarchy & Screen Capture Path | Host App Dependency Footprint | Failure / Crash Resilience |
| :--- | :--- | :--- | :--- | :--- |
| **DroidXRay** *(in-process MCP + embedded browser UI)* | Persistent localhost TCP socket (`127.0.0.1:18080`) over a single `adb forward` tunnel; direct in-process Java/Kotlin probes | Single main-thread walk of foreground `DecorView` + `AndroidComposeView` Semantics (off-thread JSON serialization; `< 8 ms` target, `1,500 ms` hard timeout); `PixelCopy` WebP frames | Debug: `345,491 B` AAR (`kotlin-stdlib` + `startup-runtime` only; zero C++ NDK, zero Compose/HTTP/JSON transitive deps). Release: `+392 B` / `0 B` DEX (`droidxray-noop`) | Persists crash stack trace, last `20` single-PID logs & `12` failed HTTP calls to disk; `droidxray-mcp-bridge` auto-refreshes `adb forward` and replays MCP `initialize` |
| **External `adb` MCPs & shell scripts** *(e.g. `mobile-mcp`, `uiautomator`)* | Spawns external `adb shell` subprocesses per command across USB/daemon IPC | `adb shell uiautomator dump` starts an Accessibility/UIAutomator pass, writes full XML to device storage, then pulls/reads it back; misses Compose unmerged semantics and cannot read in-process HTTP/MMKV/encrypted DBs | Zero bytes inside APK (ideal when you cannot modify the app or only need external tap/swipe automation) | No crash-scoped state; system-wide `logcat` mixes all device processes and rolls over under noise |
| **Desktop-heavy / NDK platforms** *(e.g. `Flipper`, Android Studio Inspectors)* | Separate desktop Electron client (`Flipper`) or full IDE JVM + JDWP/transport agent (`Android Studio`) | `Flipper` relies on native C++ (`SoLoader`/RSocket) plugins; Android Studio Layout Inspector attaches a heavyweight IDE transport and rendering pipeline | `Flipper` adds native `.so` / `SoLoader` binaries and plugin graph to Debug builds; Android Studio requires running the full IDE GUI on the developer machine | Live session drops immediately when the Android process exits or crashes |
| **On-device overlay toolkits** *(e.g. `WormaCeptor`, `Chucker`)* | Renders inspection UI inside the Android app process (phone screen / notification drawer) | Rendered directly on the phone viewport rather than a desktop browser split-pane workbench | Adds in-app UI/Activity resources (and, for Compose-based overlays, UI toolkit dependencies) into Debug builds; `Chucker` ships a clean `no-op` Release stub | On-device UI terminates with the app process unless persisted across launches |

*Bottom line:* If you need **external OS-level tapping across apps you don't own**, use an external `adb` MCP. If you need **deep CPU/heap `.hprof` profiling**, use Android Studio Profiler. If you want **AI agents and a desktop browser to inspect live HTTP payloads, mock responses without rebuilding, query SQLite/MMKV/DataStore, and survive app crashes** with near-zero dependency and Release footprint, DroidXRay's in-process architecture removes the `adb` subprocess and native-SDK overhead by design.
