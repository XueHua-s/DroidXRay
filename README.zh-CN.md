<div align="center">

<img src="./docs/assets/icon.svg" width="112" height="112" alt="DroidXRay 图标">

# DroidXRay

<p><strong>一行 <code>debugImplementation</code> 嵌入 Android Debug 进程的 Chrome DevTools MCP 与 113 KB 三合一 Web 调试台 —— 免 Root、零字节码插桩、Release 包 DEX 增量 <code>&lt; 2 KB</code>。</strong></p>

<p><strong><a href="#30-秒开箱即用">30 秒开箱即用</a></strong> · <a href="#核心能力一览">核心能力</a> · <a href="#为什么选择-droidxray">对比优势</a> · <a href="#零残留与安全护栏">零残留与安全</a> · <a href="./docs/README.md">架构与规格</a> · <a href="./docs/releasing.md">发布指南</a> · <a href="https://github.com/XueHua-s/DroidXRay/discussions">社区讨论</a></p>

<p><a href="./README.md">English</a> · <a href="./README.zh-CN.md">简体中文</a></p>

[![开源许可证：Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](./LICENSE)
[![Android API 23+](https://img.shields.io/badge/Android_API-23%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/01-PRD-and-Scope.md)
[![Release 零残留](https://img.shields.io/badge/Release_Footprint-%3C_2_KB_DEX-10B981?style=flat-square)](./docs/07-Golden-Verification.md)
[![内嵌单文件 Web 调试台](https://img.shields.io/badge/Embedded_Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](./web-console)
[![MCP Streamable HTTP](https://img.shields.io/badge/MCP-Streamable_HTTP-6366F1?style=flat-square)](./docs/06-Domain-Contracts-Spec.md)
[![npm @droidxray/mcp-stdio-bridge](https://img.shields.io/badge/npm-%40droidxray%2Fmcp--stdio--bridge-CB3837?style=flat-square&logo=npm&logoColor=white)](./tools/mcp-stdio-bridge)
[![新手友好 Issue](https://img.shields.io/github/issues/XueHua-s/DroidXRay/good%20first%20issue?style=flat-square&label=good%20first%20issues&color=7c3aed)](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)

<br>

<img src="./docs/assets/demo.gif" width="880" alt="DroidXRay 连接真实 Android 真机实录演示：MCP 实时节点拓扑、自定义工具执行器、真机实时画面与 Compose/View 布局检查器、OkHttp 401/500 抓包与在线 Mock，以及 SQLite/KV 调试工作台">

</div>

---

## 30 秒开箱即用

### 1. 在 `app/build.gradle.kts` 添加 1 行依赖

**0 行 Kotlin 代码侵入** —— 启动 Debug 应用后，基于 AndroidX App Startup 在 `127.0.0.1:18080` 自动挂载 **Room/SQLite**、**SharedPreferences**、**腾讯 MMKV**、**沙盒文件系统**、**单进程日志与崩溃取证**以及 **View + Jetpack Compose 语义树**：

```kotlin
dependencies {
    debugImplementation("io.github.droidxray:droidxray:0.1.0")
    releaseImplementation("io.github.droidxray:droidxray-noop:0.1.0")
}
```

### 2. 打开浏览器调试台或连接 Claude Code / Cursor

**方式 A — 免克隆 `npx` 自动重连桥接（零仓库克隆、自动 `adb forward` + 崩溃重装自愈重连）：**

[`@droidxray/mcp-stdio-bridge`](./tools/mcp-stdio-bridge)（`Node.js >= 22.12`，零第三方 npm 依赖）自动维护 `adb forward`，并在 App 崩溃或重装重启后无感恢复 MCP 会话（多设备传 `--serial <序列号>`，局域网传 `--token <bearer>`）：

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

**方式 B — 浏览器工作台与原生 Streamable HTTP 直连（`/mcp`）：**

```bash
adb forward tcp:18080 tcp:18080
# 桌面浏览器打开三合一 Web 调试工作台：http://localhost:18080
# 或通过 MCP Streamable HTTP 直连：   http://localhost:18080/mcp
claude mcp add --transport http droidxray http://localhost:18080/mcp
```

> **直接对 AI 说：** *“刚在真机点登录没反应，帮我查下最近的失败接口和本地存储，定位并修好代码。”*

### 3. 可选增强：挂载 OkHttp 抓包/Mock、DataStore 与自定义工具

可选生态桥接均按 `compileOnly` 物理隔离在独立门面类（`DroidXRayOkHttp`、`DroidXRayDataStore`、`DroidXRaySqlite`）—— 未引入对应 SDK 绝不抛 `NoClassDefFoundError`，Release 包全部编译为空操作（[完整 Kotlin API](./docs/02-Public-API-and-DX.md)）：

```kotlin
val okHttp = OkHttpClient.Builder().addInterceptor(DroidXRayOkHttp.interceptor()).build() // 抓包 + 在线 HTTP Mock
DroidXRayDataStore.register("user_prefs", context.userPreferencesDataStore)               // Jetpack Preferences DataStore
DroidXRaySqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase)        // SQLCipher 加密 / 内存数据库
DroidXRay.configure { redactHeaders("X-Api-Key"); redactJsonKeys("secret") }              // 端口、局域网与额外脱敏规则
DroidXRay.registerCustomTool("app_switch_env", "切换测试/预发环境") { """{"ok":true}""" }
```

---

## 核心能力一览

单一进程内服务（默认 `127.0.0.1:18080`，端口冲突在 `18080..18099` 自动顺延）同时驱动 **`113 KB` 七面板浏览器工作台**（内置 `8` 种界面语言与浅/深色主题）和 **14 个内置标准 MCP 工具**（[完整 JSON Schema](./docs/06-Domain-Contracts-Spec.md)）：

| 调试域 | 七面板浏览器工作台（`http://localhost:18080`） | 14 个内置标准 MCP 工具（`/mcp`） |
| --- | --- | --- |
| **全局概览与自定义工具** | **1. Overview & Live MCP Topology** — PID、前台 Activity、JVM 堆水位、六大探针矩阵、ComfyUI 风格实时节点拓扑与自定义工具面板 | `app_get_overview` + `DroidXRay.registerCustomTool(...)` |
| **网络抓包与在线 Mock** | **2. Network & Mock Studio** — SSE 实时瀑布流、脱敏 Header/JSON 报文与免重编动态修改状态码/Body/延迟的 Mock 编辑器 | `network_list_recent`, `network_get_detail`, `network_upsert_mock_rule`, `network_remove_mock_rules` |
| **SQLite / Room 数据库** | **3. SQLite Studio** — 自动发现数据库 + SQLCipher、DDL 检视、安全只读 SQL、行内编辑与**一键被动 WAL 检查点 `.db` 导出** | `db_inspect_schema`, `db_execute_query`, `db_execute_mutation` |
| **统一键值存储** | **4. Unified KV Inspector** — 同屏检索与原地修改 `SharedPreferences`、**Jetpack Preferences DataStore** 与 **腾讯 MMKV** | `kv_list_stores_and_keys`, `kv_mutate_entry` |
| **沙盒文件系统** | **5. Sandbox Files** — 安全浏览 `filesDir` / `cacheDir` / `externalFilesDir`，支持拖拽上传二进制文件、一键下载与文本/Hex 预览 | `fs_list_or_read`, `fs_write_or_delete` |
| **真机画面与 UI 语义树** | **6. Live Screen & Layout Inspector** — `PixelCopy` WebP 真机实时画面（API 26+）叠加 `View` + **Compose Semantics** 交互热区框 | `ui_dump_hierarchy` |
| **单进程日志与崩溃取证** | **7. Single-PID Logs & Crash Forensics** — 零噪音当前 PID 日志流 + **跨崩溃留存**致崩堆栈、最后 20 条日志与最近 12 条失败 OkHttp 请求 | `logs_query_recent`（`includeLastCrash = true`） |

---

## 为什么选择 DroidXRay

Web 端的 AI 助手拥有 Chrome DevTools MCP，而 Android 端的 AI 过去只能被挡在进程外靠慢速 `adb` 截屏与全系统噪音 Logcat 盲猜。

| 对比维度 | `DroidXRay`（进程内直连） | 外部 `adb` 类 MCP | `Android-Debug-Database` | AS App Inspection / Flipper |
| --- | --- | --- | --- | --- |
| **AI 编程助手 MCP（`/mcp`）** | 原生 Streamable HTTP + 免克隆 `npx` 桥接（自动 `adb forward` 与崩溃重连） | 仅限外部 Shell 与慢速截屏 | 不支持 | 不支持（仅限人工图形界面） |
| **OkHttp 报文与在线 Mock** | 脱敏请求/响应体 + 免重编动态注入状态码、Body 与延迟规则 | 看不到进程内 HTTP 报文 | 不支持 | 仅只读（AS）或桌面端 + C++ 依赖膨胀（Flipper） |
| **SQLite / Room 与 `.db` 导出** | 自动发现 + SQLCipher + 安全 SQL + 一键被动 WAL 检查点 `.db` 导出 | 依赖 Root 或脆弱的 `run-as` 管道 | 仅非加密 SQLite（已停更 6 年+） | 强绑定打开 Android Studio |
| **统一键值（`SP` + DataStore + MMKV）** | 三大引擎同屏检索与类型安全读写（MCP + 网页同步） | 不支持 | 仅 `SharedPreferences` | 视图割裂，不支持腾讯 MMKV |
| **真机画面与 View/Compose 语义树** | `PixelCopy` WebP 真机画面 + `View` 与 **Compose Semantics**（`< 8 ms` 采集） | 慢速 `uiautomator` XML 与全屏 PNG | 不支持 | Layout Inspector 连接重、耗资源 |
| **跨崩溃现场留存** | 未捕获堆栈 + 最后 20 条 PID 日志 + 最近 12 条失败 OkHttp 请求跨进程留存 | 混杂全系统噪音的 `adb logcat` | 不支持 | 进程退出即断连 |
| **宿主安全与 Release 体积** | `0` 三方运行时依赖、`compileOnly` 隔离、**Release DEX 增量 `< 2 KB`** | 外部宿主机进程 | 旧版 AGP 兼容隐患 | 强绑定 IDE 或引入庞大原生 `.so` |

---

## 零残留与安全护栏

- **Release DEX `< 2 KB` 与双包 `.api` 100% 字节级镜像** — `:droidxray-noop` 不含任何 Socket、反射、磁盘 I/O、线程、权限或组件声明；CI 强制校验 `.api` 二进制一致与 R8 DEX 增量 `< 2 KB`（[黄金测试验收](./docs/07-Golden-Verification.md)、[工程质量门禁](./docs/08-Engineering-Guardrails.md)）。
- **零强制三方依赖与 `compileOnly` 物理隔离** — `:droidxray`（AAR `<= 350 KB`，兼容 Android `API 23`–`36`）运行时仅依赖 `kotlin-stdlib` + `androidx.startup:startup-runtime`（自研 `java.net.ServerSocket` + `org.json`）；可选 SDK 经 `ClassPresenceGate` 安全降级。
- **本地回环绑定、防 DNS Rebinding 与局域网 Bearer 鉴权** — 默认仅绑定 `127.0.0.1` 并拦截非本地 `Host`/`Origin` 请求头（`403`）；显式开启 `allowLanAccess = true` 时对非回环请求强制校验 128 位 `SecureRandom` Bearer Token（`401`，详见 [SECURITY.md](./SECURITY.md)）。
- **落盘前敏感凭据自动脱敏** — 数据进入内存环形缓冲或崩溃快照前，自动遮罩 `Authorization`、`Cookie`、`Set-Cookie`、`password`、`access_token`、`refresh_token` 及自定义敏感字段。
- **严苛延迟、内存与大模型上下文预算** — 冷启动主线程耗时 `< 3 ms`、UI 树采集目标 `< 8 ms`（`1500 ms` 硬超时）、常驻内存 `<= 8 MB`（OkHttp 缓存 `4 MB` 封顶），单次 MCP 返回严格 `<= 32 KB` 结构化截断并附带分页游标。

---

## 路线图与开源社区

欢迎在 [GitHub Issues](https://github.com/XueHua-s/DroidXRay/issues) 点赞 **👍**、认领 [`good first issue`](https://github.com/XueHua-s/DroidXRay/labels/good%20first%20issue)，或前往 [GitHub Discussions](https://github.com/XueHua-s/DroidXRay/discussions) 交流：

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
