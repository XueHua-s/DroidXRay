<div align="center">

<img src="./docs/assets/icon.svg" width="112" height="112" alt="DroidXRay 图标">

# DroidXRay

<p><strong>给 Claude Code、Cursor 和浏览器装上 Android 真机「进程内透视眼」。</strong></p>

<p>一行 <code>debugImplementation</code>，即可直连失败的 OkHttp 报文与免重编在线 Mock、Room/SQLite、DataStore/MMKV/SP、沙盒文件、跨崩溃现场留存及真机 View/Compose 语义树 —— 免 Root、零三方运行时依赖、Release 包 DEX 增量 <code>&lt; 2 KB</code>。</p>

<p><a href="#它能做什么四大核心亮点">核心亮点</a> · <strong><a href="#30-秒开箱即用">30 秒开箱即用</a></strong> · <a href="#七面板工作台与-14-个内置-mcp-工具">七面板与 14 个 MCP 工具</a> · <a href="#横向对比">横向对比</a> · <a href="#安全与零残留保证">安全与零残留</a> · <a href="./docs/README.md">架构与规格</a> · <a href="./docs/releasing.md">发布指南</a> · <a href="https://github.com/XueHua-s/DroidXRay/discussions">社区讨论</a></p>

<p><a href="./README.md">English</a> · <a href="./README.zh-CN.md">简体中文</a></p>

[![开源许可证：Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](./LICENSE)
[![Android API 23+](https://img.shields.io/badge/Android_API-23%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/01-PRD-and-Scope.md)
[![Release 零残留](https://img.shields.io/badge/Release_Footprint-%3C_2_KB_DEX-10B981?style=flat-square)](./docs/07-Golden-Verification.md)
[![内嵌单文件 Web 调试台](https://img.shields.io/badge/Embedded_Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](./web-console)
[![MCP Streamable HTTP](https://img.shields.io/badge/MCP-Streamable_HTTP-6366F1?style=flat-square)](./docs/06-Domain-Contracts-Spec.md)
[![npm @droidxray/mcp-stdio-bridge](https://img.shields.io/badge/npm-%40droidxray%2Fmcp--stdio--bridge-CB3837?style=flat-square&logo=npm&logoColor=white)](./tools/mcp-stdio-bridge)
[![新手友好 Issue](https://img.shields.io/github/issues/XueHua-s/DroidXRay/good%20first%20issue?style=flat-square&label=good%20first%20issues&color=7c3aed)](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)

<br>

<img src="./docs/assets/demo.gif" width="880" alt="DroidXRay 连接真实 USB Android 手机实录：真机实时画面与 Compose/View 布局检查器、OkHttp 401/500 抓包与在线 Mock、SQLite 工作台、SP/DataStore/MMKV 统一键值检视及六大探针概览">

</div>

---

## 它能做什么？（四大核心亮点）

写前端时，AI 编程助手有 Chrome DevTools MCP，能自己查接口报错、看本地存储、审视实时 DOM。写 Android 时，AI 却一直被挡在进程外“半盲”排障 —— 只能靠慢吞吞的 `adb` 截屏和混杂全系统噪音的 Logcat 连蒙带猜。

- **AI 编程助手的 `0.2s` 进程内透视眼（`14` 个内置 MCP 工具）** — 让 Claude Code、Cursor、Codex 直接拉取失败的 OkHttp `401/500` 完整报文、查询与修改 Room/SQLite 及腾讯 MMKV / DataStore / `SharedPreferences`、读写沙盒文件、导出 `View` + **Jetpack Compose Semantics** 融合语义树（`< 8 ms`），彻底告别慢速截屏盲猜。
- **`113 KB` 浏览器即开即用的三合一现代调试台（`http://localhost:18080`）** — 把现代版 `Android-Debug-Database`（8.6k★ 已停更）+ `Chucker` + **真机实时画面布局检查器**浓缩进 `113 KB` 单文件网页并直接内嵌于 App（内置 `8` 种界面语言与浅/深色主题，零桌面客户端安装、零原生 C++ `.so` 冲突）。
- **`0s` 免重编在线 HTTP Mock 与跨崩溃现场留存** — 运行时动态改写接口状态码、JSON 响应体与延迟，**`0` 秒免 Gradle 重编**即刻生效；未捕获致崩堆栈、最后 20 条当前进程日志与最近 12 条失败请求自动落盘留存，配合 `npx @droidxray/mcp-stdio-bridge` 在崩溃或重装后无感重连。
- **宿主免崩零依赖架构与 `< 2 KB` Release 零残留** — 零强制第三方传递依赖（纯 `java.net.ServerSocket` + `org.json` 自研微内核），可选 SDK 桥接全量 `compileOnly` 物理隔离（未引库绝不抛 `NoClassDefFoundError`），敏感 Token/密码落盘前自动脱敏，Release 包切换 `droidxray-noop` 空壳实现 `< 2 KB` DEX 零泄漏。

> **5 秒真实排障闭环：** 真机上点击「登录」毫无反应 → 直接对 Claude Code 说：*“刚点登录没反应，连 DroidXRay 查下原因并修好。”*
> - **`0.2s` 秒级抓出真凶：** AI 调用 `network_list_recent` 与 `kv_list_stores_and_keys`，当场抓出 `GET /api/v1/profile` 返回的 `401 {"code":"TOKEN_EXPIRED","message":"refresh_token is empty in MMKV auth_store"}`，并确认腾讯 MMKV（`auth_store`）里 `refresh_token` 为空。
> - **`0s` 免重编现场验证：** AI 修复刷新逻辑代码的同时，调用 `network_upsert_mock_rule` 在线注入 `200 OK` Mock 响应，无需等待 Gradle 重新编译，即可在真机上立刻验证登录恢复流程。

---

## 30 秒开箱即用

### 1. 在 `app/build.gradle.kts` 引入依赖

**0 行 Kotlin 代码侵入** —— 启动 Debug 包后，基于 AndroidX App Startup 在 `127.0.0.1:18080` 自动挂载 **Room/SQLite**、**SharedPreferences**、**腾讯 MMKV**、**沙盒文件系统**、**单进程日志与崩溃取证**以及 **真机画面 + View/Compose 语义树**：

```kotlin
dependencies {
    debugImplementation("io.github.droidxray:droidxray:0.1.0")
    releaseImplementation("io.github.droidxray:droidxray-noop:0.1.0")
}
```

需要同时开启 **OkHttp `401/500` 报文抓包与 `0s` 免重编在线 HTTP Mock**？加一行拦截器即可（Release 包下自动编译为无状态直通空操作）：

```kotlin
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()
```

### 2. 单一端口 `127.0.0.1:18080` 同时解锁两大能力

**面向人类开发者 — 浏览器调试工作台（`http://localhost:18080`）：**

```bash
adb forward tcp:18080 tcp:18080
# 桌面浏览器直接打开 http://localhost:18080（免装任何客户端）
```

**面向 AI 编程助手 — Claude Code、Cursor、Windsurf 与 Codex：**

[`@droidxray/mcp-stdio-bridge`](./tools/mcp-stdio-bridge)（`Node.js >= 22.12`，零第三方 npm 依赖）会**自动执行 `adb forward`**，并在 App 崩溃或重装重启后无感恢复 MCP 会话：

```bash
claude mcp add droidxray -- npx -y @droidxray/mcp-stdio-bridge --url http://127.0.0.1:18080/mcp
```

**Cursor**、**Windsurf** 或 **Claude Desktop**（`mcp.json`）：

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

*（不想走 `npx` 桥接？执行 `adb forward tcp:18080 tcp:18080` 后，也可通过原生 MCP Streamable HTTP 直连：`claude mcp add --transport http droidxray http://localhost:18080/mcp`。）*

### 3. 可选进阶：DataStore、SQLCipher、自定义 MCP 工具与多设备参数

<details>
<summary><strong>展开可选 SDK 桥接、局域网/脱敏配置与多设备 CLI 参数</strong></summary>

所有可选生态桥接均按 `compileOnly` 物理隔离在独立门面类（`DroidXRayOkHttp`、`DroidXRayDataStore`、`DroidXRaySqlite`）—— 宿主未引入对应库绝不抛 `NoClassDefFoundError`，Release 包下全部为空操作（[完整 Kotlin API](./docs/02-Public-API-and-DX.md)）：

```kotlin
DroidXRayDataStore.register("user_prefs", context.userPreferencesDataStore)        // Jetpack Preferences DataStore
DroidXRaySqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase) // SQLCipher 加密 / 内存数据库
DroidXRay.configure { allowLanAccess = false; redactHeaders("X-Api-Key"); redactJsonKeys("secret") }
DroidXRay.registerCustomTool("app_switch_env", "切换测试/预发环境") { """{"ok":true}""" }
```

多台真机/模拟器同时连接时指定设备（`--serial`），或开启 `allowLanAccess = true` 后跨局域网 Wi-Fi 鉴权连接（`--token`）：

```bash
npx -y @droidxray/mcp-stdio-bridge --url http://127.0.0.1:18080/mcp --serial emulator-5554
npx -y @droidxray/mcp-stdio-bridge --url http://192.168.1.42:18080/mcp --token <lan-bearer-token>
```

</details>

---

## 七面板工作台与 14 个内置 MCP 工具

单一进程内服务（默认 `127.0.0.1:18080`，端口冲突时在 `18080..18099` 自动顺延）同时驱动 **`113 KB` 七面板浏览器工作台**（内置 `8` 种界面语言与浅/深色主题）和 **14 个内置标准 MCP 工具**（[完整 JSON Schema](./docs/06-Domain-Contracts-Spec.md)）：

| 调试域 | 七面板浏览器工作台（`http://localhost:18080`） | 14 个内置标准 MCP 工具（`/mcp`） |
| --- | --- | --- |
| **全局概览与自定义工具** | **1. Overview & Live MCP Topology** — PID、前台 Activity、JVM 堆水位、六大探针矩阵、MCP 实时拓扑与自定义工具执行器 | `app_get_overview` + `DroidXRay.registerCustomTool(...)` |
| **网络抓包与在线 Mock** | **2. Network & Mock Studio** — SSE 实时瀑布流、脱敏 Header/JSON 报文与 `0s` 免重编动态修改状态码/Body/延迟的 Mock 编辑器 | `network_list_recent`, `network_get_detail`, `network_upsert_mock_rule`, `network_remove_mock_rules` |
| **SQLite / Room 数据库** | **3. SQLite Studio** — 自动发现数据库 + SQLCipher、DDL 检视、安全只读 SQL、行内编辑与**一键被动 WAL 检查点 `.db` 导出** | `db_inspect_schema`, `db_execute_query`, `db_execute_mutation` |
| **统一键值存储** | **4. Unified KV Inspector** — 同屏检索与原地修改 `SharedPreferences`、**Jetpack Preferences DataStore** 与 **腾讯 MMKV** | `kv_list_stores_and_keys`, `kv_mutate_entry` |
| **沙盒文件系统** | **5. Sandbox Files** — 安全浏览 `filesDir` / `cacheDir` / `externalFilesDir`，支持拖拽上传二进制文件、一键下载与文本/Hex 预览 | `fs_list_or_read`, `fs_write_or_delete` |
| **真机画面与 UI 语义树** | **6. Live Screen & Layout Inspector** — `PixelCopy` WebP 真机实时画面（API 26+）叠加 `View` + **Compose Semantics** 交互热区框 | `ui_dump_hierarchy` |
| **单进程日志与崩溃取证** | **7. Single-PID Logs & Crash Forensics** — 零噪音当前 PID 日志流 + **跨崩溃留存**致崩堆栈、最后 20 条日志与最近 12 条失败 OkHttp 请求 | `logs_query_recent`（`includeLastCrash = true`） |

---

## 横向对比

| 对比维度 | `DroidXRay`（进程内直连） | 外部 `adb` 类 MCP | `Android-Debug-Database` | AS App Inspection / Flipper |
| --- | --- | --- | --- | --- |
| **AI 编程助手 MCP（`/mcp`）** | 原生 Streamable HTTP + 免克隆 `npx` 桥接（自动 `adb forward` 与崩溃重连） | 仅限外部 Shell 与慢速截屏 | 不支持 | 不支持（仅限人工图形界面） |
| **OkHttp 报文与在线 Mock** | 脱敏请求/响应体 + `0s` 免重编动态注入状态码、Body 与延迟规则 | 看不到进程内 HTTP 报文 | 不支持 | 仅只读（AS）或桌面端 + C++ 膨胀（Flipper） |
| **SQLite / Room 与 `.db` 导出** | 自动发现 + SQLCipher + 安全 SQL + 一键被动 WAL 检查点导出 `.db` | 依赖 Root 或脆弱的 `run-as` 管道 | 仅非加密 SQLite（已停更 6 年+） | 强绑定打开 Android Studio |
| **统一键值（`SP` + DataStore + MMKV）** | 三大引擎同屏检索与类型安全读写（MCP + 网页同步） | 不支持 | 仅 `SharedPreferences` | 视图割裂，不支持腾讯 MMKV |
| **真机画面与 View/Compose 语义树** | `PixelCopy` WebP 真机画面 + `View` 与 **Compose Semantics**（`< 8 ms` 采集） | 慢速 `uiautomator` XML 与全屏 PNG | 不支持 | Layout Inspector 连接重、耗资源 |
| **跨崩溃现场留存** | 未捕获堆栈 + 最后 20 条 PID 日志 + 最近 12 条失败 OkHttp 请求跨崩溃留存 | 混杂全系统噪音的 `adb logcat` | 不支持 | 进程退出即断连 |
| **宿主安全与 Release 体积** | `0` 三方运行时依赖、`compileOnly` 隔离、**Release DEX 增量 `< 2 KB`** | 外部宿主机进程 | 旧版 AGP 兼容隐患 | 强绑定 IDE 或引入庞大原生 `.so` |

---

## 安全与零残留保证

- **Release DEX `< 2 KB` 与双包 `.api` 100% 字节级镜像** — `:droidxray-noop` 不含任何 Socket、反射、磁盘 I/O、线程、权限或清单组件声明；CI 强制校验 `.api` 二进制一致与 R8 DEX 增量 `< 2 KB`（[黄金测试验收](./docs/07-Golden-Verification.md)、[工程质量门禁](./docs/08-Engineering-Guardrails.md)）。
- **零强制三方依赖与 `compileOnly` 物理隔离** — `:droidxray`（AAR `<= 350 KB`，兼容 Android `API 23`–`36`）运行时仅依赖 `kotlin-stdlib` + `androidx.startup:startup-runtime`（自研 `java.net.ServerSocket` + `org.json`）；可选 SDK 经 `ClassPresenceGate` 安全降级。
- **本地回环绑定、防 DNS Rebinding 与局域网 Bearer 鉴权** — 默认仅绑定 `127.0.0.1` 并拦截非本地 `Host`/`Origin` 请求头（`403`）；显式开启 `allowLanAccess = true` 时对非回环请求强制校验 128 位 `SecureRandom` Bearer Token（`401`，详见 [SECURITY.md](./SECURITY.md)）。
- **落盘前敏感凭据自动脱敏** — 数据进入内存环形缓冲或崩溃快照前，自动遮罩 `Authorization`、`Cookie`、`Set-Cookie`、`password`、`access_token`、`refresh_token` 及自定义敏感字段。
- **严苛延迟、内存与大模型上下文预算** — 冷启动主线程投递 `< 3 ms`、UI 树采集目标 `< 8 ms`（`1500 ms` 硬超时）、常驻内存 `<= 8 MB`（OkHttp 环形缓存 `4 MB` 封顶），单次 MCP 返回严格 `<= 32 KB` 结构化截断并附带分页游标。

---

## 路线图与开源社区

欢迎在 [GitHub Issues](https://github.com/XueHua-s/DroidXRay/issues) 点赞 **👍**、认领 [`good first issue`](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)，或前往 [GitHub Discussions](https://github.com/XueHua-s/DroidXRay/discussions) 交流分享：

- [ ] **Compose 重组次数热力图（零 ASM 插桩）** — 按需开启运行时重组计数，在 `ui_dump_hierarchy` 与真机画面覆盖层定位高频重组节点。
- [ ] **Schema 感知的 Proto DataStore 与 GraphQL / Protobuf 解码** — 支持可选注册 Descriptor 与结构化报文展示。
- [ ] **多进程与混合 WebView 探针** — 自动发现 `:remote` 子进程，检视内嵌 WebView 控制台报错与 DOM 存储。
- [ ] **开箱即用的 Agent 排障技能包（`droidxray-debug`）** — 支持 `npx skills add` 一键安装鉴权、崩溃归因与回归验证工作流。

**从源码构建与完整门禁校验**（需 `JDK 21`、`Android SDK 35`、`Node.js >= 22.12.0`、`pnpm 10+`）：

```bash
pnpm install --frozen-lockfile && pnpm check && ./gradlew check verifyReleaseZeroFootprint verifyMavenPomPurity
```

- **架构与社区规范：** [架构与规格文档（`docs/01`–`08`）](./docs/README.md) · [AGENTS.md](./AGENTS.md) · [贡献指南](./CONTRIBUTING.md) · [发布指南](./docs/releasing.md) · [安全策略](./SECURITY.md) · [更新日志](./CHANGELOG.md) · [行为准则](./CODE_OF_CONDUCT.md) · [第三方开源声明](./THIRD_PARTY_NOTICES.md)

## 开源许可证

Apache License 2.0，详见 [LICENSE](./LICENSE) 与 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
