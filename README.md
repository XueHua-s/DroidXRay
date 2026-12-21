<div align="center">

<img src="./docs/assets/icon.svg" width="112" height="112" alt="DroidXRay logo">

# DroidXRay

<p><strong>Give Claude Code, Cursor &amp; your browser direct X-Ray vision inside any running Android Debug app.</strong></p>

<p>One line of <code>debugImplementation</code> unlocks failing OkHttp payloads &amp; live HTTP mocks, Room/SQLite, DataStore/MMKV/SP, sandbox files, crash-surviving forensics, and real-device View/Compose UI trees — zero root, zero third-party runtime deps, <code>&lt; 2 KB</code> Release DEX.</p>

<p><a href="#what-it-does--core-highlights">Core Highlights</a> · <strong><a href="#30-second-quickstart">30-Second Quickstart</a></strong> · <a href="#7-panel-workbench--14-mcp-tools">7 Panels &amp; 14 MCP Tools</a> · <a href="#comparison">Comparison</a> · <a href="#security--zero-footprint-guarantees">Security &amp; Footprint</a> · <a href="./docs/README.md">Architecture &amp; Specs</a> · <a href="./docs/releasing.md">Release Guide</a> · <a href="https://github.com/XueHua-s/DroidXRay/discussions">Discussions</a></p>

<p><a href="./README.zh-CN.md">简体中文</a> · <a href="./README.md">English</a></p>

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](./LICENSE)
[![Android API 23+](https://img.shields.io/badge/Android_API-23%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/01-PRD-and-Scope.md)
[![Release Footprint](https://img.shields.io/badge/Release_Footprint-%3C_2_KB_DEX-10B981?style=flat-square)](./docs/07-Golden-Verification.md)
[![Embedded Web UI](https://img.shields.io/badge/Embedded_Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](./web-console)
[![MCP Streamable HTTP](https://img.shields.io/badge/MCP-Streamable_HTTP-6366F1?style=flat-square)](./docs/06-Domain-Contracts-Spec.md)
[![npm @droidxray/mcp-stdio-bridge](https://img.shields.io/badge/npm-%40droidxray%2Fmcp--stdio--bridge-CB3837?style=flat-square&logo=npm&logoColor=white)](./tools/mcp-stdio-bridge)
[![Good first issues](https://img.shields.io/github/issues/XueHua-s/DroidXRay/good%20first%20issue?style=flat-square&label=good%20first%20issues&color=7c3aed)](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)

<br>

<img src="./docs/assets/demo.gif" width="880" alt="Live DroidXRay walkthrough on a real USB Android phone: real-device screen + Compose/View layout inspector, OkHttp 401/500 capture & live HTTP mocking, SQLite studio, unified SP/DataStore/MMKV inspector, and 6-probe overview">

</div>

---

## What It Does & Core Highlights

On the web, AI coding agents have Chrome DevTools MCP to inspect failed API responses, local storage, and live DOM state directly. On Android, AI agents have been half-blind — locked outside your app process, scraping slow `adb` screenshots and noisy system-wide Logcat.

- **`0.2s` In-Process X-Ray for AI Agents (`14` MCP Tools)** — Let Claude Code, Cursor, or Codex pull failing OkHttp `401/500` JSON bodies, query & edit Room/SQLite and Tencent MMKV / DataStore / `SharedPreferences`, read/write sandbox files, and dump merged `View` + **Jetpack Compose Semantics** trees (`< 8 ms`) without slow screenshot loops.
- **`113 KB` Zero-Install 3-in-1 Browser Workbench (`http://localhost:18080`)** — Combines a modern `Android-Debug-Database` (8.6k★, unmaintained) + `Chucker` + **Live Real-Device Screen & Layout Inspector** into one `113 KB` gzip HTML bundle served directly by your app (`8` UI languages, Light/Dark themes, zero desktop installer or C++ `.so` bloat).
- **`0s` Live HTTP Mocking & Crash-Surviving Forensics** — Override HTTP status codes, JSON response bodies, and latency on the fly with **`0s` Gradle rebuild**; uncaught crash stack traces, final 20 single-PID logs, and last 12 failed OkHttp calls persist to disk across process death while `npx @droidxray/mcp-stdio-bridge` auto-reconnects.
- **Host-Safe Zero-Dep Architecture & `< 2 KB` Release DEX** — Zero transitive third-party runtime dependencies (`java.net.ServerSocket` + `org.json`), `compileOnly`-isolated SDK bridges (missing SDKs never throw `NoClassDefFoundError`), automatic pre-storage token/password redaction, and an inert `droidxray-noop` artifact for Release.

> **5-second real-world fix:** You tap **Login** on a real phone — nothing happens. You tell Claude Code: *"Just tapped Login and nothing happened — check DroidXRay and fix it."*
> - **`0.2s` In-Process Root Cause:** Claude calls `network_list_recent` + `kv_list_stores_and_keys`, catching `401 {"code":"TOKEN_EXPIRED","message":"refresh_token is empty in MMKV auth_store"}` on `GET /api/v1/profile` and confirming `refresh_token` is blank in MMKV `auth_store`.
> - **`0s` Live-Mock Verification:** Claude fixes the token-refresh bug in Kotlin **and** calls `network_upsert_mock_rule` to inject a live `200 OK` mock response — verifying the recovery flow on your phone immediately with **zero Gradle rebuild**.

---

## 30-Second Quickstart

### 1. Add DroidXRay to `app/build.gradle.kts`

**0 lines of Kotlin required** — launching your Debug build auto-starts **Room/SQLite**, **SharedPreferences**, **Tencent MMKV**, **Sandbox Files**, **Single-PID Logs & Crash Forensics**, and **Live Screen + View/Compose UI Tree** on `127.0.0.1:18080` via AndroidX App Startup:

```kotlin
dependencies {
    debugImplementation("io.github.droidxray:droidxray:0.1.0")
    releaseImplementation("io.github.droidxray:droidxray-noop:0.1.0")
}
```

Want failing **OkHttp `401/500` payloads + `0s` live HTTP mocking** too? Add one interceptor line (compiles to a stateless pass-through no-op in Release):

```kotlin
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()
```

### 2. Unlock Both Superpowers on `127.0.0.1:18080`

**For Humans — Browser Workbench (`http://localhost:18080`):**

```bash
adb forward tcp:18080 tcp:18080
# Open http://localhost:18080 in any desktop browser (zero install)
```

**For AI Coding Agents — Claude Code, Cursor, Windsurf & Codex:**

[`@droidxray/mcp-stdio-bridge`](./tools/mcp-stdio-bridge) (`Node.js >= 22.12`, zero npm deps) **auto-runs `adb forward`** and transparently re-handshakes MCP sessions across app crashes or reinstalls:

```bash
claude mcp add droidxray -- npx -y @droidxray/mcp-stdio-bridge --url http://127.0.0.1:18080/mcp
```

For **Cursor**, **Windsurf**, or **Claude Desktop** (`mcp.json`):

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": ["-y", "@droidxray/mcp-stdio-bridge", "--url", "http://127.0.0.1:18080/mcp"]
    }
  }
}
```

*(Prefer direct MCP Streamable HTTP without `npx`? After `adb forward tcp:18080 tcp:18080`, run `claude mcp add --transport http droidxray http://localhost:18080/mcp`.)*

### 3. Optional: DataStore, SQLCipher, Custom MCP Tools & Multi-Device Flags

<details>
<summary><strong>Expand optional SDK bridges, LAN/redaction config &amp; CLI flags</strong></summary>

Optional SDK bridges live in `compileOnly`-isolated facades (`DroidXRayOkHttp`, `DroidXRayDataStore`, `DroidXRaySqlite`) — missing libraries never trigger `NoClassDefFoundError`, and every call is a stateless no-op in Release ([full Kotlin API](./docs/02-Public-API-and-DX.md)):

```kotlin
DroidXRayDataStore.register("user_prefs", context.userPreferencesDataStore)        // Jetpack Preferences DataStore
DroidXRaySqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase) // SQLCipher / in-memory Room DB
DroidXRay.configure { allowLanAccess = false; redactHeaders("X-Api-Key"); redactJsonKeys("secret") }
DroidXRay.registerCustomTool("app_switch_env", "Switch staging/prod env") { """{"ok":true}""" }
```

Multi-device USB/emulator targeting (`--serial`) and opt-in Wi-Fi LAN auth (`--token` when `allowLanAccess = true`):

```bash
npx -y @droidxray/mcp-stdio-bridge --url http://127.0.0.1:18080/mcp --serial emulator-5554
npx -y @droidxray/mcp-stdio-bridge --url http://192.168.1.42:18080/mcp --token <lan-bearer-token>
```

</details>

---

## 7-Panel Workbench & 14 MCP Tools

One embedded runtime (`127.0.0.1:18080`, auto-advancing across `18080..18099` on port collision) powers both the **`113 KB` 7-panel Browser Workbench** (`8` UI languages, Light/Dark themes) and **14 built-in MCP tools** ([full JSON Schemas](./docs/06-Domain-Contracts-Spec.md)):

| Domain | 7-Panel Browser Workbench (`http://localhost:18080`) | 14 Built-in MCP Tools (`/mcp`) |
| --- | --- | --- |
| **Overview & Custom Tools** | **1. Overview & Live MCP Topology** — PID, foreground Activity, JVM heap, 6-probe matrix, live MCP topology & custom tool runner | `app_get_overview` + `DroidXRay.registerCustomTool(...)` |
| **Network & Live Mock** | **2. Network & Mock Studio** — SSE waterfall, redacted headers/JSON bodies & live status/body/latency mock editor (`0s` rebuild) | `network_list_recent`, `network_get_detail`, `network_upsert_mock_rule`, `network_remove_mock_rules` |
| **SQLite / Room** | **3. SQLite Studio** — Auto-discovered DBs + SQLCipher, DDL viewer, safe SQL, inline row edits & **1-click WAL-checkpointed `.db` export** | `db_inspect_schema`, `db_execute_query`, `db_execute_mutation` |
| **Unified Key-Value** | **4. Unified KV Inspector** — Search & edit `SharedPreferences`, **Jetpack Preferences DataStore** & **Tencent MMKV** side by side | `kv_list_stores_and_keys`, `kv_mutate_entry` |
| **Sandbox Files** | **5. Sandbox Files** — Browse `filesDir` / `cacheDir` / `externalFilesDir` with drag-and-drop binary upload, download & text/hex preview | `fs_list_or_read`, `fs_write_or_delete` |
| **Live Screen & UI Tree** | **6. Live Screen & Layout Inspector** — Real-device `PixelCopy` WebP stream (API 26+) overlaid with merged `View` + **Compose Semantics** boxes | `ui_dump_hierarchy` |
| **Logs & Crash Forensics** | **7. Single-PID Logs & Crash Forensics** — Noise-free PID Logcat + **crash-surviving** stack trace, final 20 logs & last 12 failed OkHttp calls | `logs_query_recent` (`includeLastCrash = true`) |

---

## Comparison

| Capability | `DroidXRay` (In-Process) | External `adb` MCPs | `Android-Debug-Database` | AS App Inspection / Flipper |
| --- | --- | --- | --- | --- |
| **AI Agent MCP (`/mcp`)** | Streamable HTTP + zero-clone `npx` bridge (auto `adb forward` & crash reconnect) | External shell & slow screenshots only | None | None (human GUI only) |
| **OkHttp Payloads & Live Mock** | Redacted headers/bodies + `0s`-rebuild live status/body/latency mocks | Blind to in-process HTTP payloads | None | Read-only (AS) or desktop + C++ bloat (Flipper) |
| **SQLite / Room & `.db` Export** | Auto-discovery + SQLCipher + safe SQL + 1-click WAL-checkpointed `.db` export | Root or fragile `run-as` pipes | Unencrypted SQLite only (unmaintained 6+ yrs) | Locked to open Android Studio |
| **Unified KV (`SP` + DataStore + MMKV)** | Read & mutate all 3 engines in one view (MCP + browser) | None | `SharedPreferences` only | Fragmented; no Tencent MMKV |
| **Live Screen & View/Compose Tree** | `PixelCopy` WebP screen + merged `View` & **Compose Semantics** (`< 8 ms` capture) | Slow `uiautomator` XML & PNG dumps | None | Heavy IDE Layout Inspector |
| **Crash-Surviving Forensics** | Uncaught stack trace + final 20 PID logs + last 12 failed OkHttp calls survive exit | Unfiltered system-wide Logcat | None | Lost on process exit unless attached |
| **Host Safety & Release Footprint** | `0` third-party runtime deps, `compileOnly` isolation, **`< 2 KB` Release DEX delta** | External host process | Legacy AGP issues | IDE-bound or native `.so` conflicts |

---

## Security & Zero-Footprint Guarantees

- **`< 2 KB` Release DEX & 100% `.api` Binary Parity** — `:droidxray-noop` contains zero sockets, reflection, disk I/O, threads, permissions, or manifest components; CI enforces byte-identical `.api` signatures and `< 2 KB` R8 DEX delta ([golden verification](./docs/07-Golden-Verification.md), [engineering guardrails](./docs/08-Engineering-Guardrails.md)).
- **Zero Mandatory Third-Party Deps & `compileOnly` Isolation** — `:droidxray` (`<= 350 KB` AAR, Android `API 23`–`36`) depends only on `kotlin-stdlib` + `androidx.startup:startup-runtime` (`java.net.ServerSocket` + `org.json`); optional SDKs stay `compileOnly` behind `ClassPresenceGate`.
- **Loopback Shield, DNS-Rebinding Guard & Opt-In LAN Bearer Auth** — Binds `127.0.0.1` by default and rejects non-local `Host`/`Origin` headers (`403`); `allowLanAccess = true` requires a 128-bit `SecureRandom` Bearer token on non-loopback requests (`401`, see [SECURITY.md](./SECURITY.md)).
- **Pre-Storage Credential Redaction** — Masks `Authorization`, `Cookie`, `Set-Cookie`, `password`, `access_token`, and `refresh_token` (plus custom rules) before records enter memory ring buffers or crash snapshots.
- **Strict Latency, Memory & LLM Context Budgets** — `< 3 ms` cold-start main-thread post, `< 8 ms` UI tree capture target (`1500 ms` timeout), `<= 8 MB` resident memory (`4 MB` OkHttp ring cap), and `<= 32 KB` structured MCP payload truncation with pagination cursors.

---

## Roadmap & Community

Vote with **👍** on [GitHub Issues](https://github.com/XueHua-s/DroidXRay/issues), pick up a [`good first issue`](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue), or join [GitHub Discussions](https://github.com/XueHua-s/DroidXRay/discussions):

- [ ] **Compose Recomposition Heatmap (Zero-ASM)** — Opt-in recomposition counters in `ui_dump_hierarchy` and the Live Screen overlay.
- [ ] **Schema-Aware Proto DataStore & GraphQL / Protobuf Decoders** — Optional descriptor registration and structured frame decoding.
- [ ] **Multi-Process & Hybrid WebView Probes** — Discover `:remote` child processes and inspect embedded WebView console & DOM storage.
- [ ] **Reusable Agent Skill Pack (`droidxray-debug`)** — Turnkey `npx skills add` playbooks for autonomous auth, crash, and regression triage.

**Build & verify from source** (`JDK 21`, `Android SDK 35`, `Node.js >= 22.12.0`, `pnpm 10+`):

```bash
pnpm install --frozen-lockfile && pnpm check && ./gradlew check verifyReleaseZeroFootprint verifyMavenPomPurity
```

- **Docs & Governance:** [Architecture & Specs (`docs/01`–`08`)](./docs/README.md) · [AGENTS.md](./AGENTS.md) · [Contributing](./CONTRIBUTING.md) · [Release Guide](./docs/releasing.md) · [Security Policy](./SECURITY.md) · [Changelog](./CHANGELOG.md) · [Code of Conduct](./CODE_OF_CONDUCT.md) · [Third-Party Notices](./THIRD_PARTY_NOTICES.md)

## License

Apache License 2.0. See [LICENSE](./LICENSE) and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
