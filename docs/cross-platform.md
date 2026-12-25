# Debugging React Native, Expo, Flutter, KMP & Capacitor Apps on Android

<p><strong>English</strong> · <a href="./cross-platform.zh-CN.md">简体中文</a> · <a href="../README.md">← Back to Main README</a></p>

<p><a href="#at-a-glance-capability-matrix">Capability Matrix</a> · <a href="#1-react-native--expo">React Native &amp; Expo</a> · <a href="#2-flutter">Flutter</a> · <a href="#3-kotlin-multiplatform-kmp--compose-multiplatform">Kotlin Multiplatform</a> · <a href="#4-capacitor--hybrid-webview">Capacitor &amp; WebView</a> · <a href="#5-connect-your-browser--ai-coding-tool">Connect Browser &amp; AI</a></p>

---

Even if you write TypeScript or Dart all day, your Android app still runs inside a standard Android process — using Android's SQLite files, `SharedPreferences`, MMKV, sandbox folders, `OkHttp`, and screen surface under the hood.

Dropping **DroidXRay** into your `android/` folder gives **Claude Code, Cursor, Windsurf, Codex**, and your desktop browser (`http://localhost:18080`) direct access to what is happening on a real USB phone — with **less than `2 KB` added to your Release build** (`droidxray-noop`).

---

## At-a-Glance Capability Matrix

Here is an honest breakdown of what works automatically vs. what needs a tiny bridge across every major cross-platform stack:

| Capability | Native Android (`View` / Compose) | React Native (`0.73+` / New Arch) & Expo | Flutter (`3.22+`) | Kotlin Multiplatform (KMP / CMP) | Capacitor / Hybrid WebView |
| --- | --- | --- | --- | --- | --- |
| **SQLite Databases & 1-Click `.db` Export** | Auto (`Room` / `SQLite` in `databases/` & `files/`) + `DroidXRaySqlite` | Auto for `AsyncStorage` (`RKStorage`), `WatermelonDB`, `quick-sqlite`, `op-sqlite`, and **`expo-sqlite`** (`files/SQLite/...`) | Auto for **`sqflite`** (`databases/`) & **`drift`** (`app_flutter/...`, `files/...`) | Auto (`Room KMP`, `SQLDelight` `AndroidSqliteDriver`) | Auto (`@capacitor-community/sqlite` → `<name>SQLite.db`) |
| **Key-Value (`SP` / DataStore / MMKV)** | Auto `SP` & `MMKV`; 1-line `DataStore` | Auto `SP`; 1-line init for `react-native-mmkv` v4 *(see v2/v3 note)* | Auto `shared_preferences` (`FlutterSharedPreferences`) & `mmkv` | Auto `multiplatform-settings` (`SP`) & `MMKV`; 1-line `DataStore` | Auto `@capacitor/preferences` (`CapacitorStorage`) |
| **App Sandbox Files (`filesDir` / `cacheDir`)** | Auto | Auto (`expo-file-system`, `react-native-fs`, `expo-sqlite` files) | Auto (`path_provider` Support / Temp / External dirs) | Auto | Auto (`@capacitor/filesystem` Data / Cache / External) |
| **Network Capture & Instant Live Mock** | 1-line `DroidXRayOkHttp.interceptor()` | **4-line `OkHttpClientProvider` hook** captures & mocks **all JS `fetch` / `axios` / `XHR`** | Dart `http`/`dio` uses Dart VM sockets (pure-Flutter apps report `network_*` as `UNAVAILABLE`: `"OkHttp not found on classpath"`); bridge via 15-line `MethodChannel` tool | **1-line Ktor `OkHttp` engine** interceptor captures & mocks all Ktor calls | WebView JS `fetch` uses Chromium stack (not `OkHttp`); native `OkHttp` plugins work |
| **Live Phone Screen, UI Tree & In-Process Actions** | Live screen + merged `View` & `Compose` tree + **`ui_perform_action`** | Live screen + RN Paper/Fabric `View` tree (`testID` → `testTag`) + **`ui_perform_action`** | Live `FlutterSurfaceView` screen + **Flutter Semantics tree** (`framework: "flutter"`) + **`ui_perform_action`** | Live screen + **100% native Compose Multiplatform** tree (`Modifier.testTag`) + **`ui_perform_action`** | Live WebView screen; UI tree sees outer `WebView` container |
| **App Logs, Crash Clues & Custom AI Tools** | Auto + `registerCustomTool` | Auto (JS `console.*` under `ReactNativeJS` + native crashes) + custom tools | Auto (`print` / `debugPrint` + plugin/JNI crashes) + `MethodChannel` custom tools | Auto + `registerCustomTool` | Auto (WebView JS `console.error` via `chromium` tag) + custom tools |

---

## 1. React Native & Expo

Works with **React Native `0.73+`** (both Paper and `0.76+` New Architecture / Fabric) and **Expo Development Builds** (`npx expo prebuild` / `npx expo run:android`).

### Step 1: Quick Kotlin `2.0+` check

DroidXRay is compiled with Kotlin `2.0+`:

- **React Native `0.77+` and Expo SDK `53+`**: Already ship with Kotlin `2.0.21+` out of the box — **no change needed**.
- **React Native `0.73`–`0.76`**: In `android/build.gradle`, bump `kotlinVersion = "2.0.21"` inside `buildscript.ext`.
- **Expo SDK `52`**: Add `android.kotlinVersion=2.0.21` to `android/gradle.properties` (or configure `["expo-build-properties", { "android": { "kotlinVersion": "2.0.21" } }]` in `app.json`).

### Step 2: Add DroidXRay to `android/app/build.gradle`

In `android/app/build.gradle` (Groovy, standard in RN & Expo):

```groovy
dependencies {
    debugImplementation "io.github.xuehua-s:droidxray:0.1.3"
    releaseImplementation "io.github.xuehua-s:droidxray-noop:0.1.3"
}
```

*(Using Kotlin DSL `android/app/build.gradle.kts`? Use `debugImplementation("io.github.xuehua-s:droidxray:0.1.3")` and `releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")`.)*

### Step 3: Capture & live-mock all JS `fetch` / `axios` requests (4 lines)

React Native routes JavaScript `fetch()`, `axios`, and `XMLHttpRequest` calls through Android's `OkHttpClientProvider` (`okhttp3` is already included by `react-android`, so no extra OkHttp dependency is needed).

Open `MainApplication.kt` and add this right after `super.onCreate()` — passing `this` to `createClientBuilder(this)` keeps React Native's built-in cookie jar and 10 MB HTTP cache working normally, and `droidxray-noop` turns it into a zero-cost pass-through in Release builds:

```kotlin
import com.facebook.react.modules.network.OkHttpClientProvider
import io.droidxray.DroidXRayOkHttp

// Inside MainApplication.onCreate(), right after super.onCreate():
OkHttpClientProvider.setOkHttpClientFactory {
    OkHttpClientProvider.createClientBuilder(this)
        .addInterceptor(DroidXRayOkHttp.interceptor())
        .build()
}
```

<details>
<summary><strong>Still using Java (<code>MainApplication.java</code>) or Managed Expo without committing <code>android/</code>?</strong></summary>

**Java (`MainApplication.java`):** Call `DroidXRayOkHttp.INSTANCE.interceptor()`:

```java
import com.facebook.react.modules.network.OkHttpClientProvider;
import io.droidxray.DroidXRayOkHttp;

// Inside MainApplication.onCreate(), right after super.onCreate():
OkHttpClientProvider.setOkHttpClientFactory(
    () -> OkHttpClientProvider.createClientBuilder(this)
        .addInterceptor(DroidXRayOkHttp.INSTANCE.interceptor())
        .build()
);
```

**Managed Expo Config Plugin (`plugins/withDroidXRay.js`):** If you regenerate `android/` with `npx expo prebuild`, drop this zero-dependency plugin into your repo and add `"plugins": ["./plugins/withDroidXRay"]` to `app.json`:

```js
// plugins/withDroidXRay.js
const { withAppBuildGradle, withMainApplication } = require("expo/config-plugins");

module.exports = function withDroidXRay(config) {
  config = withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes("io.github.xuehua-s:droidxray:")) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    debugImplementation("io.github.xuehua-s:droidxray:0.1.3")\n    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")`,
      );
    }
    return mod;
  });

  config = withMainApplication(config, (mod) => {
    if (mod.modResults.contents.includes("DroidXRayOkHttp")) return mod;
    const isJava = mod.modResults.language === "java";
    const semi = isJava ? ";" : "";
    const imports = `import com.facebook.react.modules.network.OkHttpClientProvider${semi}\nimport io.droidxray.DroidXRayOkHttp${semi}`;
    const hook = isJava
      ? `    OkHttpClientProvider.setOkHttpClientFactory(\n      () -> OkHttpClientProvider.createClientBuilder(this)\n        .addInterceptor(DroidXRayOkHttp.INSTANCE.interceptor())\n        .build()\n    );`
      : `    OkHttpClientProvider.setOkHttpClientFactory {\n      OkHttpClientProvider.createClientBuilder(this)\n        .addInterceptor(DroidXRayOkHttp.interceptor())\n        .build()\n    }`;
    mod.modResults.contents = mod.modResults.contents
      .replace(/^(package\s+[^\r\n]+\r?\n)/m, `$1\n${imports}\n`)
      .replace(/super\.onCreate\(\);?/, (m) => `${m}\n${hook}`);
    return mod;
  });

  return config;
};
```

Then run `npx expo prebuild` and `npx expo run:android --device`.

</details>

### What works out of the box in React Native & Expo

- **JS `fetch` & `axios` payloads + live mocking without reloading** — Inspect full JSON request/response bodies and override status codes (`401`, `500`), payloads, or network delay live from the browser or Claude Code / Cursor.
- **`AsyncStorage` is auto-discovered** — `@react-native-async-storage/async-storage` stores data in a SQLite database named **`RKStorage`** (`catalystLocalStorage` table with `key` and `value` columns). You and your AI assistant can search, edit, and export it right in the **Databases** tab.
- **SQLite libraries (including `expo-sqlite`)** — `WatermelonDB`, `react-native-quick-sqlite`, `@op-engineering/op-sqlite`, and **`expo-sqlite`** (which stores `.db` files under `${filesDir}/SQLite/`) are all auto-discovered in **Databases**, `db_inspect_schema` / `db_execute_query` (e.g., `files/SQLite/app.db`), and **1-click `.db` download** — no directory override needed.
- **`react-native-mmkv` tip** — **`react-native-mmkv` v4** bundles `com.tencent.mmkv.MMKV`, but initializes it from C++. Add `if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)` inside `MainApplication.onCreate()` and all v4 MMKV stores become live-editable in the **Key-Value** tab! *(Older v2/v3 builds compile C++ MMKV statically without the Java class, so their raw files appear under **Sandbox Files → `files/mmkv/`**.)*
- **Live phone screen, `testID` layout & JS logs** — React Native maps `testID` directly to `testTag` (and `accessibilityLabel` to `contentDescription`) on both Paper and Fabric, JS `console.*` logs show up cleanly under the `ReactNativeJS` tag, and Metro (`adb reverse tcp:8081 tcp:8081`) runs alongside DroidXRay (`adb forward tcp:18080 tcp:18080`) with zero port conflict.

---

## 2. Flutter

Works with **Flutter `3.22+`** (both Groovy `build.gradle` and Flutter `3.29+` Kotlin DSL `build.gradle.kts`).

### Step 1: Check Kotlin `2.0+` in `android/settings.gradle(.kts)`

Open `android/settings.gradle` (or `android/settings.gradle.kts`) and make sure `org.jetbrains.kotlin.android` is `2.0.21` or newer:

```kotlin
// android/settings.gradle.kts (remove parentheses around id if using Groovy settings.gradle)
id("org.jetbrains.kotlin.android") version "2.0.21" apply false
```

### Step 2: Add dependencies to `android/app/build.gradle(.kts)`

Flutter defines **three** Android build types (`debug`, `profile`, and `release`). Map both `profile` and `release` to `droidxray-noop` so `flutter run --profile` compiles cleanly and stays benchmark-pure:

```kotlin
// android/app/build.gradle.kts
dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:0.1.3")
    "profileImplementation"("io.github.xuehua-s:droidxray-noop:0.1.3")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")
}
```

```groovy
// Or if your project uses Groovy (android/app/build.gradle):
dependencies {
    debugImplementation "io.github.xuehua-s:droidxray:0.1.3"
    profileImplementation "io.github.xuehua-s:droidxray-noop:0.1.3"
    releaseImplementation "io.github.xuehua-s:droidxray-noop:0.1.3"
}
```

### What works immediately with zero Dart or Kotlin code

- **`sqflite`, `drift` & custom SQLite databases + 1-click `.db` download** — DroidXRay automatically discovers standard SQLite files under `databases/` (`sqflite`), `app_flutter/` (`drift` / `drift_flutter` defaults, exposed as `app_flutter/<name>`), and `files/` (`files/<relPath>`), so table inspection, live SQL queries, inline row edits, and 1-click `.db` downloads work automatically with zero directory overrides.
- **Flutter Semantics UI tree (`ui_dump_hierarchy`) & in-process `ui_perform_action`** — Without any Flutter SDK dependency, `ui_dump_hierarchy` reads Flutter's `AccessibilityBridge` semantics tree directly (auto-enabling semantics on cold start if Android accessibility is off) and returns Flutter nodes (`framework: "flutter"`) with labels/values, `Semantics(identifier: ...)` mapped to `testTag`, screen `bounds`, and interactive states (`checked`, `focusable`, `scrollable`). Your AI assistant can then drive the app directly in-process via `ui_perform_action` (`tap`, `long_press`, `swipe`, `input_text`, `key_event`) by `nodeId` or screen coordinates without external `adb`. *(Tip: add `Semantics(identifier: 'login_btn')` or clear labels on custom widgets so AI can target them reliably; external OS permission dialogs still require external `adb`.)*
- **`shared_preferences` & `mmkv`** — `FlutterSharedPreferences` (`flutter.*` keys) and Tencent's `mmkv` Flutter plugin (`await MMKV.initialize()`) appear automatically in the **Key-Value** tab.
- **`path_provider` sandbox files** — Browse, upload, and download files in `getApplicationSupportDirectory()` (`files`), `getTemporaryDirectory()` (`cache`), and `getExternalStorageDirectory()` (`external_files`). *(Note: `getApplicationDocumentsDirectory()` uses Android's `app_flutter/` folder; SQLite databases stored there are auto-discovered directly in **Databases** and `db_inspect_schema`.)*
- **Live phone screen & clean app logs** — The **Live Screen** tab captures hardware-rendered `FlutterSurfaceView` pixels in real time (Android 8.0+), and **Logs** shows your Dart `print()` / `debugPrint()` output (`flutter` tag) plus native plugin/JNI crash traces without system-wide Logcat noise.

### Good to know: Dart `http` / `dio` & bridging live Dart state to AI

One area works differently in Flutter because Flutter runs its own Dart VM alongside Android:

- **Dart HTTP calls bypass Java `OkHttp`:** Dart's `http` and `dio` packages open TCP sockets directly inside the Dart VM (`dart:io`), not Android's `OkHttpClient`. On a pure-Flutter app without a Java `OkHttp` plugin/bridge, `app_get_overview` and `network_*` tools honestly report the network probe as `UNAVAILABLE` (`"OkHttp not found on classpath"`).

**Want Claude Code or Cursor to inspect live Riverpod/Bloc state or recent `Dio` errors directly?** Add this UI-thread-safe `MethodChannel` bridge in `MainActivity.kt` (zero extra dependencies, and completely stripped out in `profile` and `release` builds by `droidxray-noop`):

```kotlin
// android/app/src/main/kotlin/.../MainActivity.kt
package com.example.myapp

import io.droidxray.DroidXRay
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "droidxray/bridge")
        DroidXRay.registerCustomTool(
            name = "flutter_inspect_state",
            description = "Read live Dart state, Riverpod/Bloc stores, or recent Dio HTTP logs",
        ) { argsJson ->
            suspendCoroutine { cont ->
                runOnUiThread {
                    channel.invokeMethod("inspectState", argsJson, object : MethodChannel.Result {
                        override fun success(result: Any?) = cont.resume(result?.toString() ?: "{}")
                        override fun error(code: String, msg: String?, details: Any?) =
                            cont.resume("""{"error":${org.json.JSONObject.quote("$code: $msg")}}""")
                        override fun notImplemented() = cont.resume("""{"error":"not_implemented"}""")
                    })
                }
            }
        }
    }
}
```

Then handle `"inspectState"` in Dart (`lib/main.dart`):

```dart
const MethodChannel('droidxray/bridge').setMethodCallHandler((call) async {
  if (call.method == 'inspectState') {
    return jsonEncode({'route': currentRoute, 'recentDioErrors': dioLogBuffer});
  }
  return '{}';
});
```

---

## 3. Kotlin Multiplatform (KMP & Compose Multiplatform)

DroidXRay feels 100% native in **Kotlin Multiplatform** and **Compose Multiplatform** projects because the Android target runs directly on Kotlin `2.0+`, Android `View` / `AndroidComposeView`, and `OkHttp`.

### Step 1: Add dependencies to `composeApp/build.gradle.kts` (or `androidApp/build.gradle.kts`)

Put Ktor's `OkHttp` engine in `androidMain.dependencies`, and add DroidXRay to the top-level Android `dependencies` block:

```kotlin
kotlin {
    sourceSets {
        androidMain.dependencies {
            implementation("io.ktor:ktor-client-okhttp:3.0.3") // Works with Ktor 2.x or 3.x
        }
    }
}

dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:0.1.3")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")
}
```

### Step 2: Plug `DroidXRayOkHttp.interceptor()` into Ktor's `OkHttp` engine (`androidMain`)

```kotlin
import io.droidxray.DroidXRayOkHttp
import io.ktor.client.HttpClient
import io.ktor.client.engine.okhttp.OkHttp

actual fun createPlatformHttpClient(): HttpClient =
    HttpClient(OkHttp) {
        engine {
            addInterceptor(DroidXRayOkHttp.interceptor())
        }
    }
```

### What works out of the box in KMP & Compose Multiplatform

- **Shared Ktor networking & live mocking** — Every Ktor call made from `commonMain` on Android is captured with full headers/JSON payloads and can be mocked live without recompiling (`droidxray-noop` makes the interceptor a pass-through in Release).
- **100% native Compose Multiplatform UI hierarchy** — Compose Multiplatform renders through `AndroidComposeView` on Android, so **Live Screen** and `ui_dump_hierarchy` inspect every shared `@Composable`, text label, clickable role, pixel bound, and `Modifier.testTag(...)` out of the box.
- **KMP storage & databases** — **Room KMP**, **SQLDelight** (`AndroidSqliteDriver`), **`multiplatform-settings`** (`SharedPreferences`), and **MMKV** are discovered automatically; KMP Jetpack `DataStore<Preferences>` hooks in with one line via `DroidXRayDataStore.register("app_prefs", dataStore)`.

---

## 4. Capacitor & Hybrid WebView

Capacitor and Cordova Android shells are pure Java Android apps by default — and DroidXRay works in them **without even needing the Kotlin Gradle plugin**.

### Add two lines to `android/app/build.gradle`

```groovy
dependencies {
    debugImplementation "io.github.xuehua-s:droidxray:0.1.3"
    releaseImplementation "io.github.xuehua-s:droidxray-noop:0.1.3"
}
```

### What works out of the box in Capacitor

- **`@capacitor/preferences`** — Automatically discovers and edits `CapacitorStorage` keys live in the **Key-Value** tab.
- **`@capacitor-community/sqlite`** — Automatically discovers `<name>SQLite.db` databases for live SQL queries, inline edits, and **1-click `.db` file downloads** (no rooted phone needed).
- **`@capacitor/filesystem`** — Browse, upload, and download files across `Directory.Data` / `Directory.Library` (`files`), `Directory.Cache` (`cache`), and `Directory.External` (`external_files`).
- **Live WebView screen & JS console errors** — **Live Screen** streams the rendered WebView in real time, and uncaught JS errors / `console.error` calls appear in **Logs** under Chromium's `[INFO:CONSOLE]` tag. *(Note: browser `fetch()` inside Android `WebView` uses Chromium's network stack rather than Java `OkHttp`, and `ui_dump_hierarchy` sees the outer `WebView` container — pair DroidXRay's native storage/SQLite/file inspection with `chrome://inspect` when you need HTML DOM inspection.)*

---

## 5. Connect Your Browser & AI Coding Tool

Once your Debug app is running on a USB Android phone or emulator:

**Open the visual dashboard in your desktop browser (`http://localhost:18080`):**

```bash
adb logcat -d -s DroidXRay   # Optional: check bound port (default 18080)
adb forward tcp:18080 tcp:18080
# Open http://localhost:18080 in Chrome, Safari, Edge, or Firefox
```

**Connect Claude Code, Cursor, Windsurf, or Codex:**

```bash
claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp
```

Or add `droidxray-mcp-bridge` to `mcp.json` in **Cursor**, **Windsurf**, or **Claude Desktop** (it runs `adb forward` automatically and reconnects whenever you rebuild or restart the app):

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
