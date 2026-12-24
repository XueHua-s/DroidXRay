# React Native、Expo、Flutter、KMP 与 Capacitor 真机调试指南（Android）

<p><a href="./cross-platform.md">English</a> · <strong>简体中文</strong> · <a href="../README.zh-CN.md">← 返回首页 README</a></p>

<p><a href="#跨平台能力速查表">能力速查表</a> · <a href="#1-react-native-与-expo">React Native 与 Expo</a> · <a href="#2-flutter">Flutter</a> · <a href="#3-kotlin-multiplatformkmp-与-compose-multiplatform">Kotlin Multiplatform</a> · <a href="#4-capacitor-与混合-webview">Capacitor 与 WebView</a> · <a href="#5-打开浏览器面板或连接-ai-编程助手">连接浏览器与 AI</a></p>

---

哪怕你平时主要写 TypeScript 或 Dart，App 跑在 Android 真机上时，底层依然是一个标准的 Android 进程 —— 它读写的一样是 Android 的 SQLite 数据库、`SharedPreferences`、MMKV、应用沙盒目录、`OkHttp` 和手机屏幕画面。

只要往项目的 `android/` 目录里加两行 **DroidXRay** 依赖，**Claude Code、Cursor、Windsurf、Codex** 以及电脑浏览器（`http://localhost:18080`）就能直接连进真机内部查数据、抓接口、改返回 —— **正式包（Release）有配套空壳 `droidxray-noop`，打包体积增量不到 `2 KB`**。

---

## 跨平台能力速查表

下面这张表实事求是地列出了各大跨平台框架在接入后**哪些功能零代码自动生效**、**哪些只需加几行桥接**，以及各自的框架边界：

| 调试能力 | 原生 Android（`View` / Compose） | React Native（`0.73+` / 新架构）与 Expo | Flutter（`3.22+`） | Kotlin Multiplatform（KMP / CMP） | Capacitor / 混合 WebView |
| --- | --- | --- | --- | --- | --- |
| **SQLite 数据库与一键导出 `.db`** | 自动发现（`databases/` 与 `files/` 下 `Room` / `SQLite`）+ `DroidXRaySqlite` | 自动发现 `AsyncStorage`（`RKStorage`）、`WatermelonDB`、`quick-sqlite`、`op-sqlite` 与 **`expo-sqlite`**（`files/SQLite/...`） | 自动发现 **`sqflite`**（`databases/`）与 **`drift`**（`app_flutter/...`、`files/...`） | 自动发现（`Room KMP`、`SQLDelight` `AndroidSqliteDriver`） | 自动发现（`@capacitor-community/sqlite` → `<name>SQLite.db`） |
| **键值存储（`SP` / DataStore / MMKV）** | 自动发现 `SP` 与 `MMKV`；1 行注册 `DataStore` | 自动发现 `SP`；`react-native-mmkv` v4 加 1 行初始化即可*（v2/v3 见说明）* | 自动发现 `shared_preferences`（`FlutterSharedPreferences`）与 `mmkv` | 自动发现 `multiplatform-settings`（`SP`）与 `MMKV`；1 行注册 `DataStore` | 自动发现 `@capacitor/preferences`（`CapacitorStorage`） |
| **应用沙盒文件（`filesDir` / `cacheDir`）** | 自动支持 | 自动支持（`expo-file-system`、`react-native-fs`、`expo-sqlite` 库文件） | 自动支持（`path_provider` 的 Support / Temp / External 目录） | 自动支持 | 自动支持（`@capacitor/filesystem` 的 Data / Cache / External） |
| **网络抓包与免重编在线 Mock** | 1 行 `DroidXRayOkHttp.interceptor()` | **4 行 `OkHttpClientProvider` 配置**即可抓取并在线 Mock **所有 JS `fetch` / `axios` / `XHR`** | Dart `http`/`dio` 走 Dart VM 自带 Socket（纯 Flutter 应用下 `network_*` 返回 `UNAVAILABLE`：`"OkHttp not found on classpath"`）；可用 15 行 `MethodChannel` 暴露给 AI | **1 行 Ktor `OkHttp` 引擎拦截器**即可抓取并在线 Mock 全部共享请求 | WebView 内 JS `fetch` 走 Chromium 内核（非 `OkHttp`）；原生 `OkHttp` 插件可抓 |
| **真机实时画面、UI 控件树与进程内交互** | 实时画面 + `View` 与 `Compose` 融合树 + **`ui_perform_action`** | 实时画面 + RN Paper/Fabric `View` 树（`testID` → `testTag`）+ **`ui_perform_action`** | 实时画面投射 `FlutterSurfaceView` + **Flutter Semantics 语义树**（`framework: "flutter"`）+ **`ui_perform_action`** | 实时画面 + **100% 原生 Compose Multiplatform 语义树**（`Modifier.testTag`）+ **`ui_perform_action`** | 实时投射 WebView 画面；控件树看到外层 `WebView` 容器 |
| **单进程日志、闪退现场与自定义 AI 工具** | 自动支持 + `registerCustomTool` | 自动支持（`ReactNativeJS` 标签下的 JS `console.*` 与原生闪退）+ 自定义工具 | 自动支持（`print` / `debugPrint` 与插件/JNI 闪退）+ `MethodChannel` 自定义工具 | 自动支持 + `registerCustomTool` | 自动支持（`chromium` 标签下的 WebView JS `console.error`）+ 自定义工具 |

---

## 1. React Native 与 Expo

支持 **React Native `0.73+`**（同时兼容旧架构 Paper 与 `0.76+` 新架构 Fabric）以及 **Expo 开发构建**（`npx expo prebuild` / `npx expo run:android`）。

### 第一步：确认 Kotlin 版本为 `2.0+`

DroidXRay 基于 Kotlin `2.0+` 编译：

- **React Native `0.77+` 与 Expo SDK `53+`**：默认已经是 Kotlin `2.0.21+`，**不用改任何配置**。
- **React Native `0.73`–`0.76`**：打开 `android/build.gradle`，把 `buildscript.ext` 里的 `kotlinVersion` 改成 `"2.0.21"`。
- **Expo SDK `52`**：在 `android/gradle.properties` 加一行 `android.kotlinVersion=2.0.21`（或在 `app.json` 里配置 `["expo-build-properties", { "android": { "kotlinVersion": "2.0.21" } }]`）。

### 第二步：在 `android/app/build.gradle` 加两行依赖

RN 与 Expo 默认使用 Groovy 语法的 `android/app/build.gradle`：

```groovy
dependencies {
    debugImplementation "io.github.xuehua-s:droidxray:0.1.2"
    releaseImplementation "io.github.xuehua-s:droidxray-noop:0.1.2"
}
```

*（如果你的项目用的是 `android/app/build.gradle.kts`，写成 `debugImplementation("io.github.xuehua-s:droidxray:0.1.2")` 和 `releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.2")` 即可。）*

### 第三步：加 4 行代码，抓取并在线 Mock 所有 JS `fetch` / `axios` 请求

在 Android 上，React Native 的 JS `fetch()`、`axios` 和 `XMLHttpRequest` 底层全部走 `OkHttpClientProvider`（`react-android` 已经自带 `okhttp3`，无需额外引包）。

打开 `MainApplication.kt`，在 `super.onCreate()` 后面加上这 4 行 —— 注意传入 `createClientBuilder(this)` 可以完整保留 RN 默认的 Cookie 管理与 10 MB 缓存；打正式包时 `droidxray-noop` 会自动把它变成零开销的直通空操作：

```kotlin
import com.facebook.react.modules.network.OkHttpClientProvider
import io.droidxray.DroidXRayOkHttp

// 写在 MainApplication.onCreate() 中 super.onCreate() 之后：
OkHttpClientProvider.setOkHttpClientFactory {
    OkHttpClientProvider.createClientBuilder(this)
        .addInterceptor(DroidXRayOkHttp.interceptor())
        .build()
}
```

<details>
<summary><strong>项目还在用 Java（<code>MainApplication.java</code>），或者用 Expo 托管工作流（不提交 <code>android/</code> 目录）？点此展开</strong></summary>

**Java 版（`MainApplication.java`）：** 在 Java 中请通过 `DroidXRayOkHttp.INSTANCE.interceptor()` 调用：

```java
import com.facebook.react.modules.network.OkHttpClientProvider;
import io.droidxray.DroidXRayOkHttp;

// 写在 MainApplication.onCreate() 中 super.onCreate() 之后：
OkHttpClientProvider.setOkHttpClientFactory(
    () -> OkHttpClientProvider.createClientBuilder(this)
        .addInterceptor(DroidXRayOkHttp.INSTANCE.interceptor())
        .build()
);
```

**Expo Config Plugin（`plugins/withDroidXRay.js`）：** 如果你习惯随时执行 `npx expo prebuild` 重新生成 `android/` 目录，在仓库新建下面这个零额外依赖的插件，并在 `app.json` 中加上 `"plugins": ["./plugins/withDroidXRay"]` 即可自动注入：

```js
// plugins/withDroidXRay.js
const { withAppBuildGradle, withMainApplication } = require("expo/config-plugins");

module.exports = function withDroidXRay(config) {
  config = withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes("io.github.xuehua-s:droidxray:")) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    debugImplementation("io.github.xuehua-s:droidxray:0.1.2")\n    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.2")`,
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

随后执行 `npx expo prebuild` 和 `npx expo run:android --device` 即可。

</details>

### React Native 与 Expo 开箱即用体验与贴士

- **JS `fetch` / `axios` 抓包与免刷新在线 Mock** — 直接查看请求/响应 JSON，并随时在浏览器或让 Claude Code / Cursor 动态把某个接口改成 `401`、`500` 或自定义返回数据，立刻生效。
- **`AsyncStorage` 自动识别** — `@react-native-async-storage/async-storage` 在 Android 底层其实是一个名叫 **`RKStorage`** 的 SQLite 数据库（表名为 `catalystLocalStorage`，包含 `key` 和 `value` 两列），在**数据库**面板里就能直接查改和导出。
- **各类 SQLite 库（含 `expo-sqlite` 自动发现）** — `WatermelonDB`、`react-native-quick-sqlite`、`@op-engineering/op-sqlite` 以及默认把 `.db` 存在 `${filesDir}/SQLite/` 下的 **`expo-sqlite`** 都会自动出现在**数据库**面板、`db_inspect_schema` / `db_execute_query`（如 `files/SQLite/app.db`）和**一键导出 `.db`** 中，无需手动修改数据库目录。
- **`react-native-mmkv` 小贴士** — **`react-native-mmkv` v4** 自带了 `com.tencent.mmkv.MMKV`，但默认只从 C++ 侧初始化；只要在 `MainApplication.onCreate()` 里补一行 `if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)`，所有 v4 的 MMKV 实例就会自动出现在**键值存储**面板里支持实时读写！*（旧版 v2/v3 只静态编译了 C++ 层，没有 Java 类，可在**沙盒文件 → `files/mmkv/`** 中查看和导出原始文件。）*
- **真机画面、`testID` 布局框与双端口共存** — RN 控件上的 `testID` 会自动映射为控件树里的 `testTag`（`accessibilityLabel` 映射为 `contentDescription`）；JS 里的 `console.log` / `console.error` 会干净地出现在 `ReactNativeJS` 日志标签下；而且 Metro 打包服务（`adb reverse tcp:8081 tcp:8081`）与 DroidXRay（`adb forward tcp:18080 tcp:18080`）走同一根数据线互不冲突。

---

## 2. Flutter

支持 **Flutter `3.22+`**（同时兼容 Groovy `build.gradle` 与 Flutter `3.29+` 默认的 Kotlin DSL `build.gradle.kts`）。

### 第一步：检查 `android/settings.gradle(.kts)` 中的 Kotlin 版本（需 `2.0+`）

打开 `android/settings.gradle` 或 `android/settings.gradle.kts`，确保 `org.jetbrains.kotlin.android` 版本在 `2.0.21` 或以上：

```kotlin
// android/settings.gradle.kts（如果是 Groovy 版 settings.gradle，去掉 id 两侧括号即可）
id("org.jetbrains.kotlin.android") version "2.0.21" apply false
```

### 第二步：在 `android/app/build.gradle(.kts)` 添加依赖

Flutter 的 Android 工程有 **`debug`、`profile`、`release` 三种构建类型**。记得把 `profileImplementation` 也指向空壳包 `droidxray-noop`，这样平时跑 `flutter run --profile` 测性能时既能正常编译，又不会有任何性能干扰：

```kotlin
// android/app/build.gradle.kts
dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:0.1.2")
    "profileImplementation"("io.github.xuehua-s:droidxray-noop:0.1.2")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.2")
}
```

```groovy
// 如果你的项目是 Groovy 语法（android/app/build.gradle）：
dependencies {
    debugImplementation "io.github.xuehua-s:droidxray:0.1.2"
    profileImplementation "io.github.xuehua-s:droidxray-noop:0.1.2"
    releaseImplementation "io.github.xuehua-s:droidxray-noop:0.1.2"
}
```

### 不用写一行 Dart 或 Kotlin 代码就能直接用的功能

- **`sqflite`、`drift` 与自定义路径 SQLite 数据库（含一键导出 `.db`）** — DroidXRay 会自动扫描 `databases/`（`sqflite`）、`app_flutter/`（`drift` / `drift_flutter` 默认目录，以 `app_flutter/<路径>` 暴露）以及 `files/`（以 `files/<路径>` 暴露）下的标准 SQLite 文件，表结构浏览、在线 SQL 查询、行内改数据和一键下载 `.db` 全部零配置自动就绪，无需修改 `getDatabasesPath()`。
- **Flutter Semantics 语义树（`ui_dump_hierarchy`）与进程内交互（`ui_perform_action`）** — 零 Flutter 依赖，`ui_dump_hierarchy` 会直接读取 Flutter `AccessibilityBridge` 语义树（冷启动未开系统无障碍时自动触发语义初始化），返回 `framework: "flutter"` 节点、文本/值、`Semantics(identifier: ...)` 映射的 `testTag`、屏幕坐标 `bounds` 以及交互状态（`checked`、`focusable`、`scrollable`）；AI 助手还可以直接通过 `ui_perform_action` 按 `nodeId` 或屏幕坐标在进程内执行 `tap`、`long_press`、`swipe`、`input_text`、`key_event`，无需外部 `adb`。*（建议给需要 AI 精准点击的自定义 Widget 加上 `Semantics(identifier: 'login_btn')` 或文本标签；系统权限弹窗等跨应用界面仍需外部 `adb`。）*
- **`shared_preferences` 与 `mmkv`** — `FlutterSharedPreferences`（`flutter.*` 键值）和腾讯官方 `mmkv` Flutter 插件（调用 `await MMKV.initialize()` 后）都会自动出现在**键值存储**面板中，支持随时搜索和修改。
- **`path_provider` 沙盒文件管理** — 直接在网页或通过 AI 浏览、上传和下载 `getApplicationSupportDirectory()`（`files`）、`getTemporaryDirectory()`（`cache`）与 `getExternalStorageDirectory()`（`external_files`）下的文件。*（注：`getApplicationDocumentsDirectory()` 对应 `app_flutter/` 目录，存放在其中的 SQLite 数据库会直接在**数据库**面板和 `db_inspect_schema` 中自动发现。）*
- **真机实时画面与纯净日志** — **真机画面**面板可以直接实时投射 `FlutterSurfaceView` 渲染画面（Android 8.0+），**日志**面板只看当前 App 自己的 Dart `print()` / `debugPrint()`（`flutter` 标签）和原生插件/JNI 闪退堆栈。

### 坦诚说明：Dart 网络请求，以及如何用 15 行代码把 Dart 状态暴露给 AI

因为 Flutter 在 Android 进程内运行独立的 Dart 虚拟机，有一项能力与原生 Android 存在框架边界：

- **Dart 的 `http` / `dio` 不走 Java `OkHttp`**：Dart 默认通过 Dart VM 内部的 `dart:io` 直接建 Socket 发请求，不会经过 Android 层的 `OkHttpClient`。在未引入 Java `OkHttp` 插件/桥接的纯 Flutter 应用中，`app_get_overview` 和 `network_*` 工具会如实报告网络探针为 `UNAVAILABLE`（`"OkHttp not found on classpath"`）。

**想让 Claude Code 或 Cursor 直接读取 Riverpod / Bloc 内存状态或最近失败的 `Dio` 请求日志？** 在 `MainActivity.kt` 里加下面这段主线程安全的 `MethodChannel` 桥接即可（无需引入额外依赖，`profile` 和 `release` 包下会被 `droidxray-noop` 自动清空）：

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
            description = "读取当前 Dart 页面路由、Riverpod/Bloc 状态或最近的 Dio 接口报错",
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

再在 Dart 侧（`lib/main.dart`）响应 `"inspectState"` 即可：

```dart
const MethodChannel('droidxray/bridge').setMethodCallHandler((call) async {
  if (call.method == 'inspectState') {
    return jsonEncode({'route': currentRoute, 'recentDioErrors': dioLogBuffer});
  }
  return '{}';
});
```

---

## 3. Kotlin Multiplatform（KMP 与 Compose Multiplatform）

在 **KMP** 和 **Compose Multiplatform** 项目中，Android 端本身就运行在 Kotlin `2.0+`、`AndroidComposeView` 和 `OkHttp` 之上，DroidXRay 的所有能力都能 **100% 原生拉满**。

### 第一步：在 `composeApp/build.gradle.kts`（或 `androidApp/build.gradle.kts`）添加依赖

在 `androidMain.dependencies` 中使用 Ktor 的 `OkHttp` 引擎，并在最外层的 Android `dependencies` 中加入 DroidXRay：

```kotlin
kotlin {
    sourceSets {
        androidMain.dependencies {
            implementation("io.ktor:ktor-client-okhttp:3.0.3") // 兼容 Ktor 2.x 与 3.x
        }
    }
}

dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:0.1.2")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.2")
}
```

### 第二步：给 `androidMain` 的 Ktor `OkHttp` 引擎加一行拦截器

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

### KMP 与 Compose Multiplatform 开箱即用体验

- **共享 Ktor 网络层抓包与免重编 Mock** — `commonMain` 在 Android 上发出的每一条 Ktor 请求都能看到完整 JSON 报文，并支持随时在线改状态码和返回内容（正式包下自动退化为直通空操作）。
- **100% 原生识别 Compose Multiplatform 控件树** — Compose Multiplatform 在 Android 上底层就是 `AndroidComposeView`，**真机画面**和 `ui_dump_hierarchy` 可以直接读取所有跨端 `@Composable` 的文本、点击状态、坐标边框和 `Modifier.testTag(...)`。
- **跨端数据库与存储** — **Room KMP**、**SQLDelight**（`AndroidSqliteDriver`）、**`multiplatform-settings`**（`SharedPreferences`）和 **MMKV** 全部自动发现；KMP 版 Jetpack `DataStore<Preferences>` 只需一行 `DroidXRayDataStore.register("app_prefs", dataStore)` 即可接入。

---

## 4. Capacitor 与混合 WebView

Capacitor 和 Cordova 默认生成的 `android/` 目录是纯 Java Android 工程 —— **甚至不需要配置 Kotlin Gradle 插件**，直接加两行依赖就能跑起来。

### 在 `android/app/build.gradle` 加两行依赖

```groovy
dependencies {
    debugImplementation "io.github.xuehua-s:droidxray:0.1.2"
    releaseImplementation "io.github.xuehua-s:droidxray-noop:0.1.2"
}
```

### Capacitor 开箱即用体验

- **`@capacitor/preferences`** — 自动识别并实时修改 `CapacitorStorage` 中的键值。
- **`@capacitor-community/sqlite`** — 自动发现 `<name>SQLite.db` 数据库，支持在线跑 SQL 查改数据，以及免 Root **一键下载 `.db` 文件**到电脑。
- **`@capacitor/filesystem`** — 直接浏览、拖拽上传和下载 `Directory.Data` / `Directory.Library`（`files`）、`Directory.Cache`（`cache`）与 `Directory.External`（`external_files`）目录文件。
- **真机 WebView 实时画面与前端报错日志** — **真机画面**可实时投射 WebView 渲染内容，前端未捕获异常与 `console.error` 会通过 Chromium 的 `[INFO:CONSOLE]` 标签干净地收录进**日志**面板。*（注：WebView 内部网页发起的 `fetch()` 走的是 Chromium 网络栈而非 Java `OkHttp`，且 `ui_dump_hierarchy` 看到的是外层 `WebView` 容器 —— 需要看 HTML DOM 节点时，可配合 `chrome://inspect` 一起使用。）*

---

## 5. 打开浏览器面板或连接 AI 编程助手

把集成了 DroidXRay 的 Debug 包安装并运行在 USB 真机或模拟器上后：

**在电脑浏览器打开可视化调试台（`http://localhost:18080`）：**

```bash
adb logcat -d -s DroidXRay   # 可选：确认实际监听端口（默认 18080）
adb forward tcp:18080 tcp:18080
# 用 Chrome / Safari / Edge / Firefox 打开 http://localhost:18080
```

**一键连上 Claude Code、Cursor、Windsurf 或 Codex：**

```bash
claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp
```

或者把下面配置粘贴进 **Cursor**、**Windsurf** 或 **Claude Desktop** 的 `mcp.json`（它会自动帮你执行 `adb forward`，App 重编重装或闪退重启后也会自动无感重连）：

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
