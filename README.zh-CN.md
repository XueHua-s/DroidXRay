<div align="center">

<img src="./docs/assets/icon.svg" width="112" height="112" alt="DroidXRay 图标">

# DroidXRay

<p><strong>让 Claude Code、Cursor 和浏览器直接调试正在运行的 Android App。</strong></p>

<p>不用再靠慢吞吞的截屏和刷屏日志猜 Bug。加一行依赖启动 Debug 包，就能直接看接口报错、在线改接口返回（不用重新编译）、查改本地数据库与缓存、实时看手机画面和布局 —— 免 Root，正式包几乎零体积。</p>

<p><a href="#它能帮你做什么">能做什么</a> · <strong><a href="#30-秒快速上手">30 秒快速上手</a></strong> · <a href="./docs/cross-platform.zh-CN.md">React Native / Flutter / KMP</a> · <a href="https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray">Maven Central</a> · <a href="https://www.npmjs.com/package/droidxray-mcp-bridge">npm 包</a> · <a href="https://github.com/XueHua-s/DroidXRay/releases">Releases</a> · <a href="#功能一览">功能一览</a> · <a href="#和其他调试工具什么区别">工具对比</a> · <a href="#会不会影响正式包拖慢-app-或泄露数据">安全性与体积</a> · <a href="./docs/README.md">架构文档</a> · <a href="./docs/releasing.md">发布指南</a> · <a href="https://github.com/XueHua-s/DroidXRay/discussions">社区讨论</a></p>

<p><a href="./README.md">English</a> · <a href="./README.zh-CN.md">简体中文</a></p>

[![Maven Central 版本](https://img.shields.io/maven-central/v/io.github.xuehua-s/droidxray?style=flat-square&color=2563EB&label=Maven%20Central)](https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray)
[![npm 版本](https://img.shields.io/npm/v/droidxray-mcp-bridge?style=flat-square&logo=npm)](https://www.npmjs.com/package/droidxray-mcp-bridge)
[![开源许可证：Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](./LICENSE)
[![Android API 23+](https://img.shields.io/badge/Android_API-23%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/01-PRD-and-Scope.md)
[![正式包体积增量](https://img.shields.io/badge/Release_DEX-%3C_2_KB-10B981?style=flat-square)](./docs/07-Golden-Verification.md)
[![内置网页调试台](https://img.shields.io/badge/Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](./web-console)
[![MCP 协议直连](https://img.shields.io/badge/MCP-Claude_%2F_Cursor-6366F1?style=flat-square)](./docs/06-Domain-Contracts-Spec.md)
[![新手友好 Issue](https://img.shields.io/github/issues/XueHua-s/DroidXRay/good%20first%20issue?style=flat-square&label=good%20first%20issues&color=7c3aed)](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)

<br>

<img src="./docs/assets/demo.gif" width="880" alt="DroidXRay 连接真实 USB Android 手机演示：手机实时画面与页面布局框、OkHttp 401/500 接口报错与在线改返回值、SQLite 数据库表管理、SP/DataStore/MMKV 键值查看与修改">

</div>

---

## 它能帮你做什么？

平时用 AI 写网页，AI 可以直接看浏览器控制台里的接口报错、本地存储和页面结构。但写 Android 时，AI 看不到 App 内部发生了什么，只能反复截屏、翻一大堆系统日志去猜。**DroidXRay 把一套轻量的调试服务直接放进了你的 Debug 包里：**

- **让 AI 直接读懂 App 内部状态** — Claude Code、Cursor、Codex 可以直接读取失败的接口报文（OkHttp `401/500`）、查改本地数据库（Room / SQLite）和缓存键值（SharedPreferences / DataStore / 腾讯 MMKV）、读写沙盒文件、查看当前页面控件结构（View / Compose）。
- **电脑浏览器打开就能当可视化调试台** — 不用装任何桌面客户端，浏览器打开 `http://localhost:18080` 就能看网络请求瀑布流、像表格一样查改数据库、实时看真机画面和控件边框（自带简繁中、英、日、韩等 8 种语言与深浅色主题）。
- **改接口返回不用等重新编译，闪退了也能查现场** — 随时在网页上或让 AI 动态修改某个接口的状态码、返回 JSON 和耗时延迟，立刻生效；就算 App 刚发生崩溃退出，崩溃堆栈、最后 20 条本应用日志和最近 12 条失败请求也会自动保留下来。
- **接入省心，绝不污染正式包** — Debug 包不强绑任何第三方网络或 JSON 库，你项目里没用到的库（比如没引 MMKV 或 Compose）绝不会报错；正式版使用配套空壳包 `droidxray-noop`，打出来的正式包体积增加不到 `2 KB`。

> **举个日常排障的真实例子：** 你在真机上点「登录」按钮没反应，直接对 Claude Code 说：*“刚点登录没反应，连 DroidXRay 帮我查下原因并修好。”*
> - **一秒定位原因：** AI 自动查到 `/api/v1/profile` 接口返回了 `401`（提示 Token 过期），同时查出本地 MMKV 里的 `refresh_token` 是空的。
> - **不用等编译就能现场验证：** AI 一边帮你修好刷新 Token 的代码，一边先在线把该接口临时 Mock 成返回 `200 OK`，不用等 Gradle 重新编译，当场就能在手机上跑通后续页面。

---

## 30 秒快速上手

> **在用 React Native、Expo、Flutter、Kotlin Multiplatform（KMP）或 Capacitor？** 直接看 [**跨平台 Android 真机 60 秒接入指南 →**](./docs/cross-platform.zh-CN.md)。
> 本地数据库（`AsyncStorage` / `sqflite` / `SQLDelight`）、`SharedPreferences` / MMKV、沙盒文件、应用日志和真机实时画面开箱即用；React Native 加 4 行代码（KMP `Ktor` 加 1 行）即可抓取并在线 Mock 所有 `fetch` / `axios` 接口。

### 第一步：加两行依赖

支持 **Android 6.0+（`API 23+`）** 与 **Kotlin `2.0+`**。在 `app/build.gradle.kts` 中加入依赖，**不用写任何初始化代码** —— 安装并打开 Debug 版 App 后，数据库、SP/MMKV 存储、沙盒文件、本应用日志和真机画面布局功能就会自动就绪：

```kotlin
dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:0.1.0")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.0")
}
```

*（想直接通过 JitPack 拉取 GitHub 最新 `main` 构建？在 `settings.gradle.kts` 的 `repositories` 中加上 `maven("https://jitpack.io")`，再改用 `com.github.XueHua-s.DroidXRay:droidxray:main-SNAPSHOT` 与 `com.github.XueHua-s.DroidXRay:droidxray-noop:main-SNAPSHOT` 即可。）*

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

浏览器网页（默认端口 `18080`，被占用时会自动顺延到 `18081..18099`）和 AI 助手共用同一套实时数据，包含 **7 个可视化面板**与 **14 个内置 AI 工具**（[查看详细接口参数](./docs/06-Domain-Contracts-Spec.md)）：

| 模块 | 浏览器可视化面板（`http://localhost:18080`） | AI 助手可调用的工具（MCP） |
| --- | --- | --- |
| **应用概览与自定义动作** | 查看进程号、当前页面 Activity、内存占用、各模块状态，以及一键运行自定义调试动作 | `app_get_overview` + `DroidXRay.registerCustomTool(...)` |
| **网络抓包与在线 Mock** | 实时查看请求/响应头与格式化 JSON，随时在线修改接口状态码、返回内容和延迟（免重编） | `network_list_recent`, `network_get_detail`, `network_upsert_mock_rule`, `network_remove_mock_rules` |
| **数据库管理（SQLite / Room）** | 自动发现本地数据库、查看表结构、执行查询、行内直接改数据，支持**一键导出 `.db` 文件** | `db_inspect_schema`, `db_execute_query`, `db_execute_mutation` |
| **键值存储（SP / DataStore / MMKV）** | 在同一个页面搜索、新增、修改 `SharedPreferences`、**DataStore** 与 **腾讯 MMKV** | `kv_list_stores_and_keys`, `kv_mutate_entry` |
| **应用沙盒文件** | 浏览应用私有目录（`filesDir` / `cacheDir` 等），支持拖拽上传、下载文件及文本/十六进制预览 | `fs_list_or_read`, `fs_write_or_delete` |
| **真机画面与页面布局** | 实时投射手机当前画面（Android 8.0+），并在画面上高亮框出传统 `View` 与 **Compose** 控件层级 | `ui_dump_hierarchy` |
| **本应用日志与闪退记录** | 只看当前 App 自己的干净日志（过滤系统刷屏噪音），并保留上一次闪退的堆栈与失败请求 | `logs_query_recent`（`includeLastCrash = true`） |

---

## 和其他调试工具什么区别？

| 对比项 | `DroidXRay` | 普通 `adb` 脚本 / 外部 MCP | `Android-Debug-Database` | Android Studio 自带 Inspector |
| --- | --- | --- | --- | --- |
| **给 Claude Code / Cursor 用** | 原生支持，自动端口转发，App 闪退重启自动重连 | 只能外部敲命令和慢速截屏，看不到内部报错 | 不支持 | 不支持（只能在 IDE 里人工点） |
| **抓接口报错 & 在线改返回值** | 直接看请求/响应 JSON，支持免重编在线 Mock | 完全看不到应用内网络报文 | 不支持 | 只能看，改返回需要改代码重编 |
| **查改数据库 & 导出 `.db`** | 自动发现数据库 + 支持加密库 + 一键完整导出 `.db` | 需要 Root 或繁琐命令拷贝 | 仅支持未加密库（已停更 6 年多） | 必须一直开着厚重的 Android Studio |
| **查改本地缓存键值** | `SharedPreferences` + `DataStore` + **腾讯 MMKV** 同屏读写 | 不支持 | 只支持 `SharedPreferences` | 不支持腾讯 MMKV |
| **看真机画面与 Compose 布局** | 网页直接看真机实时画面 + `View` / **Compose** 控件树 | 靠 `uiautomator` 导出慢，看不懂 Compose 语义 | 不支持 | Layout Inspector 连接慢、占内存高 |
| **App 闪退后查死因** | 崩溃堆栈、最后 20 条日志和最近 12 条失败请求自动留存 | 混在全手机几万行系统日志里难找 | 不支持 | 进程一死连接就断 |

---

## 会不会影响正式包、拖慢 App 或泄露数据？

- **正式包几乎零体积（`< 2 KB`）** — `releaseImplementation` 引入的 `droidxray-noop` 是纯空壳：没有任何网络端口、反射、文件读写、后台线程或额外权限；CI 每次都会自动比对正式包体积与接口一致性（[验证标准](./docs/07-Golden-Verification.md)）。
- **不会顶翻你项目的依赖版本** — Debug 核心包体积不到 `350 KB`（支持 Android 6.0 / `API 23` 及以上），只依赖 Kotlin 标准库和 AndroidX `App Startup`，不引入 Ktor、Netty、Gson 等第三方库，避免与宿主项目产生版本冲突。
- **默认只能通过本机数据线访问** — 默认仅监听手机本地回环地址 `127.0.0.1` 并校验浏览器来源，同一 Wi-Fi 下的其他人无法访问；只有你主动开启局域网模式（`allowLanAccess = true`）时才会放开，并强制要求输入随机一次性口令（详见 [安全说明](./SECURITY.md)）。
- **密码和 Token 自动打码脱敏** — 接口里的 `Authorization`、`Cookie`、`password`、`access_token`、`refresh_token`（以及你自定义的敏感字段）在存入内存或写入崩溃记录前都会自动打码。
- **不卡主线程、不撑爆内存** — 冷启动主线程耗时 `< 3 ms`；网络抓包缓存严格封顶 `4 MB`；返回给 AI 的单次数据自动控制在 `32 KB` 以内并支持分页读取，不会刷爆大模型上下文。

---

## 后续计划与参与贡献

欢迎在 [GitHub Issues](https://github.com/XueHua-s/DroidXRay/issues) 点赞 **👍** 投票你最想要的功能、认领 [`good first issue`](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)，或在 [GitHub Discussions](https://github.com/XueHua-s/DroidXRay/discussions) 交流使用反馈：

- [ ] **Compose 重组次数高亮提示** — 在真机画面与控件树上直观标出频繁重绘的 Compose 组件。
- [ ] **Proto DataStore 与 GraphQL / Protobuf 报文解析** — 支持结构化查看二进制协议内容。
- [ ] **多进程与内嵌 WebView 调试** — 支持查看 `:remote` 子进程，以及 App 内 WebView 的控制台报错和本地存储。
- [ ] **开箱即用的 AI 排障技能包（`droidxray-debug`）** — 一键给 AI 装上常见登录鉴权、闪退排查与接口联调经验。

**本地从源码编译与运行检查**（需 `JDK 21`、`Android SDK 35`、`Node.js >= 22.12.0`、`pnpm 10+`）：

```bash
pnpm install --frozen-lockfile && pnpm check && ./gradlew check verifyReleaseZeroFootprint verifyMavenPomPurity
```

- **更多文档：** [跨平台接入指南（RN / Expo / Flutter / KMP）](./docs/cross-platform.zh-CN.md) · [架构与设计文档（`docs/01`–`08`）](./docs/README.md) · [编码规范（AGENTS.md）](./AGENTS.md) · [贡献指南](./CONTRIBUTING.md) · [发布指南](./docs/releasing.md) · [安全策略](./SECURITY.md) · [更新日志](./CHANGELOG.md) · [行为准则](./CODE_OF_CONDUCT.md) · [第三方开源声明](./THIRD_PARTY_NOTICES.md) · [llms.txt](./llms.txt) · [llms-full.txt](./llms-full.txt) · [Glama MCP](https://glama.ai/mcp/servers/XueHua-s/DroidXRay) · [Glama MCP Inspector](https://glama.ai/mcp/inspector)

## 开源许可证

基于 Apache License 2.0 开源，详见 [LICENSE](./LICENSE) 与 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
