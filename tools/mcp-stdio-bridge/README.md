<div align="center">

<img src="https://raw.githubusercontent.com/XueHua-s/DroidXRay/main/docs/assets/icon.svg" width="96" height="96" alt="DroidXRay logo">

# `droidxray-mcp-bridge`

**Give Claude Code, Cursor, Windsurf, Codex, and Claude Desktop direct X-ray vision inside any running Android app — zero root, zero npm runtime deps, `< 2 KB` Release APK impact.**

[![npm version](https://img.shields.io/npm/v/droidxray-mcp-bridge?style=flat-square&logo=npm)](https://www.npmjs.com/package/droidxray-mcp-bridge)
[![Maven Central](https://img.shields.io/maven-central/v/io.github.xuehua-s/droidxray?style=flat-square&color=2563EB&label=Maven%20Central)](https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray)
[![Release DEX](https://img.shields.io/badge/Release_DEX-%3C_2_KB-10B981?style=flat-square)](https://xuehua-s.github.io/DroidXRay/)
[![Built-in Web UI](https://img.shields.io/badge/Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](https://xuehua-s.github.io/DroidXRay/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](https://github.com/XueHua-s/DroidXRay/blob/main/LICENSE)

[Docs & Guides](https://xuehua-s.github.io/DroidXRay/) · [GitHub](https://github.com/XueHua-s/DroidXRay) · [Maven Central](https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray) · [Cross-Platform (RN / Flutter / KMP)](https://github.com/XueHua-s/DroidXRay/blob/main/docs/cross-platform.md) · [`llms.txt`](https://xuehua-s.github.io/DroidXRay/llms.txt)

<br>

<img src="https://raw.githubusercontent.com/XueHua-s/DroidXRay/main/docs/assets/demo.gif" width="840" alt="DroidXRay running on a real USB Android phone: live phone screen and Compose UI layout inspector, OkHttp 401/500 payloads and live API mocking, SQLite table editor, and SharedPreferences/DataStore/MMKV key-value inspector">

</div>

---

## Why `droidxray-mcp-bridge`?

**[DroidXRay](https://xuehua-s.github.io/DroidXRay/)** embeds an in-process MCP Streamable HTTP server (`POST`/`GET`/`DELETE /mcp`) and a built-in `113 KB` single-file browser dashboard (`http://localhost:18080`) directly inside your Android Debug app.

`droidxray-mcp-bridge` (~23 KB single-file ESM CLI using only `node:*` built-ins, `Node.js >= 22.12.0`, zero runtime npm dependencies) connects any `stdio` MCP client to that running Android process with:

1. **Zero-clone `npx` setup** for Claude Code, Cursor, Windsurf, OpenAI Codex, and Claude Desktop.
2. **Automatic USB `adb forward` management** on loopback URLs (`127.0.0.1` / `localhost`), including multi-device targeting via `--serial`.
3. **Crash-surviving session recovery**: when your debugged Android app crashes, restarts, or reinstalls, the bridge transparently refreshes `adb forward`, replays the MCP `initialize` handshake against the new Android PID, and keeps your AI debugging session unbroken — while DroidXRay serves the saved crash stack trace, last 20 app logs, and last 12 failed API calls.

---

## 30-Second Setup

### Step 1: Add DroidXRay to your Android app (`app/build.gradle.kts`)

Requires **Android 6.0+ (`API 23+`)** and **Kotlin `2.0+`**. No manual initialization code is needed (auto-starts asynchronously after the first frame via AndroidX `App Startup`, `< 3 ms` main-thread impact):

```kotlin
dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:0.1.0")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.0")
}
```

Enable **OkHttp capture & live API mocking** (status code, JSON body, or latency overrides without rebuilding) by adding one interceptor line (`droidxray-noop` turns it into a pass-through in Release builds):

```kotlin
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()
```

### Step 2: Connect your AI coding agent

#### Claude Code

```bash
claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp
```

#### Cursor / Windsurf / Claude Desktop (`mcp.json`)

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": [
        "-y",
        "droidxray-mcp-bridge",
        "--url",
        "http://127.0.0.1:18080/mcp"
      ]
    }
  }
}
```

#### OpenAI Codex CLI (`~/.codex/config.toml`)

```bash
codex mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp
```

```toml
[mcp_servers.droidxray]
command = "npx"
args = ["-y", "droidxray-mcp-bridge", "--url", "http://127.0.0.1:18080/mcp"]
```

*(Prefer direct HTTP without `npx`? Run `adb forward tcp:18080 tcp:18080` and connect your MCP client to `http://localhost:18080/mcp`.)*

### Step 3 (Optional): Open the Built-in Browser Dashboard (`http://localhost:18080`)

No desktop Electron app to install — DroidXRay serves a `113 KB` gzipped single-file Web Inspector directly from your phone on the exact same port:

```bash
adb forward tcp:18080 tcp:18080
# Open http://localhost:18080 in Chrome, Safari, Edge, or Firefox
```

---

## 14 Built-in MCP Tools & 7 Browser Dashboard Tabs

Your AI assistant and the browser dashboard share live in-process data across **7 visual tabs** and **14 structured MCP tools** (every MCP response is guarded at `<= 32 KB` with pagination cursors — see [full tool schemas](https://github.com/XueHua-s/DroidXRay/blob/main/docs/06-Domain-Contracts-Spec.md)):

| Tab / Domain | Built-in Browser Dashboard (`http://localhost:18080`) | MCP Tools (`14` built-in + custom tools) |
| :--- | :--- | :--- |
| **1. Overview & Actions** | PID, foreground Activity, heap usage, probe health & custom actions | `app_get_overview` (+ `DroidXRay.registerCustomTool(...)`) |
| **2. Network & Live Mock** | Live SSE OkHttp waterfall, headers/JSON & no-rebuild mock rules | `network_list_recent`, `network_get_detail`, `network_upsert_mock_rule`, `network_remove_mock_rules` |
| **3. Databases (SQLite/Room)** | Auto-discovered DBs, SQLCipher support, SQL editor & 1-click `.db` export | `db_inspect_schema`, `db_execute_query`, `db_execute_mutation` |
| **4. Key-Value Storage** | Search & live-edit `SharedPreferences`, Jetpack `DataStore` & Tencent `MMKV` | `kv_list_stores_and_keys`, `kv_mutate_entry` |
| **5. Sandbox Files** | Browse `filesDir` / `cacheDir`, upload/download & text/hex preview | `fs_list_or_read`, `fs_write_or_delete` |
| **6. Live Screen & UI Tree** | Real-time phone screen with fused `View` & **Jetpack Compose** bounds | `ui_dump_hierarchy` |
| **7. Logs & Crash Clues** | Single-PID app logs + persisted fatal stack trace & last 12 failed requests | `logs_query_recent` (`includeLastCrash = true`) |

---

## Cross-Platform Android Support (React Native, Expo, Flutter, KMP & Capacitor)

Even in cross-platform apps, the Android target runs a standard Android process. Drop `droidxray` / `droidxray-noop` into `android/app/build.gradle(.kts)` — see the full **[Cross-Platform Android Setup Guide](https://github.com/XueHua-s/DroidXRay/blob/main/docs/cross-platform.md)**:

- **React Native (`0.73+` / Fabric) & Expo**: Auto-discovers `AsyncStorage` (`RKStorage`), `WatermelonDB` / `quick-sqlite` / `op-sqlite`, `testID` layout nodes, and `ReactNativeJS` logs; a **4-line `OkHttpClientProvider` hook** captures and live-mocks all JS `fetch` / `axios` / `XHR` requests (plus a ready-to-paste Managed Expo Config Plugin).
- **Flutter (`3.22+`)**: Map `debugImplementation` to `droidxray` and both `profileImplementation` + `releaseImplementation` to `droidxray-noop`; auto-discovers `sqflite` (`drift` with `getDatabasesPath()`), `FlutterSharedPreferences`, `mmkv`, `path_provider` sandbox files, and `PixelCopy` live screen streaming (with a 15-line `MethodChannel` recipe to bridge Dart/Riverpod/Dio state to MCP).
- **Kotlin Multiplatform (KMP) & Compose Multiplatform**: 1-line Ktor `OkHttp` engine interceptor captures & live-mocks shared `commonMain` calls, alongside 100% native Compose Multiplatform `ui_dump_hierarchy`, Room KMP, and SQLDelight.
- **Capacitor / Hybrid WebView**: Works in pure-Java `android/app/build.gradle` with auto-discovered `@capacitor/preferences`, `@capacitor-community/sqlite`, `@capacitor/filesystem`, and live WebView screen streaming.

---

## How DroidXRay Compares

| Capability | `DroidXRay` | External `adb` MCPs | `Android-Debug-Database` | `Chucker` | `Flipper` | `WormaCeptor` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **MCP for Claude Code / Cursor / Codex** | **14 in-process tools** + auto `adb forward` & crash reconnect | External shell / UI taps & screenshots only (complementary) | No | No | No | MCP / on-device toolkit focus |
| **Desktop Web Workbench** | **Built-in `113 KB` browser dashboard** (`localhost:18080`, zero desktop install) | None | Legacy browser table viewer (unmaintained 6+ yrs) | On-phone notification UI only | Heavy Electron desktop app + C++/SoLoader | On-phone overlay UI (no built-in desktop browser workbench) |
| **OkHttp Capture & Live Mocking** | Full payloads + **live status/body/delay mocks (no rebuild)** | Cannot see in-process HTTP | No | View-only on device | View-only plugin | Network capture on device |
| **Storage (`SQLite` / `SQLCipher` / `KV`)** | **Room/SQLite + SQLCipher + 1-click `.db` export**; unified **SP + DataStore + Tencent MMKV** | Needs root or fragile shell pipes | Unencrypted SQLite + SP only | No | Plugin setup; no unified DataStore+MMKV MCP | On-device DB/prefs tools |
| **Dependency Footprint & Release Impact** | **Zero Compose/SQLite/JSON transitive deps** (`kotlin-stdlib` + `startup-runtime` only); **`< 2 KB` Release DEX** | External host process | Legacy debug dep | Light runtime + no-op variant | Heavy desktop + native `.so` conflicts | Pulls Compose/SQLite UI toolkit deps into Debug |

> **When to combine tools:** External `adb` MCP servers (like UI-tapping wrappers) automate gestures from outside the OS, while DroidXRay gives AI in-process X-ray vision into HTTP payloads, local databases, MMKV/DataStore, Compose semantics, and crash forensics.

---

## Multi-Device USB & LAN Bearer Auth Examples

Target a specific USB device or emulator when multiple devices are attached:

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": [
        "-y",
        "droidxray-mcp-bridge",
        "--url",
        "http://127.0.0.1:18080/mcp",
        "--serial",
        "emulator-5554"
      ]
    }
  }
}
```

Connect over Wi-Fi / LAN when `DroidXRay.configure { allowLanAccess = true }` is enabled (`adb forward` is automatically skipped for non-loopback hosts; run `adb logcat -s DroidXRay` to inspect the active bound port `18080..18099` and copy the ephemeral LAN Bearer token):

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": [
        "-y",
        "droidxray-mcp-bridge",
        "--url",
        "http://192.168.1.42:18080/mcp"
      ],
      "env": {
        "DROIDXRAY_TOKEN": "<lan-bearer-token-from-logcat>"
      }
    }
  }
}
```

---

## CLI Options & Environment Variables

CLI flags take precedence over environment variables (`CLI flags > env > defaults`):

| Flag | Environment Variable | Default | Description |
| :--- | :--- | :--- | :--- |
| `--url <url>` | `DROIDXRAY_URL` | `http://127.0.0.1:18080/mcp` | DroidXRay MCP Streamable HTTP endpoint (`http:` or `https:`; check `adb logcat -s DroidXRay` if port `18080` auto-stepped to `18081..18099`). |
| `--serial <serial>` | `ANDROID_SERIAL` | *(auto)* | Android device serial passed to `adb -s <serial>` when forwarding ports. |
| `--token <token>` | `DROIDXRAY_TOKEN` | *(none)* | Optional `Authorization: Bearer <token>` header for non-loopback LAN sessions. |
| `--no-adb` | `DROIDXRAY_NO_ADB=1` | `false` | Disable automatic `adb forward tcp:<port> tcp:<port>` on loopback targets. |
| `--retry-window-ms <ms>` | `DROIDXRAY_RETRY_WINDOW_MS` | `8000` | Reconnect and `adb forward` retry window in milliseconds (`0` disables retries). |
| `--adb-bin <path>` | `DROIDXRAY_ADB_BIN` | `adb` | Path to the `adb` executable. |
| `-h`, `--help` | — | — | Print usage information and exit. |
| `-v`, `--version` | — | — | Print bridge version and exit. |

---

## Requirements

- **Node.js**: `>= 22.12.0` (zero runtime npm dependencies)
- **Android Platform Tools**: `adb` on `PATH` (or via `--adb-bin`) unless `--no-adb` or a non-loopback LAN `--url` is used
- **Android App**: Debug build (`Android 6.0+` / `API 23+`, `Kotlin 2.0+`) embedding `debugImplementation("io.github.xuehua-s:droidxray:0.1.0")`

## Links & License

- **Documentation & Guides**: [https://xuehua-s.github.io/DroidXRay/](https://xuehua-s.github.io/DroidXRay/)
- **AI / LLM Index**: [https://xuehua-s.github.io/DroidXRay/llms.txt](https://xuehua-s.github.io/DroidXRay/llms.txt)
- **GitHub Repository**: [https://github.com/XueHua-s/DroidXRay](https://github.com/XueHua-s/DroidXRay)
- **Maven Central (`droidxray` / `droidxray-noop`)**: [https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray](https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray)
- **License**: [Apache-2.0](https://github.com/XueHua-s/DroidXRay/blob/main/LICENSE)
