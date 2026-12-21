<div align="center">

<img src="./docs/assets/icon.svg" width="112" height="112" alt="DroidXRay logo">

# DroidXRay

<p><strong>Chrome DevTools MCP &amp; 3-in-1 Local Web Workbench embedded right inside your Android Debug app — built for AI coding agents and Android engineers.</strong></p>

<p>Stop debugging Android half-blind through slow <code>adb</code> screenshots and noisy system-wide Logcat. Add one line of <code>debugImplementation</code> to give Claude Code, Cursor, and your browser live in-process access to OkHttp payloads, runtime HTTP mocks, Room/SQLite, DataStore/MMKV, sandbox files, and View/Compose semantics — with <code>&lt; 2 KB</code> Release DEX footprint.</p>

<p><strong><a href="#30-second-quickstart">30-Second Quickstart</a></strong> · <a href="#14-built-in-mcp-tools">14 MCP Tools</a> · <a href="#3-in-1-browser-workbench">3-in-1 Web Workbench</a> · <a href="#crash-surviving-forensics">Crash Forensics</a> · <a href="./docs/README.md">Architecture &amp; Specs</a> · <a href="./docs/releasing.md">Release Guide</a> · <a href="./CONTRIBUTING.md">Contributing</a></p>

<p><a href="./README.zh-CN.md">简体中文</a> · <a href="./README.md">English</a></p>

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](./LICENSE)
[![Android API 23+](https://img.shields.io/badge/Android_API-23%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/01-PRD-and-Scope.md)
[![Release Footprint](https://img.shields.io/badge/Release_Footprint-%3C_2_KB_DEX-10B981?style=flat-square)](./docs/07-Golden-Verification.md)
[![Embedded Web UI](https://img.shields.io/badge/Embedded_Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](./web-console)
[![MCP Streamable HTTP](https://img.shields.io/badge/MCP-Streamable_HTTP-6366F1?style=flat-square)](./docs/06-Domain-Contracts-Spec.md)
[![npm @droidxray/mcp-stdio-bridge](https://img.shields.io/badge/npm-%40droidxray%2Fmcp--stdio--bridge-CB3837?style=flat-square&logo=npm&logoColor=white)](./tools/mcp-stdio-bridge)

<br>

<img src="./docs/assets/hero-workbench.svg" width="880" alt="DroidXRay 5-second in-process X-Ray split-screen: Claude Code and Cursor calling /mcp in 0.2s alongside the 113 KB single-file 3-in-1 Browser Workbench">

</div>

---

## Why DroidXRay?

When building web apps, AI coding agents have **Chrome DevTools MCP** to inspect failing HTTP responses, read local storage, and walk the DOM directly. On Android, coding agents have been stuck outside the process — forced to scrape slow `adb` screenshots, parse bulky `uiautomator` XML, or dig through noisy global Logcat while remaining blind to OkHttp response bodies, Room/SQLite rows, DataStore/MMKV keys, and Jetpack Compose semantics. Meanwhile, human debuggers face an unmaintained `Android-Debug-Database` (last updated 6+ years ago) or heavy desktop tools like Flipper that introduce native C++ dependency conflicts.

`DroidXRay` embeds a zero-dependency micro-kernel inside your Debug build (paired with an inert `droidxray-noop` stub for Release). Once your app launches — with **no root** and **no bytecode ASM plugin** — `127.0.0.1:18080` serves **both** a standard **MCP Streamable HTTP** endpoint (`/mcp`) for AI agents **and** a **`113 KB` Single-File 3-in-1 Browser Workbench** (`/`) uniting database/KV inspection, network capture + live mocking, and live device screen + Compose layout inspection.

| Criterion | `DroidXRay` (In-Process) | External `adb` MCPs | `Android-Debug-Database` (8.6k★) | Android Studio App Inspection / Flipper |
| --- | --- | --- | --- | --- |
| **AI coding agent MCP (`/mcp`)** | Native Streamable HTTP + zero-clone `npx` stdio bridge with auto `adb forward` &amp; crash reconnect | External shell / screenshots only; blind to in-process state | None | None (human GUI only) |
| **OkHttp payloads &amp; live runtime mock** | Full redacted headers/bodies + live status/body/latency mock rules without recompiling | Blind to in-process HTTP bodies | None | Read-only network view (AS); Flipper requires desktop app &amp; C++ deps |
| **SQLite / Room &amp; `.db` export** | Auto-discovery + SQLCipher / in-memory DBs + safe SQL + 1-click WAL-checkpointed `.db` export | Requires root or fragile `run-as` shell pipes | Unencrypted SQLite only (unmaintained 6+ yrs) | Database Inspector locked to open Android Studio |
| **Unified KV (`SP` + DataStore + MMKV)** | Read &amp; mutate all 3 engines side by side via MCP and browser | None | `SharedPreferences` only | Fragmented; no Tencent MMKV support |
| **Live screen & View/Compose tree** | `PixelCopy` WebP live screen + merged `View` & **Compose Semantics** tree (`< 8 ms` capture) | Slow `uiautomator` XML dumps & full-frame PNGs | None | Heavy IDE Layout Inspector connection |
| **Crash-surviving forensics** | Last uncaught stack trace + final 20 PID logs + last 12 failed OkHttp calls survive process death | Unfiltered system-wide `adb logcat` | None | Lost when process dies unless IDE stayed attached |
| **Host safety & Release footprint** | `0` third-party transitive deps, `compileOnly` facade isolation, **`< 2 KB` Release R8 DEX delta** | External host process | Debug-only (legacy AGP issues) | IDE-only (AS) or heavy native `.so` bloat (Flipper) |

| Goal | Where to start |
| --- | --- |
| Drop DroidXRay into an Android app in 30 seconds | [Gradle `debugImplementation` + `droidxray-noop`](#1-add-gradle-dependencies) (auto-starts via AndroidX App Startup) |
| Connect Claude Code, Cursor, or Windsurf to a live device | [Streamable HTTP (`/mcp`) or zero-clone `npx @droidxray/mcp-stdio-bridge`](#3-connect-your-ai-agent) |
| Capture OkHttp traffic, inject live mocks, or attach DataStore / SQLCipher | [Optional `compileOnly`-isolated 1-liners](#2-optional-1-liners-okhttp-datastore-encrypted-sqlite--custom-tools) |
| Inspect SQLite, KV stores, sandbox files &amp; live screen in a browser | [3-in-1 Browser Workbench at `http://localhost:18080`](#3-in-1-browser-workbench) |
| Let an AI agent diagnose a crash *after* the app process died | [Crash-Surviving Forensics (`logs_query_recent` + pre-crash HTTP)](#crash-surviving-forensics) |
| Expose app-specific debug actions (e.g. switch staging env) to AI &amp; Web UI | [`DroidXRay.registerCustomTool(...)`](#2-optional-1-liners-okhttp-datastore-encrypted-sqlite--custom-tools) |
| Verify `< 2 KB` Release footprint, POM purity, or cut a release | [Zero-Footprint & Security Guardrails](#zero-footprint--security-guardrails) and [Release Guide](./docs/releasing.md) |

---

## 30-Second Quickstart

### 1. Add Gradle Dependencies

Zero Kotlin code is required to enable **SQLite / Room**, **SharedPreferences**, **Tencent MMKV**, **Sandbox Files**, **Single-PID Logcat**, and **View + Jetpack Compose Semantics** automatically via AndroidX `App Startup`:

```kotlin
dependencies {
    debugImplementation("io.github.droidxray:droidxray:0.1.0")
    releaseImplementation("io.github.droidxray:droidxray-noop:0.1.0")
}
```

Launch your Debug app on a real device or emulator — Logcat prints a ready-to-copy connection card:

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ DroidXRay Server started on 127.0.0.1:18080 (PID: 24918)                 │
│                                                                          │
│ 1. Forward port via ADB:                                                 │
│    adb forward tcp:18080 tcp:18080                                       │
│ 2. Open Web Console:                                                     │
│    http://localhost:18080                                                │
│ 3. Connect Claude Code (MCP):                                            │
│    claude mcp add --transport http droidxray http://localhost:18080/mcp   │
└──────────────────────────────────────────────────────────────────────────┘
```

### 2. Optional 1-Liners: OkHttp, DataStore, Encrypted SQLite & Custom Tools

All third-party bridges live in physically separate `compileOnly` facades (`DroidXRayOkHttp`, `DroidXRayDataStore`, `DroidXRaySqlite`). Apps that do not use OkHttp, DataStore, or Room never trigger `NoClassDefFoundError`, and every call compiles to a stateless no-op in `droidxray-noop` Release builds:

```kotlin
// 1. Capture OkHttp payloads + enable live runtime HTTP mocking
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()

// 2. Register Jetpack Preferences DataStore or encrypted / in-memory SQLite DBs
//    (Standard unencrypted DBs in context.databaseList() are auto-discovered!)
DroidXRayDataStore.register("user_prefs", context.userPreferencesDataStore)
DroidXRaySqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase)

// 3. Customize port, credential redaction, or LAN access in Application.onCreate()
DroidXRay.configure {
    port = 18080
    allowLanAccess = false
    maxNetworkRecords = 300
    redactHeaders("Authorization", "Cookie", "X-Api-Key")
    redactJsonKeys("password", "access_token", "refresh_token")
}

// 4. Expose domain-specific debug tools to both AI coding agents and the Web Workbench
DroidXRay.registerCustomTool(
    name = "app_switch_env",
    description = "Switch API environment (staging / prod) and clear local auth cache",
    inputJsonSchema = """{"type":"object","properties":{"env":{"type":"string"}},"required":["env"]}""",
) { argsJson ->
    """{"status":"switched"}"""
}
```

### 3. Connect Your AI Agent

Choose **Option A** (direct Streamable HTTP) or **Option B** (zero-clone `npx` stdio bridge with automatic `adb forward` and transparent session recovery across app restarts/crashes).

#### Option A: Direct Streamable HTTP (`/mcp`)

```bash
adb forward tcp:18080 tcp:18080
claude mcp add --transport http droidxray http://localhost:18080/mcp
```

For **Cursor** or **Windsurf** (`.cursor/mcp.json` / `mcp_config.json`):

```json
{
  "mcpServers": {
    "droidxray": {
      "url": "http://localhost:18080/mcp"
    }
  }
}
```

#### Option B: Zero-Clone `npx` Stdio Bridge (Auto `adb forward` & Crash Reconnect)

No repository clone or manual `adb forward` needed — [`@droidxray/mcp-stdio-bridge`](./tools/mcp-stdio-bridge) (`Node.js >= 22.12`, zero runtime npm dependencies) automatically runs `adb forward` for loopback targets and transparently re-handshakes your MCP session whenever the Android process restarts or crashes:

```bash
# Run directly or register with Claude Code over stdio
claude mcp add droidxray -- npx -y @droidxray/mcp-stdio-bridge --url http://127.0.0.1:18080/mcp
```

For **Cursor**, **Windsurf**, or **Claude Desktop** (`mcp.json`):

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": [
        "-y",
        "@droidxray/mcp-stdio-bridge",
        "--url",
        "http://127.0.0.1:18080/mcp"
      ]
    }
  }
}
```

Optional CLI flags: `--serial <device-id>` (or `ANDROID_SERIAL` when multiple devices are attached), `--token <bearer>` (or `DROIDXRAY_TOKEN` when `allowLanAccess = true`), and `--no-adb`.

### 4. Run the 5-Second Diagnosis Loop

> **Scenario**: You tap **Login** on a real phone and nothing happens. Tell Claude Code or Cursor:
>
> *"Just tapped Login and nothing happened — check the device and fix it."*

```text
Developer ──▶ Claude Code: "Just tapped Login and nothing happened — check the device and fix it."
               │
               ├─ 1. network_list_recent(onlyErrors = true)                       [< 100 ms]
               │     └─ POST /api/v1/profile -> HTTP 401 {"code":"TOKEN_EXPIRED"}
               │
               ├─ 2. kv_list_stores_and_keys(engine = "MMKV", storeName = "auth_store")
               │     └─ refresh_token = "" (empty string!)
               │
               ├─ 3. Patches missing token persistence in AuthRepository.kt
               │
               └─ 4. network_upsert_mock_rule(urlPattern = "/api/v1/profile", statusCode = 200, ...)
                     └─ Verifies live recovery & fallback UI on-device without recompiling!
```

---

## 14 Built-in MCP Tools

Alongside dynamic tools registered via `DroidXRay.registerCustomTool(...)`, DroidXRay ships **14 built-in MCP tools** across 6 domains (full JSON Schemas in [docs/06-Domain-Contracts-Spec.md](./docs/06-Domain-Contracts-Spec.md)):

| Domain | Tool | Capabilities |
| --- | --- | --- |
| **Overview &amp; Logs** | `app_get_overview` | Process health, PID, foreground Activity, JVM heap usage, crash indicator, discovered DB/KV stores, and probe availability. |
| | `logs_query_recent` | Query current-PID ring-buffered Logcat by level, tag, or substring, plus the last uncaught crash stack trace (`includeLastCrash = true`). |
| **Network &amp; Live Mock** | `network_list_recent` | List recent OkHttp transactions (compact summaries) filtered by URL, method, status code, or `onlyErrors`. |
| | `network_get_detail` | Read redacted request/response headers, latency breakdown, and paginated body slices (`bodyOffset`) for a `requestId`. |
| | `network_upsert_mock_rule` | Inject or update a live runtime HTTP mock rule (substring or `regex:` URL match, status code, headers, body, delay, one-shot `times`). |
| | `network_remove_mock_rules` | List active mock rules, delete a single `ruleId`, or clear all mock rules (`clearAll = true`). |
| **SQLite / Room** | `db_inspect_schema` | List all auto-discovered and registered databases, or inspect table, view, and index DDL for a `dbName`. |
| | `db_execute_query` | Run safe read-only SQL (`SELECT`, `EXPLAIN`, whitelisted read-only `PRAGMA`) with parameterized `bindArgs` and row limits. |
| | `db_execute_mutation` | Execute transactional `INSERT` / `UPDATE` / `DELETE` (blocks `UPDATE` / `DELETE` without a `WHERE` clause by default). |
| **Key-Value Storage** | `kv_list_stores_and_keys` | Enumerate `SP`, `DATASTORE`, and `MMKV` stores or paginate key-value entries with type metadata and keyword search. |
| | `kv_mutate_entry` | `SET`, `REMOVE`, or `CLEAR_STORE` keys across `SharedPreferences`, Jetpack `Preferences DataStore`, and Tencent `MMKV`. |
| **Sandbox Filesystem** | `fs_list_or_read` | Browse private sandbox roots (`files`, `cache`, `external_files`) or read UTF-8 text / hex slices under canonical-path traversal guards. |
| | `fs_write_or_delete` | Write UTF-8 or Base64 test fixtures (up to `512 KB`) or delete files/empty folders (`databases` &amp; `shared_prefs` protected). |
| **UI Semantics Tree** | `ui_dump_hierarchy` | Export the foreground Activity's merged `View` + **Jetpack Compose Semantics** hierarchy (screen bounds, `testTag`, text, interactive flags). |

---

## 3-in-1 Browser Workbench

Open **`http://localhost:18080`** in any desktop browser — served directly from an embedded **`113 KB` gzipped single-file bundle** (`<= 180 KB` hard CI budget) with zero desktop install, resizable split panes, **8 UI languages**, **Light & Dark themes**, and **7 dedicated panels**:

1. **Overview &amp; MCP Live Topology** — Live process vitals (PID, foreground Activity, JVM heap, active probes) paired with an interactive ComfyUI-style **MCP Live Node-Graph Topology** showing real-time agent-to-probe traffic.
2. **Network &amp; Live Mock** — Real-time SSE request waterfall, redacted headers/JSON payloads, and an interactive mock rule editor to override status codes, bodies, or latency on the fly.
3. **SQLite Studio** — Browse auto-discovered Room/SQLite and registered SQLCipher databases, inspect DDL, execute safe queries, edit rows inline, and trigger **1-click `.db` binary downloads** (`GET /api/v1/db/download?dbName=<name>` with automatic passive WAL checkpointing).
4. **Unified KV Inspector** — Search, filter, and edit `SharedPreferences`, **Jetpack Preferences DataStore**, and **Tencent MMKV** in one unified table.
5. **Sandbox Files** — Navigate `filesDir`, `cacheDir`, and `externalFilesDir` with drag-and-drop binary file upload, download, and text/hex preview.
6. **Live Screen & UI Layout Inspector** — Real-device `PixelCopy` WebP screen stream (`GET /api/v1/ui/screenshot`, API 26+, isolated from the `<= 32 KB` AI text channel) overlaid with an interactive `View` + **Jetpack Compose Semantics** inspector (`testTag`, bounds, clickability, text).
7. **Single-PID Logs &amp; Crash Forensics** — Noise-free current-process Logcat stream plus crash-surviving stack traces, pre-crash log tails, and pre-crash failed HTTP calls.

---

## Crash-Surviving Forensics

When an Android app crashes, the OS tears down the process immediately — disconnecting ordinary in-process debuggers right when you need them most. DroidXRay writes a bounded forensic snapshot to `cacheDir` before exit so that as soon as the app relaunches (and `@droidxray/mcp-stdio-bridge` auto-reconnects), your AI agent recovers the exact root cause:

- **Uncaught Stack Trace + Final 20 PID Logs (`droidxray_last_crash.json`)**: `CrashSnapshotStore` chains `Thread.UncaughtExceptionHandler` (always delegating to the previous system / Crashlytics handler) and synchronously persists the fatal exception stack trace alongside the **final 20 single-PID log lines** leading into the crash. Call `logs_query_recent(includeLastCrash = true)` to retrieve both in one round trip.
- **Last 12 Redacted Failed OkHttp Calls (`droidxray_last_failed_network.json`)**: Failed HTTP transactions (`status >= 400` or I/O exceptions, pre-redacted by `NetworkMasker` and body-capped at `8 KB` on disk) persist via debounced background I/O and **flush synchronously inside the crash hook (`< 3 ms`)** — so even an HTTP `500` or `401` arriving 1 ms before a main-thread crash survives process death and reappears tagged with `fromPreviousProcess: true` and `previousPid`.

---

## Zero-Footprint & Security Guardrails

| Guardrail | Enforcement Mechanism |
| --- | --- |
| **100% Public `.api` Binary Parity** | Kotlin Binary Compatibility Validator enforces byte-identical public `.api` signatures between `:droidxray` and `:droidxray-noop` (`./gradlew verifyNoopApiParity`). |
| **`< 2 KB` Release R8 DEX Delta** | `:droidxray-noop` ships zero sockets, reflection, disk I/O, threads, `AndroidManifest` permissions/components, or third-party dependencies. Verified in CI by `./gradlew verifyReleaseZeroFootprint`. |
| **Zero Third-Party Runtime Deps** | `:droidxray` depends only on `kotlin-stdlib` and `androidx.startup:startup-runtime` (custom `java.net.ServerSocket` HTTP/SSE micro-server + native `org.json`). Optional SDKs are strictly `compileOnly` and verified absent from published POMs (`./gradlew verifyMavenPomPurity`). |
| **Loopback & DNS-Rebinding Shield** | Binds `127.0.0.1` by default (auto-advancing across `18080..18099` on port collision) and validates `Host` and `Origin` headers to reject cross-origin browser requests (`403 Forbidden`). |
| **Opt-In LAN 128-Bit Bearer Auth** | Binds `0.0.0.0` only when `allowLanAccess = true`, enforcing a `SecureRandom` constant-time `Authorization: Bearer <token>` check on every non-loopback request (`401 Unauthorized`). |
| **Pre-Storage Credential Redaction** | Masks sensitive headers and JSON keys (`Authorization`, `Cookie`, `password`, `access_token`, `refresh_token`, plus custom rules) before records enter memory or disk snapshots. |
| **`<= 32 KB` LLM Context Window Guard** | Every MCP tool response is capped at `32_768` UTF-8 bytes (configurable) with structured boundary truncation, pagination cursors, and `truncated = true`. |

| SLO / Footprint Metric | Baseline & Hard Budget |
| --- | --- |
| Release APK DEX delta (R8) | **`< 2 KB`** (`0` added permissions, activities, services, or providers) |
| Debug `:droidxray` AAR size | **`<= 350 KB`** total |
| Embedded single-file Web Workbench | **`113 KB` gzip** (`<= 180 KB` hard CI gate) |
| Cold-start main-thread overhead | **`< 3 ms`** (post-first-frame asynchronous bootstrap) |
| UI semantics snapshot on main thread | **`< 8 ms` target** (`1500 ms` hard timeout; zero main-thread JSON serialization) |
| Runtime memory & network ring buffer | **`<= 8 MB` resident** (`4 MB` + record-count dual cap on OkHttp ring buffer) |
| Android OS support | **Android 6.0 (`API 23`) – Android 16 (`API 36`)**, Kotlin 2.0+ `explicitApi()` |

---

## Roadmap

We keep DroidXRay focused, zero-ASM, and lightweight (see explicit V1.0 Non-Goals in [docs/01-PRD-and-Scope.md](./docs/01-PRD-and-Scope.md)). Vote with **👍** on [GitHub Issues](https://github.com/XueHua-s/DroidMCP/issues) or join [GitHub Discussions](https://github.com/XueHua-s/DroidMCP/discussions) to help prioritize V1.x+:

- [ ] **Compose Recomposition Heatmap (Zero-ASM)** — Opt-in runtime recomposition counters surfaced in `ui_dump_hierarchy` and the Live Screen Compose overlay.
- [ ] **Schema-Aware Proto DataStore Inspector** — Optional protobuf descriptor registration for readable Proto DataStore inspection and mutation (without unsafe binary guessing).
- [ ] **GraphQL &amp; gRPC / Protobuf Frame Decoders** — Operation-name filtering and structured payload decoding alongside OkHttp REST traffic.
- [ ] **Multi-Process &amp; Hybrid WebView Probes** — Discover secondary `:remote` app processes and inspect embedded WebView console errors &amp; DOM storage.
- [ ] **Reusable Agent Skill Pack (`droidxray-debug`)** — Turnkey agent playbooks (`npx skills add`) for autonomous auth, crash, and regression triage.

---

## Development & Community

Prerequisites for building from source: **JDK 21**, **Android SDK (`compileSdk 35`)**, **Node.js `>= 22.12.0`**, and **pnpm `10+`**.

```bash
# 1. Install workspace JS dependencies (web-console + mcp-stdio-bridge)
pnpm install --frozen-lockfile

# 2. Lint, typecheck, build single-file web-console, and verify stdio bridge
pnpm check

# 3. Run Android unit tests, Spotless, Detekt, API parity, and Release zero-footprint gates
./gradlew check verifyReleaseZeroFootprint verifyMavenPomPurity
```

- **Architecture &amp; Spec-Driven SSOT:** [AGENTS.md](./AGENTS.md) · [Docs Index (`docs/01`–`08`)](./docs/README.md) · [Public Kotlin API](./docs/02-Public-API-and-DX.md) · [MCP Tool Contracts](./docs/06-Domain-Contracts-Spec.md) · [Golden Verification](./docs/07-Golden-Verification.md)
- **Project Governance &amp; Releases:** [Contributing Guide](./CONTRIBUTING.md) · [Release Guide](./docs/releasing.md) · [Security Policy](./SECURITY.md) · [Changelog](./CHANGELOG.md) · [Code of Conduct](./CODE_OF_CONDUCT.md) · [Third-Party Notices](./THIRD_PARTY_NOTICES.md)

## License

Apache License 2.0. See [LICENSE](./LICENSE) and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
