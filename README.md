<div align="center">

<img src="./docs/assets/icon.svg" width="112" height="112" alt="DroidXRay logo">

# DroidXRay

<p><strong>Let Claude Code, Cursor, and your browser directly inspect and debug any running Android app.</strong></p>

<p>No more guessing bugs from slow screenshots and noisy system logs. Add one line to your Debug build to inspect failed API calls, mock responses without rebuilding, view and edit local databases &amp; storage, and see the live phone screen &amp; UI layout — no root, near-zero Release size.</p>

<p><a href="#what-can-it-do">What Can It Do</a> · <strong><a href="#30-second-quickstart">30-Second Quickstart</a></strong> · <a href="./docs/cross-platform.md">React Native / Flutter / KMP</a> · <a href="https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray">Maven Central</a> · <a href="https://www.npmjs.com/package/droidxray-mcp-bridge">npm package</a> · <a href="https://github.com/XueHua-s/DroidXRay/releases">Releases</a> · <a href="#feature-overview">Feature Overview</a> · <a href="#how-is-it-different">Comparison</a> · <a href="#is-it-safe-for-my-app--release-builds">Safety &amp; Release Size</a> · <a href="./docs/README.md">Architecture Docs</a> · <a href="./docs/releasing.md">Release Guide</a> · <a href="https://github.com/XueHua-s/DroidXRay/discussions">Discussions</a></p>

<p><a href="./README.zh-CN.md">简体中文</a> · <a href="./README.md">English</a></p>

[![Maven Central](https://img.shields.io/maven-central/v/io.github.xuehua-s/droidxray?style=flat-square&color=2563EB&label=Maven%20Central)](https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray)
[![npm version](https://img.shields.io/npm/v/droidxray-mcp-bridge?style=flat-square&logo=npm)](https://www.npmjs.com/package/droidxray-mcp-bridge)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](./LICENSE)
[![Android API 23+](https://img.shields.io/badge/Android_API-23%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/01-PRD-and-Scope.md)
[![Release DEX Size](https://img.shields.io/badge/Release_DEX-%3C_2_KB-10B981?style=flat-square)](./docs/07-Golden-Verification.md)
[![Built-in Web UI](https://img.shields.io/badge/Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](./web-console)
[![MCP Ready](https://img.shields.io/badge/MCP-Claude_%2F_Cursor-6366F1?style=flat-square)](./docs/06-Domain-Contracts-Spec.md)
[![Good first issues](https://img.shields.io/github/issues/XueHua-s/DroidXRay/good%20first%20issue?style=flat-square&label=good%20first%20issues&color=7c3aed)](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)

<br>

<img src="./docs/assets/demo.gif" width="880" alt="DroidXRay running on a real USB Android phone: live phone screen & UI layout inspector, OkHttp 401/500 API payloads & live mocking, SQLite table viewer/editor, and SP/DataStore/MMKV key-value editor">

</div>

---

## What Can It Do?

When building web apps, AI coding assistants can look straight at browser DevTools to check failed API calls, local storage, and DOM elements. On Android, AI tools can't see inside your app — so they end up taking slow screenshots and digging through thousands of noisy system logs to guess what went wrong. **DroidXRay puts a lightweight debug hub directly inside your Debug app:**

- **Let AI inspect what's actually happening inside your app** — Claude Code, Cursor, and Codex can directly read failed OkHttp `401/500` responses, query and edit local databases (Room / SQLite) and key-value storage (`SharedPreferences`, DataStore, Tencent MMKV), read/write app files, and inspect the live `View` + **Jetpack Compose** UI tree.
- **Open a full visual debug dashboard in your desktop browser** — No desktop app to install. Open `http://localhost:18080` to browse network traffic, edit database rows like a spreadsheet, and inspect your phone's live screen with interactive UI bounds (`8` UI languages plus Light and Dark themes built in).
- **Mock API responses without rebuilding & keep crash clues after a crash** — Change any endpoint's status code, JSON body, or delay live without waiting for Gradle to recompile; if your app crashes, the fatal stack trace, last 20 app logs, and last 12 failed API calls are saved automatically so you or your AI assistant can still read them.
- **Drop-in safe, with zero bloat in your Release APK** — Zero third-party networking or JSON library conflicts in Debug, missing optional SDKs (like MMKV or Compose) never crash your app, and the `droidxray-noop` Release stub adds less than `2 KB` after R8.

> **A real everyday example:** You tap **Login** on your phone and nothing happens. You tell Claude Code: *"Just tapped Login and nothing happened — check DroidXRay and fix it."*
> - **Finds the cause in a second:** Claude checks recent API calls and local storage, immediately seeing that `/api/v1/profile` returned `401` (expired token) and `refresh_token` in MMKV is empty.
> - **Tests the fix without waiting for a rebuild:** While fixing the token-refresh bug in Kotlin, Claude injects a temporary `200 OK` mock response on the device so you can test the recovery screen right away.

---

## 30-Second Quickstart

> **Building with React Native, Expo, Flutter, Kotlin Multiplatform (KMP), or Capacitor?** Jump to the [**60-Second Cross-Platform Android Setup Guide →**](./docs/cross-platform.md).
> Local SQLite databases (`AsyncStorage` / `sqflite` / `SQLDelight`), `SharedPreferences` / MMKV, sandbox files, app logs, and the live phone screen work out of the box — plus 4 lines capture & live-mock all React Native `fetch`/`axios` calls (or 1 line for KMP `Ktor`).

### Step 1: Add two lines to `app/build.gradle.kts`

Requires **Android 6.0+ (`API 23+`)** and **Kotlin `2.0+`**. **No initialization code needed** — install and launch your Debug build, and database browsing, SP/MMKV storage, app files, app logs, and live screen + UI layout inspection start automatically:

```kotlin
dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:0.1.0")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.0")
}
```

*(Want to pull the latest `main` build directly from GitHub via JitPack instead? Add `maven("https://jitpack.io")` to `repositories` in `settings.gradle.kts`, then use `com.github.XueHua-s.DroidXRay:droidxray:main-SNAPSHOT` and `com.github.XueHua-s.DroidXRay:droidxray-noop:main-SNAPSHOT`.)*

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

The browser dashboard (default port `18080`, auto-stepping across `18081..18099` if busy) and your AI coding tool share the exact same live data across **7 visual tabs** and **14 built-in AI tools** ([full tool parameters](./docs/06-Domain-Contracts-Spec.md)):

| Area | Browser Dashboard (`http://localhost:18080`) | AI Tools Exposed via MCP |
| --- | --- | --- |
| **App Overview & Custom Actions** | Check PID, current Activity, memory usage, active modules, and trigger custom app actions | `app_get_overview` + `DroidXRay.registerCustomTool(...)` |
| **Network Traffic & Live Mock** | Inspect request/response headers & formatted JSON; override status codes, bodies, or latency live | `network_list_recent`, `network_get_detail`, `network_upsert_mock_rule`, `network_remove_mock_rules` |
| **Databases (SQLite / Room)** | Auto-discover DBs, inspect schemas, run queries, edit rows inline & **1-click export `.db` files** | `db_inspect_schema`, `db_execute_query`, `db_execute_mutation` |
| **Key-Value (`SP` / DataStore / MMKV)** | Search, add, and edit `SharedPreferences`, **DataStore**, and **Tencent MMKV** in one place | `kv_list_stores_and_keys`, `kv_mutate_entry` |
| **App Sandbox Files** | Browse app-private folders (`filesDir` / `cacheDir`) with drag-and-drop upload, download & preview | `fs_list_or_read`, `fs_write_or_delete` |
| **Live Screen & UI Layout** | Stream the phone's live screen (Android 8.0+) with interactive `View` and **Compose** layout boxes | `ui_dump_hierarchy` |
| **App Logs & Crash Records** | Clean logs filtered strictly to your app's process, plus saved crash stack traces & failed requests | `logs_query_recent` (`includeLastCrash = true`) |

---

## How Is It Different?

| Feature | `DroidXRay` | Plain `adb` Scripts / External MCPs | `Android-Debug-Database` | Android Studio Inspectors |
| --- | --- | --- | --- | --- |
| **Works with Claude Code / Cursor** | Built-in MCP + auto `adb forward` & auto-reconnect after crashes | Slow screenshots & shell commands only; blind to app internals | No | No (manual IDE GUI only) |
| **API Payloads & Live Mocking** | Full headers/JSON bodies + live status/body/delay mocks (no rebuild) | Cannot see in-process HTTP calls | No | View-only; mocking requires code edits & rebuild |
| **Database Editing & `.db` Export** | Auto-discovery + encrypted DB support + 1-click `.db` download | Needs root or fragile shell pipes | Unencrypted SQLite only (unmaintained 6+ yrs) | Requires keeping heavy Android Studio open |
| **Key-Value Storage** | `SharedPreferences` + `DataStore` + **Tencent MMKV** in one view | No | `SharedPreferences` only | No Tencent MMKV support |
| **Live Screen & Compose Layout** | Live phone screen + `View` & **Compose** hierarchy right in browser | Slow `uiautomator` XML dumps; misses Compose details | No | Layout Inspector is heavy and slow to attach |
| **Post-Crash Clues** | Saves crash stack trace, last 20 app logs & last 12 failed API calls | Buried in thousands of system-wide Logcat lines | No | Connection drops as soon as the app dies |

---

## Is It Safe for My App & Release Builds?

- **Near-zero impact on Release APKs (`< 2 KB`)** — `droidxray-noop` is an empty stub with zero sockets, reflection, file I/O, background threads, or extra permissions; CI verifies binary API parity and `< 2 KB` Release size on every build ([verification details](./docs/07-Golden-Verification.md)).
- **No dependency conflicts with your app** — The Debug library is under `350 KB` (supports Android 6.0 / `API 23`+) and depends only on Kotlin's standard library and AndroidX `App Startup` — no Ktor, Netty, or Gson to clash with your dependencies.
- **USB-local by default** — Listens only on `127.0.0.1` and blocks cross-site browser requests by default, so nobody else on your Wi-Fi can reach it unless you explicitly turn on `allowLanAccess = true` (which requires a random one-time pairing token; see [SECURITY.md](./SECURITY.md)).
- **Automatic password & token masking** — Sensitive headers and fields (`Authorization`, `Cookie`, `password`, `access_token`, `refresh_token`, plus any custom keys you add) are masked before entering memory or crash logs.
- **Won't lag your UI or blow up memory** — Adds `< 3 ms` to cold startup on the main thread, caps network history at `4 MB`, and automatically paginates AI tool responses at `32 KB` so large payloads never flood your AI context window.

---

## Roadmap & Contributing

Vote with **👍** on [GitHub Issues](https://github.com/XueHua-s/DroidXRay/issues) for what you want next, pick up a [`good first issue`](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue), or share feedback in [GitHub Discussions](https://github.com/XueHua-s/DroidXRay/discussions):

- [ ] **Compose Recomposition Highlights** — Visually highlight frequently recomposing Compose components on the live screen.
- [ ] **Proto DataStore & GraphQL / Protobuf Viewers** — Decode binary payloads into readable structured views.
- [ ] **Multi-Process & WebView Inspection** — Inspect `:remote` child processes and embedded WebView console errors & storage.
- [ ] **Turnkey AI Debugging Skill Pack (`droidxray-debug`)** — Prebuilt workflows for auth debugging, crash triage, and API mocking.

**Build and run all checks from source** (`JDK 21`, `Android SDK 35`, `Node.js >= 22.12.0`, `pnpm 10+`):

```bash
pnpm install --frozen-lockfile && pnpm check && ./gradlew check verifyReleaseZeroFootprint verifyMavenPomPurity
```

- **More docs:** [Cross-Platform Guide (RN / Expo / Flutter / KMP)](./docs/cross-platform.md) · [Architecture & Specs (`docs/01`–`08`)](./docs/README.md) · [AGENTS.md](./AGENTS.md) · [Contributing](./CONTRIBUTING.md) · [Release Guide](./docs/releasing.md) · [Security Policy](./SECURITY.md) · [Changelog](./CHANGELOG.md) · [Code of Conduct](./CODE_OF_CONDUCT.md) · [Third-Party Notices](./THIRD_PARTY_NOTICES.md) · [llms.txt](./llms.txt) · [llms-full.txt](./llms-full.txt) · [Glama MCP](https://glama.ai/mcp/servers/XueHua-s/DroidXRay) · [Glama MCP Inspector](https://glama.ai/mcp/inspector)

## License

Licensed under Apache License 2.0. See [LICENSE](./LICENSE) and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
