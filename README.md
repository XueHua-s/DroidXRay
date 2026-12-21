<div align="center">

# DroidXRay

**Chrome DevTools MCP & Local Web Inspector, embedded right inside your Android Debug app.**

**English** | [简体中文](README.zh-CN.md)

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![Android API](https://img.shields.io/badge/API-23%2B-3DDC84.svg?logo=android&logoColor=white)](docs/01-PRD-and-Scope.md)
[![Release Footprint](https://img.shields.io/badge/Release%20Footprint-%3C%202%20KB%20DEX-brightgreen.svg)](docs/07-Golden-Verification.md)
[![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP-7C3AED.svg)](docs/06-Domain-Contracts-Spec.md)

</div>

---

## Why DroidXRay?

When writing web apps with Claude Code or Cursor, your AI coding agent has **Chrome DevTools MCP** — it can inspect failing HTTP responses, read local storage, and walk the DOM directly.

When writing Android apps, AI agents are still **half-blind**:
- **External `adb` MCP servers** can only take slow screenshots, dump noisy global Logcat, or tap coordinates through Accessibility XML. They cannot see your in-process OkHttp payloads, Room/SQLite tables, DataStore/MMKV keys, or Compose semantics.
- **Legacy local debuggers fall short**: `Android-Debug-Database` (8.6k stars) has been unmaintained for years and lacks Jetpack DataStore, Tencent MMKV, sandbox file upload, and live HTTP mocking. Flipper requires a heavy desktop app and frequently introduces native C++ dependency conflicts.

**DroidXRay** solves both in one line of `debugImplementation` (with a zero-footprint `droidxray-noop` stub for Release): once your app launches, a zero-dependency embedded server binds to `127.0.0.1:18080` (no root required) and serves **both** a standard **MCP Streamable HTTP** endpoint (`/mcp`) for AI agents **and** a **3-in-1 Zero-Install Browser Workbench** (`/`) combining `Android-Debug-Database` (SQLite/KV), `Chucker` (Network/Live Mock), and **Android Studio Layout Inspector** (live real-device screen rendering with interactive View/Compose overlay).

---

## 5-Second Hero Demo

> **Scenario**: You tap **Login** on a real device and nothing happens. Instead of hunting through Logcat or adding temporary log statements, you tell Claude Code:
>
> *"Just tapped Login and nothing happened, check the device and fix it."*

```text
You ──▶ Claude Code: "Just tapped Login and nothing happened, check the device and fix it."
          │
          ├─ 1. network_list_recent(onlyErrors = true)            [< 100 ms]
          │     └─ Found POST /api/v1/profile -> HTTP 401 {"code":"TOKEN_EXPIRED"}
          │
          ├─ 2. kv_list_stores_and_keys(engine = "MMKV", storeName = "auth")
          │     └─ Found refresh_token = "" (empty string!)
          │
          ├─ 3. Diagnoses AuthRepository.kt missing token persistence & patches the bug.
          │
          └─ 4. network_upsert_mock_rule(urlPattern = "/api/v1/profile", statusCode = 401, ...)
                └─ Verifies the session-expired fallback dialog live on-device without recompiling!
```

---

## 30-Second Quickstart

### 1. Add Gradle Dependencies

Zero extra code is needed to enable **SQLite / Room**, **SharedPreferences**, **MMKV**, **Sandbox Files**, **Single-PID Logs**, and **View + Compose UI Hierarchy** via AndroidX `App Startup`:

```kotlin
dependencies {
    debugImplementation("io.github.droidxray:droidxray:0.1.0")
    releaseImplementation("io.github.droidxray:droidxray-noop:0.1.0")
}
```

Launch your Debug app — Logcat prints a ready-to-copy connection card:

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ 🚀 DroidXRay Server started on 127.0.0.1:18080 (PID: 24918)               │
│                                                                          │
│ 1. Forward port via ADB:                                                 │
│    adb forward tcp:18080 tcp:18080                                       │
│ 2. Open Web Console:                                                     │
│    http://localhost:18080                                                │
│ 3. Connect Claude Code (MCP):                                            │
│    claude mcp add --transport http droidxray http://localhost:18080/mcp   │
└──────────────────────────────────────────────────────────────────────────┘
```

### 2. Optional 1-Liners (OkHttp, DataStore, Encrypted SQLite & Custom AI Tools)

All optional ecosystem bridges live in physically isolated facades (`compileOnly`) so hosts without OkHttp, DataStore, or SQLite never hit `NoClassDefFoundError`. In Release builds (`droidxray-noop`), every call compiles down to a stateless no-op:

```kotlin
// 1. Capture OkHttp traffic + enable live runtime HTTP mocking
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()

// 2. Register Jetpack Preferences DataStore or encrypted/in-memory Room/SQLite DBs
//    (Standard unencrypted Room/SQLite DBs in context.databaseList() are auto-discovered!)
DroidXRayDataStore.register("user_prefs", context.userPreferencesDataStore)
DroidXRaySqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase)

// 3. Customize port, redaction rules, or LAN access in Application.onCreate()
DroidXRay.configure {
    port = 18080
    allowLanAccess = false
    maxNetworkRecords = 300
    redactHeaders("Authorization", "Cookie", "X-Api-Key")
    redactJsonKeys("password", "access_token", "refresh_token")
}

// 4. Expose domain-specific debug actions directly to your AI agent & Web Console
DroidXRay.registerCustomTool(
    name = "app_switch_env",
    description = "Switch API environment (staging / prod) and clear auth cache",
    inputJsonSchema = """{"type":"object","properties":{"env":{"type":"string"}},"required":["env"]}""",
) { argsJson ->
    // Your debug-only helper logic
    """{"status":"switched"}"""
}
```

### 3. Connect Your AI Coding Agent

Forward the device port once per USB session:

```bash
adb forward tcp:18080 tcp:18080
```

**Claude Code (Streamable HTTP):**

```bash
claude mcp add --transport http droidxray http://localhost:18080/mcp
```

**Cursor / Windsurf (`mcp.json`):**

```json
{
  "mcpServers": {
    "droidxray": {
      "url": "http://localhost:18080/mcp"
    }
  }
}
```

**Stdio Bridge Fallback (with Auto-Reconnect & `adb forward`):**

Build the zero-dependency Node.js bridge (`pnpm --filter @droidxray/mcp-stdio-bridge build`) and point your stdio-only MCP client at `tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs`. When your app restarts or crashes, `droidxray-bridge` automatically refreshes `adb forward` and reconnects to `/mcp` so your AI session stays unbroken:

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "node",
      "args": [
        "/absolute/path/to/DroidXRay/tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs",
        "--url",
        "http://127.0.0.1:18080/mcp"
      ]
    }
  }
}
```

*(Pass `--token <bearer-token>` or set `DROIDXRAY_TOKEN` when connecting over LAN with `allowLanAccess = true`.)*

### 4. Open the 3-in-1 Zero-Install Browser Workbench

Open **`http://localhost:18080`** in your browser — served directly from an embedded single-file bundle (`<= 180 KB` gzipped) that replaces **`Android-Debug-Database`** (SQLite/KV) + **`Chucker`** (Network/Live Mock) + **Android Studio Layout Inspector** (live real-device screen rendering) in one zero-install workspace featuring **resizable split-panes**, **8 languages**, **Light/Dark themes**, and **7 dedicated panels**:

1. **Overview & MCP Live Topology** — Process health, PID, foreground Activity, JVM heap, active probes, quick diagnostics, and an **interactive MCP Live Node-Graph Topology** visualizing live agent-to-probe connections.
2. **Network & Live Mock** — Real-time SSE request stream, redacted headers/bodies, and runtime mock rule editor (override status code, body, headers, or inject latency without recompiling).
3. **SQLite Studio** — Auto-discovered & registered Room/SQLite databases, DDL schema browser, safe SQL runner, inline row editing, and **1-click `.db` binary export** (`GET /api/v1/db/download?dbName=<name>` with automatic passive WAL checkpoint).
4. **Unified KV Inspector** — Inspect and mutate `SharedPreferences`, **Jetpack Preferences DataStore**, and **Tencent MMKV** side by side.
5. **Sandbox Files** — Browse `filesDir`, `cacheDir`, and `externalFilesDir` with drag-and-drop binary upload, download, and text/hex preview.
6. **Live Screen & UI Layout Inspector** — **Live real-device screen rendering** (`GET /api/v1/ui/screenshot`, API 26+ `PixelCopy` WebP frames with zero impact on the MCP `<= 32 KB` AI text channel) paired with an **interactive View + Jetpack Compose Semantics overlay** (`testTag`, bounds, clickability, text) in a resizable split-pane inspector.
7. **Single-PID Logs & Crash Forensics** — Noise-free current-process Logcat stream with level/tag filtering, plus crash-surviving stack traces, pre-crash log tails, and pre-crash failed HTTP records.

---

## Crash-Surviving Forensics

> *"If the Android app crashes and the process dies, how can my AI agent pull the crash stack trace and the failing HTTP request that triggered it?"*

DroidXRay persists a bounded forensic trail inside `cacheDir` before the process exits so the moment the app relaunches (and `droidxray-bridge` auto-reconnects), your AI agent immediately recovers the full story:

- **Fatal Stack Trace + Final 20 PID Logs (`droidxray_last_crash.json`)**: `CrashSnapshotStore` chains `Thread.UncaughtExceptionHandler` (always delegating to the system / Crashlytics handler) and synchronously writes the uncaught exception stack trace together with the **final 20 single-PID log entries** leading up to the crash. `logs_query_recent(includeLastCrash = true)` returns both in one call.
- **Last 12 Failed Masked OkHttp Requests (`droidxray_last_failed_network.json`)**: Every failed HTTP transaction (`status >= 400` or I/O error, already redacted by `NetworkMasker` and body-capped at `8 KB` on disk) is persisted via debounced background I/O and **synchronously flushed inside the crash hook** (`< 3 ms`) so even a fatal `500`/`401` response 1 ms before a main-thread crash survives process death. On next launch, `network_list_recent(onlyErrors = true)` and `network_get_detail` automatically surface these records tagged with `fromPreviousProcess: true` and `previousPid`.

---

## FAQ: Why DroidXRay vs. Existing Tools?

| Capability | **DroidXRay** | Android Studio App Inspection | Android-Debug-Database | External ADB MCPs |
| :--- | :--- | :--- | :--- | :--- |
| **Native AI Agent MCP (`/mcp`)** | Built-in Streamable HTTP + auto-reconnecting `droidxray-bridge` | No (GUI-only inside Android Studio) | No | Partial (external `adb` shell / screenshots only) |
| **In-Process OkHttp Bodies & Live Runtime Mock** | Full redacted payloads + live status/body/delay mocks without recompile | Network Inspector (read-only, no AI MCP, no live mocks) | No | Blind to in-process HTTP bodies |
| **SQLite / Room + 1-Click `.db` Export** | Auto-discovery + encrypted/in-memory DBs + SQL runner + `/api/v1/db/download` | Database Inspector (IDE-only) | Yes (unmaintained 6+ yrs) | Requires root / `run-as` shell hacks |
| **Modern KV (`SP` + DataStore + MMKV)** | Unified read/write across all 3 engines | Not unified (no MMKV) | SharedPreferences only | No |
| **Live Screen & View/Compose Layout Inspector** | Live real-device screen rendering (`/api/v1/ui/screenshot`) + interactive merged `View` & **Compose Semantics** overlay (`< 8 ms` tree capture) | Layout Inspector (heavy IDE connection) | No | Slow `uiautomator` XML / screenshots |
| **Crash-Surviving Forensics** | Last crash + final 20 PID logs + last 12 failed OkHttp calls reloaded on relaunch | Lost when process dies (must dig Logcat) | No | Global noisy `adb logcat` only |
| **3-in-1 Browser Workbench & Zero IDE Lock-in** | Single-file `<= 180 KB` gzipped UI (`localhost:18080`) with resizable split-panes, 8 languages, Light/Dark themes & interactive MCP Live Node-Graph Topology | Requires Android Studio open | Browser UI (legacy) | No UI |
| **Release Footprint** | `< 2 KB` R8 DEX delta (`droidxray-noop`, zero transitive deps) | IDE-side | Debug-only (older AGP issues) | External |

---

## Built-in MCP Tools Reference (14 Tools Across 6 Domains)

In addition to any dynamic tools registered via `DroidXRay.registerCustomTool(...)`, DroidXRay V1.0 ships **14 built-in MCP tools** (see [docs/06-Domain-Contracts-Spec.md](docs/06-Domain-Contracts-Spec.md) for full JSON Schemas):

| Domain | Tool Name | Description |
| :--- | :--- | :--- |
| **Diagnostics & Logs** | `app_get_overview` | Process metadata, PID, foreground Activity, JVM memory, crash indicator, discovered DBs/KV stores, and probe status. |
| | `logs_query_recent` | Query current-PID ring-buffered Logcat by level/tag/message plus last uncaught crash stack trace. |
| **Network & Live Mock** | `network_list_recent` | List recent OkHttp transactions (compact summaries) with URL, method, status code, and `onlyErrors` filters. |
| | `network_get_detail` | Fetch full redacted request/response headers, timing, and chunked body slices (`bodyOffset`) for a `requestId`. |
| | `network_upsert_mock_rule` | Create or update a live runtime HTTP mock rule (substring or `regex:` URL match, status, body, delay, one-shot `times`). |
| | `network_remove_mock_rules` | List active mock rules, remove a specific `ruleId`, or clear all rules (`clearAll = true`). |
| **SQLite / Room** | `db_inspect_schema` | List all discovered/registered databases or return table/view/index DDL for a specific `dbName`. |
| | `db_execute_query` | Execute safe read-only SQL (`SELECT`, `EXPLAIN`, whitelisted read-only `PRAGMA`) with parameterized `bindArgs` and pagination. |
| | `db_execute_mutation` | Execute transactional `INSERT` / `UPDATE` / `DELETE` (blocks `UPDATE`/`DELETE` without `WHERE` by default). |
| **Key-Value Storage** | `kv_list_stores_and_keys` | Enumerate `SP`, `DATASTORE`, and `MMKV` stores or paginate key-value entries with substring filtering. |
| | `kv_mutate_entry` | `SET`, `REMOVE`, or `CLEAR_STORE` entries in SharedPreferences, Preferences DataStore, or MMKV. |
| **Sandbox Filesystem** | `fs_list_or_read` | List private sandbox directories (`files`, `cache`, `external_files`) or read text/hex slices with canonical-path isolation. |
| | `fs_write_or_delete` | Write UTF-8 text or Base64 test files (up to `512 KB`) or delete files/empty dirs (blocks `databases` & `shared_prefs`). |
| **UI Semantics Tree** | `ui_dump_hierarchy` | Export the foreground Activity's merged `View` + **Jetpack Compose Semantics** hierarchy (bounds, `testTag`, text, state). |

---

## Production Zero-Footprint & Security Guarantees

| Guarantee | Enforcement Mechanism |
| :--- | :--- |
| **Byte-Identical Public API Parity** | Kotlin Binary Compatibility Validator `.api` files for `:droidxray` and `:droidxray-noop` are verified 100% byte-identical (`./gradlew verifyNoopApiParity`). |
| **`< 2 KB` R8 Release DEX Delta** | `:droidxray-noop` contains zero sockets, reflection, disk I/O, threads, Manifest permissions/providers, or transitive runtime dependencies beyond `kotlin-stdlib`. Verified by `./gradlew verifyReleaseZeroFootprint`. |
| **Zero Dependency Bloat** | `:droidxray` depends only on `kotlin-stdlib` and `androidx.startup:startup-runtime` (custom `ServerSocket` HTTP/SSE micro-server + native `org.json`). All optional libraries (`okhttp`, `datastore`, `sqlite`, `mmkv`, `compose`) are strictly `compileOnly` and never leak into published POMs. |
| **Loopback & DNS-Rebinding Shield** | Binds strictly to `127.0.0.1` by default (auto-fallback `18080..18099`). Validates both `Host` and `Origin` headers to block cross-site browser attacks (`403 Forbidden`). |
| **Optional LAN Bearer Auth** | When `allowLanAccess = true`, binds `0.0.0.0` and enforces a random `Authorization: Bearer <token>` on all non-loopback requests (`401 Unauthorized`). |
| **Automatic Credential Redaction** | Built-in + configurable header and JSON key redaction (`Authorization`, `Cookie`, `password`, `access_token`, `refresh_token`, etc.) before data leaves the device. |
| **32 KB Context Window Guard** | Every MCP tool payload is strictly capped at `32_768` UTF-8 bytes (configurable) with structured truncation metadata and pagination cursors. |
| **Memory & Main-Thread Budgets** | Network ring buffer enforces both count and `4 MB` byte caps; cold start `< 3 ms` on main thread; UI tree capture hard-times-out at `1500 ms` with zero main-thread JSON serialization. |

### Core SLO Targets

| Metric | Target |
| :--- | :--- |
| Release APK DEX delta (R8) | `< 2 KB` (zero added permissions or components) |
| Debug AAR size | `<= 350 KB` (embedded `index.html.gzip <= 180 KB`) |
| Cold-start main-thread overhead | `< 3 ms` |
| Runtime resident memory overhead | `<= 8 MB` (`4 MB` hard cap on network buffer) |
| Android compatibility | Android 6.0 (`API 23`) – Android 16 (`API 36`) |

---

## Local Development & Verification

Prerequisites: JDK 21, Android SDK (`compileSdk 35`, `build-tools 35.0.0`), Node.js `>= 22.12`, and `pnpm 10`.

```bash
# 1. Install JS workspace dependencies (web-console + mcp-stdio-bridge)
pnpm install --frozen-lockfile

# 2. Lint, typecheck, build, and verify web-console + stdio bridge
pnpm check

# 3. Run full Android unit tests, Spotless, Detekt, API parity, and Release zero-footprint checks
./gradlew check verifyReleaseZeroFootprint

# 4. Stage Maven publications locally and verify POM dependency purity
./gradlew publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity
```

### Architecture & Spec-Driven Docs

Before contributing, read [AGENTS.md](AGENTS.md) and the Spec-Driven Docs in [docs/README.md](docs/README.md):

- [docs/01-PRD-and-Scope.md](docs/01-PRD-and-Scope.md) — Product scope, non-goals, and SLO targets
- [docs/02-Public-API-and-DX.md](docs/02-Public-API-and-DX.md) — Frozen Kotlin public API & isolated facade rules
- [docs/04-Technical-Architecture.md](docs/04-Technical-Architecture.md) — Embedded HTTP/SSE engine & concurrency model
- [docs/06-Domain-Contracts-Spec.md](docs/06-Domain-Contracts-Spec.md) — HTTP routes, security middleware, and all 14 MCP tool schemas
- [docs/07-Golden-Verification.md](docs/07-Golden-Verification.md) — Golden fixtures, E2E matrix, and zero-footprint verification

---

## License

Licensed under the [Apache License 2.0](LICENSE).
