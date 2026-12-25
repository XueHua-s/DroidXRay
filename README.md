<div align="center">

<img src="./docs/assets/icon.svg" width="112" height="112" alt="DroidXRay logo">

# DroidXRay

<p><strong>Let Claude Code, Cursor, and your browser directly inspect and debug any running Android app.</strong></p>

<p>No more guessing bugs from slow screenshots and noisy system logs. Add one line to your Debug build to inspect failed API calls, mock responses without rebuilding, view and edit local databases &amp; storage, and see the live phone screen &amp; UI layout — no root, near-zero Release size.</p>

<p><strong><a href="https://droidxray.pages.dev/demo/">🚀 Live Demo</a></strong> · <a href="#what-can-it-do">What Can It Do</a> · <strong><a href="#30-second-quickstart">30-Second Quickstart</a></strong> · <a href="https://droidxray.pages.dev/">Docs Site</a> · <a href="./docs/cross-platform.md">React Native / Flutter / KMP</a> · <a href="https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray">Maven Central</a> · <a href="https://www.npmjs.com/package/droidxray-mcp-bridge">npm package</a> · <a href="https://github.com/XueHua-s/DroidXRay/releases">Releases</a> · <a href="#feature-overview">Features</a> · <a href="#how-is-it-different">Comparison</a> · <a href="./docs/benchmarks.md">Benchmarks</a> · <a href="#frequently-asked-questions">FAQ</a> · <a href="./docs/README.md">Specs</a> · <a href="https://github.com/XueHua-s/DroidXRay/discussions">Discussions</a></p>

<p><a href="./README.zh-CN.md">简体中文</a> · <a href="./README.md">English</a></p>

[![Maven Central](https://img.shields.io/maven-central/v/io.github.xuehua-s/droidxray?style=flat-square&color=2563EB&label=Maven%20Central)](https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray)
[![npm version](https://img.shields.io/npm/v/droidxray-mcp-bridge?style=flat-square&logo=npm)](https://www.npmjs.com/package/droidxray-mcp-bridge)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](./LICENSE)
[![Android API 23+](https://img.shields.io/badge/Android_API-23%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/01-PRD-and-Scope.md)
[![Release DEX Size](https://img.shields.io/badge/Release_DEX-%3C_2_KB-10B981?style=flat-square)](./docs/07-Golden-Verification.md)
[![Built-in Web UI](https://img.shields.io/badge/Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](./web-console)
[![MCP Ready](https://img.shields.io/badge/MCP-Claude_%2F_Cursor-6366F1?style=flat-square)](./docs/06-Domain-Contracts-Spec.md)
[![Good first issues](https://img.shields.io/github/issues/XueHua-s/DroidXRay/good%20first%20issue?style=flat-square&label=good%20first%20issues&color=7c3aed)](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-xuehua-s-droidxray-dda6ea04/badge.svg)](https://www.tensorblock.co/mcp/servers/github-xuehua-s-droidxray-dda6ea04)

<br>

<a href="https://droidxray.pages.dev/demo/">
  <img src="./docs/assets/demo.gif" width="880" alt="DroidXRay running on a real USB Android phone: live phone screen & UI layout inspector, OkHttp 401/500 API payloads & live mocking, SQLite table viewer/editor, and SP/DataStore/MMKV key-value editor">
</a>

<p><strong>Try in browser (no phone needed):</strong> <a href="https://droidxray.pages.dev/demo/#login-401">Login 401 Live Mock</a> · <a href="https://droidxray.pages.dev/demo/#room-dirty-data">Room/SQLite Inline Edit</a> · <a href="https://droidxray.pages.dev/demo/#compose-inspector">Compose UI Inspector</a> · <a href="https://droidxray.pages.dev/demo/#crash-forensics">Crash Forensics</a></p>

<p><em>No Android phone plugged in right now? Try the interactive sandbox above or ⭐ Star this repo for your next debug session.</em></p>

</div>

---

## What Can It Do?

When building web apps, AI coding assistants can look straight at browser DevTools to check failed API calls, local storage, and DOM elements. On Android, AI tools can't see inside your app — so they end up taking slow screenshots and digging through thousands of noisy system logs to guess what went wrong. **DroidXRay puts a lightweight debug hub directly inside your Debug app:**

- **Let AI inspect & drive what's actually happening inside your app** — Claude Code, Cursor, and Codex can directly read failed OkHttp `401/500` responses, query and edit local databases (Room / SQLite across `databases/`, `files/`, and `app_flutter/`) and key-value storage (`SharedPreferences`, DataStore, Tencent MMKV), read/write app files, inspect the live `View` + **Jetpack Compose** + **Flutter** semantics tree, and perform in-process UI actions (`tap`, `long_press`, `swipe`, `input_text`, `key_event`).
- **Open a full visual debug dashboard in your desktop browser** — No desktop app to install. Open `http://localhost:18080` to browse network traffic, edit database rows like a spreadsheet, and inspect your phone's live screen with interactive UI bounds (`8` UI languages plus Light and Dark themes built in).
- **Mock API responses without rebuilding & keep crash clues after a crash** — Change any endpoint's status code, JSON body, or delay live without waiting for Gradle to recompile; if your app crashes, the fatal stack trace, last 20 app logs, and last 12 failed API calls are saved automatically so you or your AI assistant can still read them.
- **Drop-in safe, with zero bloat in your Release APK** — Zero third-party networking or JSON library conflicts in Debug, missing optional SDKs (like MMKV or Compose) never crash your app, and the `droidxray-noop` Release stub adds less than `2 KB` after R8.

> **A real everyday example:** You tap **Login** on your phone and nothing happens. You tell Claude Code: *"Just tapped Login and nothing happened — check DroidXRay and fix it."*
> - **Finds the cause in a second:** Claude checks recent API calls and local storage, immediately seeing that `/api/v1/profile` returned `401` (expired token) and `refresh_token` in MMKV is empty.
> - **Tests the fix without waiting for a rebuild:** While fixing the token-refresh bug in Kotlin, Claude injects a temporary `200 OK` mock response on the device so you can test the recovery screen right away.

| Goal | Where to start |
| --- | --- |
| Try DroidXRay right now with no Android phone plugged in | [Interactive Browser Sandbox](https://droidxray.pages.dev/demo/) (`#login-401`, `#room-dirty-data`, `#compose-inspector`, `#crash-forensics`) |
| Replace `Android-Debug-Database`, `Stetho`, `Chucker`, or `Flipper` in a desktop browser (no AI/MCP required) | [Step 1 Gradle setup](#step-1-add-two-lines-to-appbuildgradlekts) → [Option A browser workbench](#step-2-open-in-your-browser-or-connect-your-ai-tool) (`http://localhost:18080`, zero desktop install) |
| Let Claude Code, Cursor, Windsurf, or Codex inspect & live-mock your app | [Option B MCP setup](#step-2-open-in-your-browser-or-connect-your-ai-tool) (`droidxray-mcp-bridge`) + [`droidxray-debug` Agent Skill](./skills/droidxray-debug/SKILL.md) (`npx skills add XueHua-s/DroidXRay`) |
| Debug a React Native, Expo, Flutter, KMP, or Capacitor Android build | [60-Second Cross-Platform Guide](./docs/cross-platform.md) (`AsyncStorage`, `sqflite`, `OkHttpClientProvider`, Ktor & Compose Multiplatform) |
| Verify `< 2 KB` Release DEX safety & dependency purity before adopting | [Verified Benchmarks](./docs/benchmarks.md) (`+392 B` / `0 B` measured Release DEX) & [Tool Comparison](#how-is-it-different) |
| Feed full API, 14 MCP tool schemas, and playbooks directly to an LLM | [llms.txt](https://droidxray.pages.dev/llms.txt) · [llms-full.txt](https://droidxray.pages.dev/llms-full.txt) · [Demo Scenario Catalog](https://droidxray.pages.dev/demo/catalog.json) |

---

## 30-Second Quickstart

> **Building with React Native, Expo, Flutter, Kotlin Multiplatform (KMP), or Capacitor?** Jump to the [**60-Second Cross-Platform Android Setup Guide →**](./docs/cross-platform.md).
> Local SQLite databases (`AsyncStorage` / `expo-sqlite` / `sqflite` / `drift` / `SQLDelight`), `SharedPreferences` / MMKV, sandbox files, app logs, live phone screen, **Flutter Semantics**, and in-process **`ui_perform_action`** work out of the box — plus 4 lines capture & live-mock all React Native `fetch`/`axios` calls (or 1 line for KMP `Ktor`).

### Step 1: Add two lines to `app/build.gradle.kts`

Requires **Android 6.0+ (`API 23+`)** and **Kotlin `2.0+`**. **No initialization code needed** — install and launch your Debug build, and database browsing, SP/MMKV storage, app files, app logs, and live screen + UI layout inspection start automatically:

```kotlin
dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:0.1.3")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")
}
```

*(Want to pull the latest bleeding-edge `develop` build directly from GitHub via JitPack instead? Add `maven("https://jitpack.io")` to `repositories` in `settings.gradle.kts`, then use `com.github.XueHua-s.DroidXRay:droidxray:develop-SNAPSHOT` and `com.github.XueHua-s.DroidXRay:droidxray-noop:develop-SNAPSHOT`.)*

Want **OkHttp network capture & live API mocking** too? Add one interceptor line to your `OkHttpClient` (it becomes a no-op in Release builds):

```kotlin
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()
```

### Step 2: Open in your browser or connect your AI tool

**Option A — Open the visual dashboard in your browser (`http://localhost:18080`):**

```bash
adb logcat -d -s DroidXRay   # Optional: check bound port (default 18080, auto-steps 18081..18099 if busy)
adb forward tcp:18080 tcp:18080
# Then open http://localhost:18080 in any desktop browser
```

**Option B — Connect Claude Code, Cursor, Windsurf, or Codex:**

Use [`droidxray-mcp-bridge` on npm](https://www.npmjs.com/package/droidxray-mcp-bridge) ([CLI docs](./tools/mcp-stdio-bridge), `Node.js >= 22.12`) via `npx` — it **runs `adb forward` automatically** and reconnects seamlessly whenever your app restarts, crashes, or reinstalls:

```bash
claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp
```

For **Cursor**, **Windsurf**, or **Claude Desktop**, paste this into `mcp.json`:

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": ["-y", "droidxray-mcp-bridge", "--url", "http://127.0.0.1:18080/mcp"]
    }
  }
}
```

*(Prefer connecting without `npx` or running Node 18/20? Run `adb forward tcp:18080 tcp:18080` once, then connect directly over HTTP: `claude mcp add --transport http droidxray http://localhost:18080/mcp`, or set `"url": "http://localhost:18080/mcp"` in Cursor's `mcp.json`.)*

**Optional — Install the official [`droidxray-debug` Agent Skill](./skills/droidxray-debug/SKILL.md)** so Claude Code, Cursor, Codex, and Antigravity automatically follow battle-tested playbooks for OkHttp `401` triage + live mocking, post-crash forensics, safe Room/SQLite edits, and Compose UI verification:

```bash
npx skills add XueHua-s/DroidXRay
```

### Step 3 (Optional): DataStore, encrypted DBs & multi-device setup

<details>
<summary><strong>Click to expand: Jetpack DataStore, SQLCipher, custom AI tools &amp; multi-device flags</strong></summary>

If your app uses Jetpack DataStore, encrypted SQLCipher databases, or you want to expose your own debug actions to AI and the browser dashboard (all compile to empty no-ops in Release — see [full Kotlin API](./docs/02-Public-API-and-DX.md)):

```kotlin
DroidXRayDataStore.register("user_prefs", context.userPreferencesDataStore)        // Jetpack Preferences DataStore
DroidXRaySqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase) // Encrypted or in-memory Room DB
DroidXRay.configure { allowLanAccess = false; redactHeaders("X-Api-Key"); redactJsonKeys("secret") }
DroidXRay.registerCustomTool("app_switch_env", "Switch staging/prod env") { """{"ok":true}""" }
// If your AndroidManifest removes androidx.startup.InitializationProvider, call DroidXRay.start(this) in Application.onCreate()
```

Target a specific phone/emulator when multiple devices are plugged in (`--serial`), or connect over Wi-Fi when `allowLanAccess = true` (run `adb logcat -s DroidXRay` to view the bound port and one-time `--token`):

```bash
npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp --serial emulator-5554
npx -y droidxray-mcp-bridge --url http://192.168.1.42:18080/mcp --token <token-from-logcat>
```

</details>

---

## Feature Overview

The browser dashboard (default port `18080`, auto-stepping across `18081..18099` if busy) and your AI coding tool share the exact same live data across **7 visual tabs** and **15 built-in AI tools** ([full tool parameters](./docs/06-Domain-Contracts-Spec.md)):

| Area | Browser Dashboard (`http://localhost:18080`) | AI Tools Exposed via MCP |
| --- | --- | --- |
| **App Overview & Custom Actions** | Check PID, current Activity, memory usage, active modules, and trigger custom app actions | `app_get_overview` + `DroidXRay.registerCustomTool(...)` |
| **Network Traffic & Live Mock** | Inspect request/response headers & formatted JSON; override status codes, bodies, or latency live | `network_list_recent`, `network_get_detail`, `network_upsert_mock_rule`, `network_remove_mock_rules` |
| **Databases (SQLite / Room)** | Auto-discover DBs (`databases/`, `files/`, `app_flutter/`), inspect schemas, run queries, edit rows inline & **1-click export `.db` files** | `db_inspect_schema`, `db_execute_query`, `db_execute_mutation` |
| **Key-Value (`SP` / DataStore / MMKV)** | Search, add, and edit `SharedPreferences`, **DataStore**, and **Tencent MMKV** in one place | `kv_list_stores_and_keys`, `kv_mutate_entry` |
| **App Sandbox Files** | Browse app-private folders (`filesDir` / `cacheDir`) with drag-and-drop upload, download & preview | `fs_list_or_read`, `fs_write_or_delete` |
| **Live Screen, UI Layout & Actions** | Stream the phone's live screen (Android 8.0+) with interactive `View`, **Compose**, and **Flutter** layout boxes | `ui_dump_hierarchy`, `ui_perform_action` |
| **App Logs & Crash Records** | Clean logs filtered strictly to your app's process, plus saved crash stack traces & failed requests | `logs_query_recent` (`includeLastCrash = true`) |

---

## How Is It Different?

| Tool | AI MCP & Crash Recovery | UI Workbench & Setup | Network & Live Mocking | Databases & Key-Value | Debug Deps & Release Impact |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`DroidXRay`** | **15 built-in MCP tools** (including in-process `ui_perform_action`) + auto `adb forward` & auto-reconnect after crashes; saves crash stack, last 20 logs & 12 failed requests | **Built-in `113 KB` desktop browser workbench** (`http://localhost:18080`, zero desktop install, 8 languages, live screen + View/Compose/Flutter) | Full OkHttp payloads + **live status/body/delay mocking** without rebuilding | Auto SQLite/Room (`databases/`, `files/`, `app_flutter/`) + **SQLCipher** + **1-click `.db` export**; unified `SP` + **DataStore** + **Tencent MMKV** | Only `kotlin-stdlib` + `startup-runtime` (zero Compose/SQLite/HTTP deps); `< 350 KB` Debug AAR, **`< 2 KB` Release DEX** (`+392 B` / `0 B` measured) |
| **External `adb` MCPs** *(e.g. `mobile-mcp`)* | External shell & tap/swipe automation; blind to in-process app internals | No visual inspector; relies on screenshots & `uiautomator` XML | Cannot see in-process HTTP calls | Needs root or fragile shell commands | Zero APK code (great for UI tapping across apps you don't own) |
| **`WormaCeptor`** | Optional MCP hooks; on-device tooling without auto-reconnecting stdio bridge | On-device phone overlay UI directly inside the app (handy away from a laptop, cramped vs desktop browser) | On-device network capture & inspection | On-device storage views; lacks DroidXRay's unified MMKV + 1-click `.db` export combo | Pulls in-app overlay UI toolkit dependencies into Debug builds |
| **`Android-Debug-Database`** | No MCP; no crash forensics | Zero-install browser viewer (unmaintained 6+ yrs) | No | Unencrypted SQLite & `SharedPreferences` only (no DataStore/MMKV/SQLCipher) | Lightweight, outdated Gradle/AndroidX compatibility |
| **`Chucker`** | No MCP; partial HTTP log history | In-app notification & Activity viewer on the phone | View-only OkHttp capture (no live mocking) | No database, KV, file, or UI inspection | Lightweight, clean `no-op` Release stub |
| **`Flipper`** | No native MCP; drops on crash | Heavy desktop Electron app to install & maintain | View-only plugin (no zero-rebuild mocking) | Plugin-based; no unified DataStore + Tencent MMKV + MCP | Heavy native C++ / `SoLoader` setup & dependency friction |
| **Android Studio Inspectors** | No MCP (manual IDE GUI only); drops on crash | Full Android Studio IDE required; heavy Layout Inspector | View-only; mocking requires code edits & rebuild | Database Inspector (requires open IDE); no Tencent MMKV | Zero APK code, heavy developer-machine footprint |

*See also: [Detailed Alternatives Comparison](https://droidxray.pages.dev/alternatives/) · [Cross-Platform Guide (RN / Expo / Flutter / KMP)](./docs/cross-platform.md) · [Verified Footprint & Release Benchmarks](./docs/benchmarks.md).*

---

## Is It Safe for My App & Release Builds?

- **Near-zero impact on Release APKs (`< 2 KB`, verified `+392 B` / `0 B`)** — `droidxray-noop` is an empty stub with zero sockets, reflection, file I/O, background threads, or extra permissions; CI verifies binary API parity and `< 2 KB` Release DEX delta on every build ([verified benchmarks](./docs/benchmarks.md) · [verification matrix](./docs/07-Golden-Verification.md)).
- **No dependency conflicts with your app** — The Debug library is `345 KB` (`353,370 B`, `<= 350 KB` cap, Android 6.0 / `API 23`+) and depends only on `kotlin-stdlib` and AndroidX `startup-runtime` — zero Compose, SQLite, Ktor, Netty, or Gson transitive dependencies to clash with your build.
- **USB-local by default** — Listens only on `127.0.0.1` and blocks cross-site browser requests by default, so nobody else on your Wi-Fi can reach it unless you explicitly turn on `allowLanAccess = true` (which requires a random one-time pairing token; see [SECURITY.md](./SECURITY.md)).
- **Automatic password & token masking** — Sensitive headers and fields (`Authorization`, `Cookie`, `password`, `access_token`, `refresh_token`, plus any custom keys you add) are masked before entering memory or crash logs.
- **Won't lag your UI or blow up memory** — Targets `< 3 ms` cold startup on the main thread, caps network history at `4 MB`, and automatically paginates AI tool responses at `32 KB` so large payloads never flood your AI context window.

---

## Frequently Asked Questions

### What is the best Android MCP server for Claude Code, Cursor, or Codex?

It depends on whether you want **cross-app OS automation** or **inside-the-app inspection & interaction**. External `adb` MCPs (like `mobile-mcp`) tap buttons across any app or OS permission dialog from outside the process, while **DroidXRay** runs inside your Debug process so Claude Code, Cursor, Windsurf, and Codex can directly inspect failed OkHttp `401/500` JSON payloads, inject live API mocks without rebuilding, query/edit Room/SQLite/SQLCipher tables (`databases/`, `files/`, `app_flutter/`) and `SharedPreferences`/DataStore/Tencent MMKV keys, inspect fused `View` + Jetpack Compose + **Flutter** semantics, perform in-process UI actions (`ui_perform_action`), and read saved post-crash snapshots. Pair DroidXRay with external `adb` when you also need to handle OS system dialogs or multi-app flows.

### Can DroidXRay replace Android-Debug-Database, Flipper, Chucker, and Stetho?

Yes — for everyday local debugging, DroidXRay replaces all four with a single `< 350 KB` Debug dependency and a built-in `113 KB` desktop browser workbench (`http://localhost:18080`, zero desktop install): it picks up where unmaintained **Android-Debug-Database** and **Stetho** left off (adding Room, SQLCipher, Jetpack DataStore, Tencent MMKV, sandbox files, and 1-click `.db` export), avoids **Flipper's** heavy desktop client and C++/`SoLoader` dependency headaches, and goes beyond view-only **Chucker** by adding live OkHttp response mocking and 15 native MCP tools for AI assistants.

### How does DroidXRay compare to on-device overlay toolkits like WormaCeptor?

On-device overlay toolkits like **WormaCeptor** are great when you want to inspect logs or network calls directly on the phone screen away from a computer. **DroidXRay** takes a different trade-off built for laptop + AI workflows: it renders a full desktop browser workbench (no cramped phone overlay, no Compose/Material UI libraries pulled into your Debug build — only `kotlin-stdlib` and `startup-runtime`), adds unified `SharedPreferences` + DataStore + Tencent MMKV + SQLCipher + 1-click `.db` export, supports zero-rebuild OkHttp mocking, and ships `droidxray-mcp-bridge` so AI sessions automatically reconnect after crashes with preserved crash clues.

### Does DroidXRay work with React Native, Expo, Flutter, and Kotlin Multiplatform (KMP)?

Yes. Local SQLite (`AsyncStorage` `RKStorage`, `expo-sqlite` under `files/SQLite/`, `WatermelonDB`, `sqflite`, `drift` under `app_flutter/`, `SQLDelight`, `Room KMP`), `SharedPreferences`/MMKV, sandbox files, app logs, live device screen streaming, **Flutter Semantics** (`ui_dump_hierarchy`), and in-process **`ui_perform_action`** work out of the box across all of them. Add 4 lines to `OkHttpClientProvider` in **React Native / Expo** (or 1 line to Ktor's `OkHttp` engine in **KMP**) to capture and live-mock all API calls; **Flutter** apps map both `profile` and `release` to `droidxray-noop` (pure-Flutter Dart `http`/`dio` bypasses Java `OkHttp`, so `network_*` reports `UNAVAILABLE` and live Riverpod/Bloc/Dio state can be exposed via a 15-line `MethodChannel` custom tool). See the [**60-Second Cross-Platform Setup Guide**](./docs/cross-platform.md).

### Will DroidXRay bloat my Release APK or cause dependency conflicts?

No. In Release builds, `releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")` strips away every socket, thread, manifest entry, and internal class — CI measures **`+392 B` DEX** on `:sample-app` and **`0 B` DEX** on `:sample-barebone` after R8 (hard limit `< 2 KB`; see [verified benchmarks](./docs/benchmarks.md)). In Debug builds, every optional integration (OkHttp, Room/SQLite, DataStore, MMKV, Compose) is `compileOnly` behind a class-presence gate, so missing libraries never cause `NoClassDefFoundError` or version clashes.

### What happens when my Android app crashes or restarts mid-session?

When connected through `npx -y droidxray-mcp-bridge`, the bridge automatically refreshes `adb forward` and replays the MCP `initialize` handshake against the new Android PID so Claude Code or Cursor never loses its connection. Calling `logs_query_recent(includeLastCrash = true)` on the restarted app immediately returns the saved fatal stack trace, last 20 single-PID app logs, and last 12 pre-masked failed HTTP requests.

---

## Roadmap & Contributing

Vote with **👍** on [GitHub Issues](https://github.com/XueHua-s/DroidXRay/issues) for what you want next, pick up a [`good first issue`](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue), or share feedback in [GitHub Discussions](https://github.com/XueHua-s/DroidXRay/discussions):

- [x] **Turnkey AI Debugging Skill Pack ([`droidxray-debug`](./skills/droidxray-debug/SKILL.md))** — Installable via `npx skills add XueHua-s/DroidXRay` with step-by-step workflows for auth `401` triage, live mocking, crash forensics, Room/SQLite, and Compose UI checks.
- [ ] **Compose Recomposition Highlights** — Visually highlight frequently recomposing Compose components on the live screen.
- [ ] **Proto DataStore & GraphQL / Protobuf Viewers** — Decode binary payloads into readable structured views.
- [ ] **Multi-Process & WebView Inspection** — Inspect `:remote` child processes and embedded WebView console errors & storage.

**Build and run all checks from source** (`JDK 21`, `Android SDK 35`, `Node.js >= 22.12.0`, `pnpm 10+`):

```bash
pnpm install --frozen-lockfile && pnpm check && ./gradlew check verifyReleaseZeroFootprint verifyMavenPomPurity
```

- **More docs:** [Live Demo](https://droidxray.pages.dev/demo/) · [Docs Site](https://droidxray.pages.dev/) · [Verified Benchmarks](./docs/benchmarks.md) · [Cross-Platform Guide (RN / Expo / Flutter / KMP)](./docs/cross-platform.md) · [Agent Skill (`droidxray-debug`)](./skills/droidxray-debug/SKILL.md) · [Architecture & Specs (`docs/01`–`08`)](./docs/README.md) · [AGENTS.md](./AGENTS.md) · [Contributing](./CONTRIBUTING.md) · [Release Guide](./docs/releasing.md) · [Security Policy](./SECURITY.md) · [Changelog](./CHANGELOG.md) · [Code of Conduct](./CODE_OF_CONDUCT.md) · [Third-Party Notices](./THIRD_PARTY_NOTICES.md) · [llms.txt](./llms.txt) ([Web](https://droidxray.pages.dev/llms.txt)) · [llms-full.txt](./llms-full.txt) · [Demo Catalog JSON](https://droidxray.pages.dev/demo/catalog.json) · [Glama MCP](https://glama.ai/mcp/servers/XueHua-s/DroidXRay) · [Glama MCP Inspector](https://glama.ai/mcp/inspector)

## License

Licensed under Apache License 2.0. See [LICENSE](./LICENSE) and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
