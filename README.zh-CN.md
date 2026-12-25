<div align="center">

<img src="./docs/assets/icon.svg" width="112" height="112" alt="DroidXRay 图标">

# DroidXRay

<p><strong>让 Claude Code、Cursor 和浏览器直接调试正在运行的 Android App。</strong></p>

<p>不用再靠慢吞吞的截屏和刷屏日志猜 Bug。加一行依赖启动 Debug 包，就能直接看接口报错、在线改接口返回（不用重新编译）、查改本地数据库与缓存、实时看手机画面和布局 —— 免 Root，正式包几乎零体积。</p>

<p><strong><a href="https://droidxray.pages.dev/demo/?lang=zh-CN">🚀 免连真机在线试玩</a></strong> · <a href="#它能帮你做什么">能做什么</a> · <strong><a href="#30-秒快速上手">30 秒快速上手</a></strong> · <a href="https://droidxray.pages.dev/zh/">中文官网</a> · <a href="./docs/cross-platform.zh-CN.md">React Native / Flutter / KMP</a> · <a href="https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray">Maven Central</a> · <a href="https://www.npmjs.com/package/droidxray-mcp-bridge">npm 包</a> · <a href="https://github.com/XueHua-s/DroidXRay/releases">Releases</a> · <a href="#功能一览">功能一览</a> · <a href="#和其他调试工具什么区别">工具对比</a> · <a href="./docs/benchmarks.md">实测数据</a> · <a href="#常见问题faq">常见问题</a> · <a href="./docs/README.md">架构文档</a> · <a href="https://github.com/XueHua-s/DroidXRay/discussions">社区讨论</a></p>

<p><a href="./README.md">English</a> · <a href="./README.zh-CN.md">简体中文</a></p>

[![Maven Central 版本](https://img.shields.io/maven-central/v/io.github.xuehua-s/droidxray?style=flat-square&color=2563EB&label=Maven%20Central)](https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray)
[![npm 版本](https://img.shields.io/npm/v/droidxray-mcp-bridge?style=flat-square&logo=npm)](https://www.npmjs.com/package/droidxray-mcp-bridge)
[![开源许可证：Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](./LICENSE)
[![Android API 23+](https://img.shields.io/badge/Android_API-23%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/01-PRD-and-Scope.md)
[![正式包体积增量](https://img.shields.io/badge/Release_DEX-%3C_2_KB-10B981?style=flat-square)](./docs/07-Golden-Verification.md)
[![内置网页调试台](https://img.shields.io/badge/Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](./web-console)
[![MCP 协议直连](https://img.shields.io/badge/MCP-Claude_%2F_Cursor-6366F1?style=flat-square)](./docs/06-Domain-Contracts-Spec.md)
[![新手友好 Issue](https://img.shields.io/github/issues/XueHua-s/DroidXRay/good%20first%20issue?style=flat-square&label=good%20first%20issues&color=7c3aed)](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)
[![已收录于 TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-xuehua-s-droidxray-dda6ea04/badge.svg)](https://www.tensorblock.co/mcp/servers/github-xuehua-s-droidxray-dda6ea04)

<br>

<a href="https://droidxray.pages.dev/demo/?lang=zh-CN">
  <img src="./docs/assets/demo.gif" width="880" alt="DroidXRay 连接真实 USB Android 手机演示：手机实时画面与页面布局框、OkHttp 401/500 接口报错与在线改返回值、SQLite 数据库表管理、SP/DataStore/MMKV 键值查看与修改">
</a>

<p><strong>免连真机在线直达场景：</strong> <a href="https://droidxray.pages.dev/demo/?lang=zh-CN#login-401">登录 401 在线 Mock</a> · <a href="https://droidxray.pages.dev/demo/?lang=zh-CN#room-dirty-data">Room/SQLite 行内改数</a> · <a href="https://droidxray.pages.dev/demo/?lang=zh-CN#compose-inspector">Compose 布局检查</a> · <a href="https://droidxray.pages.dev/demo/?lang=zh-CN#crash-forensics">闪退现场取证</a></p>

<p><em>手头没连安卓手机？点上方动图 3 秒体验免连真机调试台，或先点右上角 ⭐ Star 收藏备用。</em></p>

</div>

---

## 它能帮你做什么？

平时用 AI 写网页，AI 可以直接看浏览器控制台里的接口报错、本地存储和页面结构。但写 Android 时，AI 看不到 App 内部发生了什么，只能反复截屏、翻一大堆系统日志去猜。**DroidXRay 把一套轻量的调试服务直接放进了你的 Debug 包里：**

- **让 AI 直接读懂并操作 App 内部状态** — Claude Code、Cursor、Codex 可以直接读取失败的接口报文（OkHttp `401/500`）、查改本地数据库（自动发现 `databases/`、`files/` 与 `app_flutter/` 下的 Room / SQLite）和缓存键值（SharedPreferences / DataStore / 腾讯 MMKV）、读写沙盒文件、查看当前页面控件结构（View / Compose / **Flutter**），并直接在进程内执行点击、滑动与文本输入（`ui_perform_action`）。
- **电脑浏览器打开就能当可视化调试台** — 不用装任何桌面客户端，浏览器打开 `http://localhost:18080` 就能看网络请求瀑布流、像表格一样查改数据库、实时看真机画面和控件边框（自带简繁中、英、日、韩等 8 种语言与深浅色主题）。
- **改接口返回不用等重新编译，闪退了也能查现场** — 随时在网页上或让 AI 动态修改某个接口的状态码、返回 JSON 和耗时延迟，立刻生效；就算 App 刚发生崩溃退出，崩溃堆栈、最后 20 条本应用日志和最近 12 条失败请求也会自动保留下来。
- **接入省心，绝不污染正式包** — Debug 包不强绑任何第三方网络或 JSON 库，你项目里没用到的库（比如没引 MMKV 或 Compose）绝不会报错；正式版使用配套空壳包 `droidxray-noop`，打出来的正式包体积增加不到 `2 KB`。

> **举个日常排障的真实例子：** 你在真机上点「登录」按钮没反应，直接对 Claude Code 说：*“刚点登录没反应，连 DroidXRay 帮我查下原因并修好。”*
> - **一秒定位原因：** AI 自动查到 `/api/v1/profile` 接口返回了 `401`（提示 Token 过期），同时查出本地 MMKV 里的 `refresh_token` 是空的。
> - **不用等编译就能现场验证：** AI 一边帮你修好刷新 Token 的代码，一边先在线把该接口临时 Mock 成返回 `200 OK`，不用等 Gradle 重新编译，当场就能在手机上跑通后续页面。

| 你的目标 | 从哪开始 |
| --- | --- |
| 手头没连安卓手机，想先在浏览器里体验 | [免连真机在线调试台](https://droidxray.pages.dev/demo/?lang=zh-CN)（内置 `#login-401`、`#room-dirty-data`、`#compose-inspector`、`#crash-forensics` 4 大场景） |
| 不用 AI/MCP，只想在电脑浏览器替代 `Android-Debug-Database` / `Stetho` / `Chucker` / `Flipper` | [第一步接入 Gradle](#第一步加两行依赖) → [方式 A 浏览器调试台](#第二步在浏览器打开或连上-ai-助手)（`http://localhost:18080`，免装桌面端） |
| 让 Claude Code、Cursor、Windsurf 或 Codex 直接排障与在线 Mock | [方式 B 连接 MCP](#第二步在浏览器打开或连上-ai-助手)（`droidxray-mcp-bridge`）+ [`droidxray-debug` 技能包](./skills/droidxray-debug/SKILL.md)（`npx skills add XueHua-s/DroidXRay`） |
| 调试 React Native、Expo、Flutter、KMP 或 Capacitor 的 Android 包 | [60 秒跨平台接入指南](./docs/cross-platform.zh-CN.md)（`AsyncStorage`、`sqflite`、`OkHttpClientProvider`、Ktor 与 Compose Multiplatform） |
| 上生产前核对正式包 `< 2 KB` 体积与依赖隔离安全性 | [实测体积与安全性基准](./docs/benchmarks.md)（实测正式包 DEX 仅 `+392 B` / `0 B`）与[工具对比](#和其他调试工具什么区别) |
| 给大模型直接投喂完整 API、14 个 MCP 工具契约与排障剧本 | [llms.txt](https://droidxray.pages.dev/llms.txt) · [llms-full.txt](https://droidxray.pages.dev/llms-full.txt) · [沙盒场景目录 JSON](https://droidxray.pages.dev/demo/catalog.json) |

---

## 30 秒快速上手

> **在用 React Native、Expo、Flutter、Kotlin Multiplatform（KMP）或 Capacitor？** 直接看 [**跨平台 Android 真机 60 秒接入指南 →**](./docs/cross-platform.zh-CN.md)。
> 本地数据库（`AsyncStorage` / `expo-sqlite` / `sqflite` / `drift` / `SQLDelight`）、`SharedPreferences` / MMKV、沙盒文件、应用日志、真机实时画面、**Flutter 语义树**与进程内 **`ui_perform_action`** 开箱即用；React Native 加 4 行代码（KMP `Ktor` 加 1 行）即可抓取并在线 Mock 所有 `fetch` / `axios` 接口。

### 第一步：加两行依赖

支持 **Android 6.0+（`API 23+`）** 与 **Kotlin `2.0+`**。在 `app/build.gradle.kts` 中加入依赖，**不用写任何初始化代码** —— 安装并打开 Debug 版 App 后，数据库、SP/MMKV 存储、沙盒文件、本应用日志和真机画面布局功能就会自动就绪：

```kotlin
dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:0.1.3")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")
}
```

*（想直接通过 JitPack 拉取 GitHub 最新 `develop` 开发构建？在 `settings.gradle.kts` 的 `repositories` 中加上 `maven("https://jitpack.io")`，再改用 `com.github.XueHua-s.DroidXRay:droidxray:develop-SNAPSHOT` 与 `com.github.XueHua-s.DroidXRay:droidxray-noop:develop-SNAPSHOT` 即可。）*

如果想同时开启 **OkHttp 网络抓包与在线改接口返回（Mock）**，给 `OkHttpClient` 加一行拦截器即可（正式包里会自动变成空操作）：

```kotlin
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()
```

### 第二步：在浏览器打开，或连上 AI 助手

**方式 A — 自己在电脑浏览器里看面板（`http://localhost:18080`）：**

```bash
adb logcat -d -s DroidXRay   # 可选：查看实际监听端口（默认 18080，被占用时自动顺延至 18081..18099）
adb forward tcp:18080 tcp:18080
# 然后用电脑浏览器直接打开 http://localhost:18080
```

**方式 B — 连上 Claude Code、Cursor、Windsurf 或 Codex：**

通过 [`droidxray-mcp-bridge`（npm 包）](https://www.npmjs.com/package/droidxray-mcp-bridge)（[参数说明](./tools/mcp-stdio-bridge)，需 `Node.js >= 22.12`）一键接入 —— 它会**自动帮你执行 `adb forward`**，并且当 App 重新安装或崩溃重启后会自动重连，不用手动刷新：

```bash
claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp
```

如果你用 **Cursor**、**Windsurf** 或 **Claude Desktop**，把下面配置放进 `mcp.json` 即可：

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

*（不想用 `npx` 或本机是 Node 18/20？先执行一次 `adb forward tcp:18080 tcp:18080`，即可直接通过 HTTP 连接：`claude mcp add --transport http droidxray http://localhost:18080/mcp`，或在 Cursor 的 `mcp.json` 中配置 `"url": "http://localhost:18080/mcp"`。）*

**可选 — 一键安装官方 [`droidxray-debug` AI 排障技能包](./skills/droidxray-debug/SKILL.md)**，让 Claude Code、Cursor、Codex 和 Antigravity 自动按标准剧本排查 `401` 鉴权 + 在线 Mock、闪退现场还原、Room/SQLite 安全读写和 Compose 布局检查：

```bash
npx skills add XueHua-s/DroidXRay
```

### 第三步（可选）：更多进阶用法

<details>
<summary><strong>展开查看：接入 DataStore、加密数据库、自定义 AI 工具与多手机连接</strong></summary>

如果你的项目用到了 Jetpack DataStore、SQLCipher 加密数据库，或者想把项目自己的调试开关暴露给 AI 和网页调用（正式包下同样自动变为空操作，详见 [完整 Kotlin API](./docs/02-Public-API-and-DX.md)）：

```kotlin
DroidXRayDataStore.register("user_prefs", context.userPreferencesDataStore)        // 注册 Jetpack DataStore
DroidXRaySqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase) // 注册加密数据库或内存数据库
DroidXRay.configure { allowLanAccess = false; redactHeaders("X-Api-Key"); redactJsonKeys("secret") }
DroidXRay.registerCustomTool("app_switch_env", "切换测试/预发环境") { """{"ok":true}""" }
// 若项目在 AndroidManifest 中移除了 androidx.startup.InitializationProvider，在 Application.onCreate() 补一行 DroidXRay.start(this) 即可
```

电脑插了多台手机/模拟器时可指定设备号（`--serial`），或开启局域网模式（`allowLanAccess = true`）后通过 Wi-Fi 口令连接（执行 `adb logcat -s DroidXRay` 查看实际端口与一次性 `--token` 口令）：

```bash
npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp --serial emulator-5554
npx -y droidxray-mcp-bridge --url http://192.168.1.42:18080/mcp --token <Logcat里打印的口令>
```

</details>

---

## 功能一览

浏览器网页（默认端口 `18080`，被占用时会自动顺延到 `18081..18099`）和 AI 助手共用同一套实时数据，包含 **7 个可视化面板**与 **15 个内置 AI 工具**（[查看详细接口参数](./docs/06-Domain-Contracts-Spec.md)）：

| 模块 | 浏览器可视化面板（`http://localhost:18080`） | AI 助手可调用的工具（MCP） |
| --- | --- | --- |
| **应用概览与自定义动作** | 查看进程号、当前页面 Activity、内存占用、各模块状态，以及一键运行自定义调试动作 | `app_get_overview` + `DroidXRay.registerCustomTool(...)` |
| **网络抓包与在线 Mock** | 实时查看请求/响应头与格式化 JSON，随时在线修改接口状态码、返回内容和延迟（免重编） | `network_list_recent`, `network_get_detail`, `network_upsert_mock_rule`, `network_remove_mock_rules` |
| **数据库管理（SQLite / Room）** | 自动发现 `databases/`、`files/`、`app_flutter/` 下数据库、查看表结构、执行查询、行内改数据并**一键导出 `.db`** | `db_inspect_schema`, `db_execute_query`, `db_execute_mutation` |
| **键值存储（SP / DataStore / MMKV）** | 在同一个页面搜索、新增、修改 `SharedPreferences`、**DataStore** 与 **腾讯 MMKV** | `kv_list_stores_and_keys`, `kv_mutate_entry` |
| **应用沙盒文件** | 浏览应用私有目录（`filesDir` / `cacheDir` 等），支持拖拽上传、下载文件及文本/十六进制预览 | `fs_list_or_read`, `fs_write_or_delete` |
| **真机画面、页面布局与交互** | 实时投射手机当前画面（Android 8.0+），并在画面上高亮框出 `View`、**Compose** 与 **Flutter** 控件层级 | `ui_dump_hierarchy`, `ui_perform_action` |
| **本应用日志与闪退记录** | 只看当前 App 自己的干净日志（过滤系统刷屏噪音），并保留上一次闪退的堆栈与失败请求 | `logs_query_recent`（`includeLastCrash = true`） |

---

## 和其他调试工具什么区别？

| 工具 | AI MCP 与闪退恢复 | 界面形态与安装成本 | 网络抓包与在线 Mock | 数据库与键值存储 | Debug 依赖与正式包影响 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`DroidXRay`** | **内置 15 个 MCP 工具**（含进程内 `ui_perform_action`）+ 自动 `adb forward` 与闪退后自动重连；自动留存崩溃堆栈、最后 20 条日志与 12 条失败请求 | **内置 `113 KB` 电脑浏览器调试台**（`http://localhost:18080`，免装桌面端、8 种语言、真机实时画面 + View/Compose/Flutter） | 完整 OkHttp 报文 + **免重编在线改状态码/Body/延迟** | 自动发现 `databases/`、`files/`、`app_flutter/` 下 SQLite/Room + **SQLCipher** + **一键导出 `.db`**；同屏读写 `SP` + **DataStore** + **腾讯 MMKV** | 仅依赖 `kotlin-stdlib` + `startup-runtime`（零 Compose/SQLite/HTTP 传递依赖）；Debug AAR `< 350 KB`，**正式包 DEX `< 2 KB`**（实测 `+392 B` / `0 B`） |
| **外部 `adb` MCP**（如 `mobile-mcp`） | 外部执行命令、模拟点击截屏，看不到应用进程内部状态 | 无内置可视化面板，依赖截屏与 `uiautomator` XML | 看不到应用内 HTTP 请求 | 需要 Root 或繁琐的 shell 命令 | 无需改动 APK（适合跨 App 做外部自动化点击） |
| **`WormaCeptor`** | 提供部分 MCP 集成，但无自动重连 stdio 桥接 | 手机端 App 内悬浮/内置界面（离开电脑也能看，但不如电脑大屏工作台宽敞） | 支持手机端查看网络请求 | 应用内查看本地数据；缺少 DroidXRay 的腾讯 MMKV + 一键导出 `.db` 组合 | 会在 Debug 构建中引入应用内 UI 覆盖层相关依赖 |
| **`Android-Debug-Database`** | 不支持 MCP 与崩溃留存 | 免装桌面端的网页查看器（已停更 6 年多） | 不支持 | 仅未加密 SQLite 与 `SharedPreferences`（无 DataStore/MMKV/SQLCipher） | 轻量但长期未维护，现代 AndroidX/Gradle 兼容差 |
| **`Chucker`** | 不支持 MCP；仅留存部分网络记录 | 手机通知栏与 App 内页面查看 | 仅查看 OkHttp 报文，不支持在线 Mock | 不支持数据库、键值、沙盒文件或 UI 检查 | 轻量，提供干净的 `no-op` 正式包空壳 |
| **`Flipper`** | 无原生 MCP；进程崩溃即断连 | 需安装和维护厚重的 Electron 桌面端 | 仅查看插件，不支持免重编 Mock | 依赖插件，无统一 DataStore + 腾讯 MMKV + MCP | 需引入原生 C++ / `SoLoader`，易产生构建与依赖冲突 |
| **Android Studio 自带 Inspector** | 不支持 MCP（只能在 IDE 里人工点）；崩溃即断连 | 必须常驻厚重的 Android Studio；Layout Inspector 连接慢 | 只能看，改返回必须改代码重编 | Database Inspector（依赖开着 IDE），不支持腾讯 MMKV | 无需引入 APK 依赖，但电脑资源占用高 |

*延伸阅读：[完整工具对比指南](https://droidxray.pages.dev/zh/alternatives/) · [跨平台接入指南（RN / Expo / Flutter / KMP）](./docs/cross-platform.zh-CN.md) · [实测体积与安全性基准](./docs/benchmarks.md)。*

---

## 会不会影响正式包、拖慢 App 或泄露数据？

- **正式包几乎零体积（`< 2 KB`，实测 `+392 B` / `0 B`）** — `releaseImplementation` 引入的 `droidxray-noop` 是纯空壳：没有任何网络端口、反射、文件读写、后台线程或额外权限；CI 每次都会自动比对正式包 DEX 增量与接口一致性（[实测基准数据](./docs/benchmarks.md) · [验证标准](./docs/07-Golden-Verification.md)）。
- **不会顶翻你项目的依赖版本** — Debug 核心包实测 `345 KB`（`353,370 B`，红线 `<= 350 KB`，支持 Android 6.0 / `API 23`+），只依赖 `kotlin-stdlib` 和 AndroidX `startup-runtime` —— 不引入 Compose、SQLite、Ktor、Netty 或 Gson，避免与宿主项目产生依赖冲突。
- **默认只能通过本机数据线访问** — 默认仅监听手机本地回环地址 `127.0.0.1` 并校验浏览器来源，同一 Wi-Fi 下的其他人无法访问；只有你主动开启局域网模式（`allowLanAccess = true`）时才会放开，并强制要求输入随机一次性口令（详见 [安全说明](./SECURITY.md)）。
- **密码和 Token 自动打码脱敏** — 接口里的 `Authorization`、`Cookie`、`password`、`access_token`、`refresh_token`（以及你自定义的敏感字段）在存入内存或写入崩溃记录前都会自动打码。
- **不卡主线程、不撑爆内存** — 冷启动主线程耗时目标 `< 3 ms`；网络抓包缓存严格封顶 `4 MB`；返回给 AI 的单次数据自动控制在 `32 KB` 以内并支持分页读取，不会刷爆大模型上下文。

---

## 常见问题（FAQ）

### Claude Code、Cursor 或 Codex 调试 Android 用哪个 MCP Server 最好？

取决于你需要**跨应用系统级自动化**还是**看清并操作 App 内部状态**。外部 `adb` MCP（如 `mobile-mcp`）擅长跨 App 或系统权限弹窗点击截屏，但看不到进程内部发生了什么；**DroidXRay** 直接嵌入你的 Debug 进程，让 Claude Code、Cursor、Windsurf、Codex 能一秒读出失败的 OkHttp `401/500` JSON 报文、免重编在线注入 Mock、查改 `databases/`/`files/`/`app_flutter/` 下的 Room/SQLite/SQLCipher 与 `SharedPreferences`/DataStore/腾讯 MMKV、读取融合后的 `View` + Compose + **Flutter** 语义树、在进程内执行点击/滑动/输入（`ui_perform_action`）以及读取上次闪退现场。需要点系统弹窗或跨 App 流程时，配合外部 `adb` 工具即可。

### DroidXRay 能替代 Android-Debug-Database、Flipper、Chucker 和 Stetho 吗？

可以。对日常本地联调而言，DroidXRay 用一个 `< 350 KB` 的 Debug 依赖和内置 `113 KB` 电脑浏览器调试台（`http://localhost:18080`，免装桌面端）把四者合而为一：既接替了已停更 6 年多的 **Android-Debug-Database** 和 **Stetho**（补齐 Room、SQLCipher、DataStore、腾讯 MMKV、沙盒文件和一键导出 `.db`），又彻底摆脱了 **Flipper** 厚重的桌面端与 C++/`SoLoader` 冲突，也比只读抓包的 **Chucker** 多了免重编在线 Mock 和 15 个原生 AI MCP 工具。

### DroidXRay 和 WormaCeptor 这类手机端悬浮调试工具包有什么区别？

像 **WormaCeptor** 这样的手机端内置/悬浮工具包很适合离开电脑时直接在手机屏幕上查看日志和抓包。**DroidXRay** 走的是面向电脑大屏 + AI 编程助手的另一条路线：调试台直接跑在电脑浏览器里（不用在手机小屏上挤着翻 JSON 和数据表），同时 Debug 包绝不向宿主引入 Compose/Material 等 UI 传递依赖（仅 `kotlin-stdlib` + `startup-runtime`），并提供统一的 `SP` + DataStore + 腾讯 MMKV + SQLCipher + 一键导出 `.db`、免重编 OkHttp Mock，以及闪退后自动重连的 `droidxray-mcp-bridge`。

### 支持 React Native、Expo、Flutter 和 Kotlin Multiplatform（KMP）吗？

支持。本地 SQLite（`AsyncStorage` 的 `RKStorage`、`files/SQLite/` 下的 `expo-sqlite`、`WatermelonDB`、`sqflite`、`app_flutter/` 下的 `drift`、`SQLDelight`、`Room KMP`）、`SharedPreferences`/MMKV、沙盒文件、本应用日志、真机实时画面、**Flutter 语义树**（`ui_dump_hierarchy`）以及进程内 **`ui_perform_action`** 全部开箱即用；**React Native / Expo** 加 4 行 `OkHttpClientProvider`（**KMP** 给 Ktor `OkHttp` 加 1 行）即可抓取并在线 Mock 全部接口；**Flutter** 项目把 `profile` 和 `release` 同时指向 `droidxray-noop`（纯 Flutter 的 Dart `http`/`dio` 不经过 Java `OkHttp`，因此 `network_*` 会提示 `UNAVAILABLE`，可用 15 行 `MethodChannel` 把 Riverpod/Bloc/Dio 状态直接暴露给 AI）。详见 [**60 秒跨平台接入指南**](./docs/cross-platform.zh-CN.md)。

### 接入 DroidXRay 会增大正式包体积或引发 Gradle 依赖冲突吗？

不会。正式包接入 `releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")` 后，R8 会剥离全部网络端口、线程、Manifest 声明与内部类 —— CI 实测 `:sample-app` 正式包 DEX 仅增 **`+392 B`**，`:sample-barebone` 为 **`0 B`**（红线 `< 2 KB`，详见 [实测基准数据](./docs/benchmarks.md)）。Debug 包内所有可选三方库（OkHttp、Room/SQLite、DataStore、MMKV、Compose）全部采用 `compileOnly` + 类存在性预检隔离，你项目里没引的库绝不会报错或顶翻版本。

### 调试过程中 App 闪退或重装重启，AI 的 MCP 会话会断开吗？

只要通过 `npx -y droidxray-mcp-bridge` 连接，桥接器会在 App 闪退、重装或重启时自动刷新 `adb forward` 并对新进程重放 MCP `initialize` 握手，Claude Code 或 Cursor 无需重连。重启后直接调用 `logs_query_recent(includeLastCrash = true)`，就能立刻拿到上一次崩溃的完整堆栈、最后 20 条本应用日志和最近 12 条已脱敏的失败请求。

---

## 后续计划与参与贡献

欢迎在 [GitHub Issues](https://github.com/XueHua-s/DroidXRay/issues) 点赞 **👍** 投票你最想要的功能、认领 [`good first issue`](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)，或在 [GitHub Discussions](https://github.com/XueHua-s/DroidXRay/discussions) 交流使用反馈：

- [x] **开箱即用的 AI 排障技能包（[`droidxray-debug`](./skills/droidxray-debug/SKILL.md)）** — 执行 `npx skills add XueHua-s/DroidXRay` 即可安装，内置登录 `401` 排障、在线 Mock、闪退还原、Room/SQLite 与 Compose 布局标准剧本。
- [ ] **Compose 重组次数高亮提示** — 在真机画面与控件树上直观标出频繁重绘的 Compose 组件。
- [ ] **Proto DataStore 与 GraphQL / Protobuf 报文解析** — 支持结构化查看二进制协议内容。
- [ ] **多进程与内嵌 WebView 调试** — 支持查看 `:remote` 子进程，以及 App 内 WebView 的控制台报错和本地存储。

**本地从源码编译与运行检查**（需 `JDK 21`、`Android SDK 35`、`Node.js >= 22.12.0`、`pnpm 10+`）：

```bash
pnpm install --frozen-lockfile && pnpm check && ./gradlew check verifyReleaseZeroFootprint verifyMavenPomPurity
```

- **更多文档：** [免连真机在线试玩](https://droidxray.pages.dev/demo/?lang=zh-CN) · [中文官网](https://droidxray.pages.dev/zh/) · [实测体积与安全基准](./docs/benchmarks.md) · [跨平台接入指南（RN / Expo / Flutter / KMP）](./docs/cross-platform.zh-CN.md) · [AI 技能包（`droidxray-debug`）](./skills/droidxray-debug/SKILL.md) · [架构与设计文档（`docs/01`–`08`）](./docs/README.md) · [编码规范（AGENTS.md）](./AGENTS.md) · [贡献指南](./CONTRIBUTING.md) · [发布指南](./docs/releasing.md) · [安全策略](./SECURITY.md) · [更新日志](./CHANGELOG.md) · [行为准则](./CODE_OF_CONDUCT.md) · [第三方开源声明](./THIRD_PARTY_NOTICES.md) · [llms.txt](./llms.txt)（[在线版](https://droidxray.pages.dev/llms.txt)） · [llms-full.txt](./llms-full.txt) · [沙盒场景目录 JSON](https://droidxray.pages.dev/demo/catalog.json) · [Glama MCP](https://glama.ai/mcp/servers/XueHua-s/DroidXRay) · [Glama MCP Inspector](https://glama.ai/mcp/inspector)

## 开源许可证

基于 Apache License 2.0 开源，详见 [LICENSE](./LICENSE) 与 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
