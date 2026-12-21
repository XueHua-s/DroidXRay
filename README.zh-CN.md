<div align="center">

<img src="./docs/assets/icon.svg" width="112" height="112" alt="DroidXRay 图标">

# DroidXRay

<p><strong>嵌入 Android Debug 应用进程内部的 Chrome DevTools MCP 与三合一本地 Web 调试工作台 —— 专为 AI 编程助手与客户端工程师打造。</strong></p>

<p>告别靠慢速 <code>adb</code> 截屏与全系统噪音 Logcat“半盲”排障。仅需一行 <code>debugImplementation</code>，即可免 Root 让 Claude Code、Cursor 与本地浏览器直连应用进程内部，实时检视 OkHttp 报文、在线注入 HTTP Mock、读写 Room/SQLite 与 DataStore/MMKV、管理沙盒文件并透视 View/Compose 语义树 —— Release 正式包 DEX 增量 <code>&lt; 2 KB</code>。</p>

<p><strong><a href="#30-秒极速接入">30 秒极速接入</a></strong> · <a href="#14-个内置标准-mcp-工具">14 个 MCP 工具</a> · <a href="#三合一零安装浏览器工作台">三合一 Web 调试台</a> · <a href="#跨崩溃现场取证">跨崩溃现场取证</a> · <a href="./docs/README.md">架构与规格文档</a> · <a href="./docs/releasing.md">发布指南</a> · <a href="./CONTRIBUTING.md">贡献指南</a></p>

<p><a href="./README.md">English</a> · <a href="./README.zh-CN.md">简体中文</a></p>

[![开源许可证：Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-2563EB?style=flat-square)](./LICENSE)
[![Android API 23+](https://img.shields.io/badge/Android_API-23%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/01-PRD-and-Scope.md)
[![Release 零残留](https://img.shields.io/badge/Release_Footprint-%3C_2_KB_DEX-10B981?style=flat-square)](./docs/07-Golden-Verification.md)
[![内嵌单文件 Web 调试台](https://img.shields.io/badge/Embedded_Web_UI-113_KB_gzip-0EA5E9?style=flat-square)](./web-console)
[![MCP Streamable HTTP](https://img.shields.io/badge/MCP-Streamable_HTTP-6366F1?style=flat-square)](./docs/06-Domain-Contracts-Spec.md)
[![npm @droidxray/mcp-stdio-bridge](https://img.shields.io/badge/npm-%40droidxray%2Fmcp--stdio--bridge-CB3837?style=flat-square&logo=npm&logoColor=white)](./tools/mcp-stdio-bridge)

<br>

<img src="./docs/assets/hero-workbench.svg" width="880" alt="DroidXRay 5 秒进程内透视双模架构：左侧 Claude Code / Cursor 通过 /mcp 0.2 秒定位 HTTP 401 与 MMKV 空 Token，右侧 113 KB 单文件三合一浏览器调试工作台连接六大实时探针">

</div>

---

## 为什么选择 DroidXRay

写 Web 前端时，AI 编程助手拥有 **Chrome DevTools MCP**，能直接读取失败的 HTTP 响应体、检查本地存储并审视 DOM 状态。但在写 Android 时，AI 助手一直被隔绝在进程外部 —— 只能靠慢速 `adb` 截屏、导出笨重的 `uiautomator` 无障碍 XML 或翻找混杂全系统噪音的 Logcat，完全看不见进程内真实的 OkHttp 请求/响应报文、Room/SQLite 表记录、DataStore/MMKV 键值与 Jetpack Compose 语义状态；而面向人类开发者的 `Android-Debug-Database`（8.6k★）已停更逾 6 年，Flipper 又依赖厚重桌面端且频繁引发原生 C++ 依赖冲突。

`DroidXRay` 将零第三方运行时依赖的微内核直接嵌入 Debug 应用进程（Release 包使用无状态空壳 `droidxray-noop`）。应用启动后**免 Root**、**零 AGP 字节码插桩**，在 `127.0.0.1:18080` 单端口同时提供面相 AI 代理的标准 **MCP Streamable HTTP** 端点（`/mcp`）与 **`113 KB` 单文件三合一浏览器调试工作台**（`/`），一站融合数据库/键值检视、网络抓包与在线 Mock、以及真机实时画面与 Compose 布局检查。

| 对比维度 | `DroidXRay`（进程内直连） | 外部 `adb` 类 MCP | `Android-Debug-Database`（8.6k★） | Android Studio App Inspection / Flipper |
| --- | --- | --- | --- | --- |
| **AI 编程助手 MCP（`/mcp`）** | 原生 Streamable HTTP + 免克隆 `npx` Stdio 桥接（自动 `adb forward` 与崩溃重启自愈重连） | 仅限外部 Shell 与慢速截屏，无法读取进程内状态 | 不支持 | 不支持（仅限人工图形界面） |
| **OkHttp 报文与运行时在线 Mock** | 完整脱敏请求/响应体 + 免重编动态注入状态码、Body 与延迟规则 | 看不到进程内 HTTP 报文 | 不支持 | AS 仅只读且无 Mock；Flipper 需安装桌面端且易发 C++ 冲突 |
| **SQLite / Room 与 `.db` 导出** | 自动发现 + SQLCipher/内存库注册 + 安全 SQL + 一键被动 WAL 检查点 `.db` 导出 | 依赖 Root 或脆弱的 `run-as` 管道拼接 | 仅支持非加密 SQLite（已停更 6 年+） | Database Inspector 强绑定打开 Android Studio |
| **统一键值（`SP` + DataStore + MMKV）** | 三大引擎同屏检索与原地类型安全读写（MCP + 网页同步） | 不支持 | 仅 `SharedPreferences` | 视图割裂，不支持腾讯 MMKV |
| **真机实时画面与 View/Compose 语义树** | `PixelCopy` WebP 真机画面 + `View` 与 **Compose Semantics** 融合语义树（`< 8 ms` 采集） | 慢速 `uiautomator` XML 导出与全屏 PNG | 不支持 | Layout Inspector 连接重、耗资源 |
| **跨崩溃现场留存** | 未捕获崩溃堆栈 + 最后 20 条 PID 日志 + 最近 12 条失败 OkHttp 请求跨进程留存 | 仅全系统混杂噪音的 `adb logcat` | 不支持 | 进程退出即断连，需人工翻找历史日志 |
| **宿主安全隔离与 Release 体积** | `0` 三方运行时传递依赖、`compileOnly` 物理门面隔离、**Release R8 DEX 增量 `< 2 KB`** | 外部宿主机进程 | 仅 Debug（旧版 AGP 兼容隐患） | 强绑定 IDE（AS）或引入庞大原生 `.so`（Flipper） |

| 你的目标 | 从这里开始 |
| --- | --- |
| 30 秒把 DroidXRay 接入现有 Android 工程 | [Gradle `debugImplementation` + `droidxray-noop`](#1-添加-gradle-依赖)（基于 AndroidX App Startup 自动挂载） |
| 让 Claude Code、Cursor 或 Windsurf 直连真机 | [Streamable HTTP（`/mcp`）或免克隆 `npx @droidxray/mcp-stdio-bridge`](#3-连接-ai-编程助手) |
| 开启 OkHttp 抓包与在线 Mock，或接入 DataStore / SQLCipher | [可选 `compileOnly` 物理隔离一行增强配置](#2-可选一行增强接入) |
| 在浏览器大屏查看数据库、键值、沙盒文件与真机画面 | [访问 `http://localhost:18080` 打开三合一浏览器工作台](#三合一零安装浏览器工作台) |
| App 已经崩溃闪退后，让 AI 还原崩溃堆栈与致崩接口 | [跨崩溃现场取证（`logs_query_recent` + 崩溃前失败请求回载）](#跨崩溃现场取证) |
| 向 AI 与 Web 调试台暴露业务专属快捷指令（如一键切环境） | [`DroidXRay.registerCustomTool(...)`](#2-可选一行增强接入) |
| 校验 Release `< 2 KB` 零残留、POM 纯净度或执行发版 | [生产包零残留与安全护栏](#生产包零残留与安全护栏)与[发布指南](./docs/releasing.md) |

---

## 30 秒极速接入

### 1. 添加 Gradle 依赖

零业务代码侵入，通过 AndroidX `App Startup` 自动启用 **SQLite / Room**、**SharedPreferences**、**腾讯 MMKV**、**沙盒文件系统**、**单进程 Logcat** 与 **View + Jetpack Compose 语义树**：

```kotlin
dependencies {
    debugImplementation("io.github.droidxray:droidxray:0.1.0")
    releaseImplementation("io.github.droidxray:droidxray-noop:0.1.0")
}
```

在真机或模拟器启动 Debug 应用，Logcat 自动打印可直接复制的连接引导卡片：

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ DroidXRay Server started on 127.0.0.1:18080 (PID: 24918)                 │
│                                                                          │
│ 1. Forward port via ADB:                                                 │
│    adb forward tcp:18080 tcp:18080                                       │
│ 2. Open Web Console:                                                     │
│    http://localhost:18080                                                │
│ 3. Connect Claude Code (MCP):                                            │
│    claude mcp add --transport http droidxray http://localhost:18080/mcp   │
└──────────────────────────────────────────────────────────────────────────┘
```

### 2. 可选一行增强接入

所有第三方可选生态桥接均按 `compileOnly` 物理拆分至独立门面类（`DroidXRayOkHttp`、`DroidXRayDataStore`、`DroidXRaySqlite`）。未引入对应三方库的宿主绝不会触发 `NoClassDefFoundError`；在 `droidxray-noop` Release 正式包中全部编译为无状态空操作：

```kotlin
// 1. 挂载 OkHttp 抓包与运行时在线 Mock 拦截器
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()

// 2. 注册 Jetpack Preferences DataStore 或 SQLCipher 加密 / 内存数据库
//    （注：context.databaseList() 默认目录下的非加密 Room/SQLite 数据库会自动发现！）
DroidXRayDataStore.register("user_prefs", context.userPreferencesDataStore)
DroidXRaySqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase)

// 3. 在 Application.onCreate() 中定制端口、脱敏规则或局域网访问
DroidXRay.configure {
    port = 18080
    allowLanAccess = false
    maxNetworkRecords = 300
    redactHeaders("Authorization", "Cookie", "X-Api-Key")
    redactJsonKeys("password", "access_token", "refresh_token")
}

// 4. 向 AI 编程助手与 Web 调试工作台暴露业务专属调试工具
DroidXRay.registerCustomTool(
    name = "app_switch_env",
    description = "切换测试/预发环境并清理本地鉴权缓存",
    inputJsonSchema = """{"type":"object","properties":{"env":{"type":"string"}},"required":["env"]}""",
) { argsJson ->
    """{"status":"switched"}"""
}
```

### 3. 连接 AI 编程助手

任选 **方式 A**（原生 Streamable HTTP 直连）或 **方式 B**（免克隆 `npx` Stdio 桥接，内置自动 `adb forward` 与应用崩溃/重启后的无感会话重连）。

#### 方式 A：原生 Streamable HTTP 直连（`/mcp`）

```bash
adb forward tcp:18080 tcp:18080
claude mcp add --transport http droidxray http://localhost:18080/mcp
```

**Cursor** 或 **Windsurf**（`.cursor/mcp.json` / `mcp_config.json`）：

```json
{
  "mcpServers": {
    "droidxray": {
      "url": "http://localhost:18080/mcp"
    }
  }
}
```

#### 方式 B：免克隆 `npx` Stdio 桥接（自动 `adb forward` + 崩溃自愈重连）

无需克隆本仓库或手动执行端口转发 —— [`@droidxray/mcp-stdio-bridge`](./tools/mcp-stdio-bridge)（`Node.js >= 22.12`，零运行时 npm 依赖）在连接本地回环地址时会自动维护 `adb forward`，并在 Android 进程重编重启或崩溃拉起后透明完成 MCP 会话重握手，保持 AI 排障上下文不断线：

```bash
# 一键注册至 Claude Code（stdio 模式）
claude mcp add droidxray -- npx -y @droidxray/mcp-stdio-bridge --url http://127.0.0.1:18080/mcp
```

**Cursor**、**Windsurf** 或 **Claude Desktop**（`mcp.json`）：

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": [
        "-y",
        "@droidxray/mcp-stdio-bridge",
        "--url",
        "http://127.0.0.1:18080/mcp"
      ]
    }
  }
}
```

可选命令行参数：多设备连接时通过 `--serial <设备序列号>`（或环境变量 `ANDROID_SERIAL`）指定真机；开启 `allowLanAccess = true` 跨局域网调试时追加 `--token <bearer>`（或 `DROIDXRAY_TOKEN`）；无需自动转发时传 `--no-adb`。

### 4. 体验 5 秒真机排障闭环

> **真实场景**：你在真机上点击**登录**按钮毫无反应。无需手翻漫长 Logcat 或加日志重编，直接对 Claude Code / Cursor 说：
>
> *“刚点登录没反应，帮我连真机查下原因并修好。”*

```text
开发者 ──▶ Claude Code：“刚点登录没反应，帮我连真机查下原因并修好。”
            │
            ├─ 1. network_list_recent(onlyErrors = true)                       [< 100 ms]
            │     └─ 抓出 POST /api/v1/profile -> HTTP 401 {"code":"TOKEN_EXPIRED"}
            │
            ├─ 2. kv_list_stores_and_keys(engine = "MMKV", storeName = "auth_store")
            │     └─ 发现 refresh_token = ""（空字符串！）
            │
            ├─ 3. 精准定位 AuthRepository.kt 漏写 Token 持久化逻辑并现场修好代码
            │
            └─ 4. network_upsert_mock_rule(urlPattern = "/api/v1/profile", statusCode = 200, ...)
                  └─ 免重编在真机直接注入在线 Mock，秒级验证恢复态与异常兜底弹窗！
```

---

## 14 个内置标准 MCP 工具

除宿主通过 `DroidXRay.registerCustomTool(...)` 动态注册的业务工具外，DroidXRay 内置冻结 **6 大调试域共 14 个标准 MCP 工具**（完整 JSON Schema 见 [docs/06-Domain-Contracts-Spec.md](./docs/06-Domain-Contracts-Spec.md)）：

| 调试域 | 工具名称 | 核心能力说明 |
| --- | --- | --- |
| **全局概览与单进程日志** | `app_get_overview` | 获取进程健康度、PID、前台 Activity、JVM 堆内存水位、上次崩溃标记、已发现数据库/KV 实例与六大探针状态。 |
| | `logs_query_recent` | 按级别、Tag 或关键词检索当前 PID 环形日志缓冲，并可一键附带最近一次未捕获崩溃堆栈（`includeLastCrash = true`）。 |
| **网络抓包与在线 Mock** | `network_list_recent` | 按时间倒序列出最近 OkHttp 事务紧凑摘要，支持按 URL、Method、状态码与 `onlyErrors` 过滤。 |
| | `network_get_detail` | 按 `requestId` 读取脱敏后的完整请求/响应头、耗时分解与分段响应体切片（`bodyOffset` 游标续读）。 |
| | `network_upsert_mock_rule` | 动态创建或更新运行时 HTTP Mock 规则（子串或 `regex:` 匹配、状态码、响应头、Body、延迟毫秒及消费次数 `times`）。 |
| | `network_remove_mock_rules` | 列出当前生效的在线 Mock 规则、按 `ruleId` 删除单条规则，或传 `clearAll = true` 一键清空。 |
| **SQLite / Room 数据库** | `db_inspect_schema` | 列出所有自动发现与手动注册数据库，或返回指定 `dbName` 的表、视图与索引完整 DDL。 |
| | `db_execute_query` | 执行只读安全查询（严格白名单放行 `SELECT`、`EXPLAIN` 与只读 `PRAGMA`），支持参数化 `bindArgs` 与分页。 |
| | `db_execute_mutation` | 在独立事务中执行参数化 `INSERT` / `UPDATE` / `DELETE`（默认拦截无 `WHERE` 子句的高危全表修改）。 |
| **Key-Value 键值存储** | `kv_list_stores_and_keys` | 枚举全部 `SP`、`DATASTORE`、`MMKV` 存储实例，或带类型元数据分页检索键值对。 |
| | `kv_mutate_entry` | 对 `SharedPreferences`、Jetpack `Preferences DataStore` 或腾讯 `MMKV` 执行 `SET`、`REMOVE` 或 `CLEAR_STORE`。 |
| **沙盒文件系统** | `fs_list_or_read` | 浏览应用私有沙盒目录（`files`、`cache`、`external_files`）或分段读取 UTF-8 文本/Hex 切片（Canonical Path 防路径穿越）。 |
| | `fs_write_or_delete` | 写入 UTF-8 文本或 Base64 测试夹具文件（上限 `512 KB`）或删除文件/空目录（物理保护 `databases` 与 `shared_prefs`）。 |
| **UI 语义树快照** | `ui_dump_hierarchy` | 导出前台 Activity 融合传统 `View` 与 **Jetpack Compose Semantics** 的精简语义树（屏幕坐标、`testTag`、文本与交互状态）。 |

---

## 三合一零安装浏览器工作台

桌面浏览器直接打开 **`http://localhost:18080`** —— 由内嵌 **`113 KB` Gzip 单文件资源**（CI 硬门禁 `<= 180 KB`）直出，零桌面客户端安装、支持可自由拖拽缩放的分栏工作区、**8 种界面语言**、**浅色 / 深色双主题**，内置 **7 大核心调试面板**：

1. **Overview &amp; MCP Live Topology（概览与交互式 MCP 实时节点拓扑）** — 实时展示 PID、前台 Activity、JVM 堆内存与探针健康度，并以 ComfyUI 风格交互式节点连线实时可视化 AI 代理到六大探针的调用拓扑。
2. **Network &amp; Live Mock（网络瀑布流与在线 Mock）** — SSE 实时请求流、自动脱敏 Header/JSON 报文查看器，以及免重编即时覆盖状态码、响应体或延迟的运行时 Mock 编辑器。
3. **SQLite Studio（数据库工作台）** — 自动发现 Room/SQLite 与已注册 SQLCipher 库，支持 DDL 检视、只读安全 SQL 执行、行内编辑，以及**一键导出 `.db` 原生文件**（`GET /api/v1/db/download?dbName=<name>`，自动执行被动 WAL Checkpoint）。
4. **Unified KV Inspector（三大引擎统一键值面板）** — 同屏检索、过滤与原地编辑 `SharedPreferences`、**Jetpack Preferences DataStore** 与 **Tencent MMKV**。
5. **Sandbox Files（沙盒文件管理器）** — 安全浏览 `filesDir`、`cacheDir` 与 `externalFilesDir`，支持拖拽上传二进制测试文件、一键下载与文本/Hex 双模预览。
6. **Live Screen & UI Layout Inspector（真机实时画面与 UI 布局检查器）** — 基于 `PixelCopy` WebP 帧（`GET /api/v1/ui/screenshot`，API 26+，完全不占用 MCP `<= 32 KB` AI 文本通道）呈现**真机实时画面**，叠加可交互 `View` + **Jetpack Compose Semantics** 布局覆盖层（`testTag`、坐标边界、文本与可点击状态）。
7. **Single-PID Logs &amp; Crash Forensics（单进程日志与崩溃取证）** — 仅限当前 PID 的零噪音实时日志流，以及跨进程持久化留存的崩溃堆栈、崩溃前日志尾部与失败网络请求。

---

## 跨崩溃现场取证

Android 应用一旦发生未捕获异常，系统会立即销毁进程 —— 普通进程内调试工具在最需要排障的瞬间便随之断连。DroidXRay 在进程退出前将有界取证快照同步写入 `cacheDir`；应用重新拉起（配合 `@droidxray/mcp-stdio-bridge` 自动重连）后，AI 编程助手可第一时间拿到完整致崩链路：

- **致崩异常堆栈 + 崩溃前最后 20 条单进程日志（`droidxray_last_crash.json`）**：`CrashSnapshotStore` 链式挂载 `Thread.UncaughtExceptionHandler`（无条件继续透传给系统默认处理器与 Crashlytics），同步落盘未捕获异常完整堆栈及崩溃前的**最后 20 条当前 PID 日志**。调用 `logs_query_recent(includeLastCrash = true)` 即可一次取回。
- **最近 12 条已脱敏失败 OkHttp 请求（`droidxray_last_failed_network.json`）**：所有失败 HTTP 事务（状态码 `>= 400` 或网络 I/O 异常，经 `NetworkMasker` 预脱敏且单条磁盘 Body 封顶 `8 KB`）平时后台防抖落盘，并在**崩溃钩子内 `< 3 ms` 同步刷盘** —— 哪怕服务端返回 `500`/`401` 后 1 毫秒主线程即刻崩溃，致崩接口报文依然完整留存，并在重启后自动标注 `fromPreviousProcess: true` 与 `previousPid` 供 AI 检视。

---

## 生产包零残留与安全护栏

| 护栏维度 | 工程强约束机制 |
| --- | --- |
| **双包 `.api` 100% 字节级镜像一致** | Kotlin Binary Compatibility Validator 强制锁定 `:droidxray` 与 `:droidxray-noop` 的公开二进制签名完全一致（`./gradlew verifyNoopApiParity`）。 |
| **Release R8 DEX 增量 `< 2 KB`** | `:droidxray-noop` 严禁包含任何 Socket、反射、磁盘 I/O、线程创建、`AndroidManifest` 权限/组件声明或第三方依赖，由 `./gradlew verifyReleaseZeroFootprint` 自动门禁验收。 |
| **零第三方运行时传递依赖** | `:droidxray` 运行时仅依赖 `kotlin-stdlib` 与 `androidx.startup:startup-runtime`（基于 `java.net.ServerSocket` 与原生 `org.json` 自研 HTTP/SSE 微内核）；可选生态库全部为 `compileOnly`，并通过 `./gradlew verifyMavenPomPurity` 确保绝不污染发布 POM。 |
| **本地回环绑定与防 DNS Rebinding** | 默认仅绑定 `127.0.0.1`（端口冲突时在 `18080..18099` 自动顺延），强制校验 `Host` 与 `Origin` 请求头阻断浏览器跨站访问（`403 Forbidden`）。 |
| **局域网 128 位随机 Bearer 鉴权** | 仅在显式配置 `allowLanAccess = true` 时监听 `0.0.0.0`，并对所有非回环请求执行 `SecureRandom` 常量时间 `Authorization: Bearer <token>` 校验（`401 Unauthorized`）。 |
| **落盘与出端前敏感凭据自动脱敏** | 内置并支持自定义 Header 与 JSON 字段遮罩（`Authorization`、`Cookie`、`password`、`access_token`、`refresh_token` 等），数据进入内存环形缓冲或磁盘前即完成脱敏。 |
| **`<= 32 KB` 大模型上下文窗口护栏** | 任意 MCP 工具单次文本负载严格封顶 `32_768` UTF-8 字节（可配置），超限按结构化边界安全截断并附带续读游标与 `truncated = true`。 |

| 核心 SLO 与体积指标 | 实测基线与硬预算 |
| --- | --- |
| Release 正式包 DEX 增量（R8） | **`< 2 KB`**（`0` 新增权限、Activity、Service 或 ContentProvider） |
| Debug `:droidxray` AAR 总体积 | **`<= 350 KB`** |
| 内嵌单文件三合一 Web 工作台 | **实测 `113 KB` gzip**（CI 硬上限 `<= 180 KB`） |
| App 冷启动主线程耗时 | **`< 3 ms`**（主线程首帧末尾异步投递初始化） |
| 主线程 UI 语义树快照采集 | **目标 `< 8 ms`**（`1500 ms` 硬超时熔断，严禁主线程 JSON 序列化） |
| 运行时常驻内存与网络环形缓冲 | **常驻增量 `<= 8 MB`**（OkHttp 缓存受条数与 `4 MB` 字节总水位双封顶） |
| Android 系统与编译兼容范围 | **Android 6.0（`API 23`）– Android 16（`API 36`）**，Kotlin 2.0+ `explicitApi()` |

---

## 演进路线图

DroidXRay 坚持零字节码插桩、零原生依赖膨胀与严苛体积预算（V1.0 明确反目标清单见 [docs/01-PRD-and-Scope.md](./docs/01-PRD-and-Scope.md)）。欢迎在 [GitHub Issues](https://github.com/XueHua-s/DroidMCP/issues) 点赞 **👍** 或前往 [GitHub Discussions](https://github.com/XueHua-s/DroidMCP/discussions) 参与 V1.x+ 优先级投票：

- [ ] **Jetpack Compose 重组次数热力图（零 ASM 插桩）** — 按需开启运行时重组计数，在 `ui_dump_hierarchy` 与真机画面覆盖层直观定位高频重组节点。
- [ ] **带 Schema 注册的 Proto DataStore 检视器** — 支持可选注册 Protobuf Descriptor，在不做危险二进制盲猜的前提下提供可读化检视与修改。
- [ ] **GraphQL 与 gRPC / Protobuf 报文解码器** — 在 OkHttp REST 抓包之外支持按 GraphQL Operation 过滤与 Protobuf 帧结构化展示。
- [ ] **多进程与混合 WebView 桥接探针** — 自动发现宿主 `:remote` 子进程，并支持检视内嵌 WebView 控制台报错与本地存储。
- [ ] **开箱即用的 Agent 排障技能包（`droidxray-debug`）** — 支持 `npx skills add` 一键安装登录鉴权、崩溃归因与回归验证自动化手册。

---

## 本地开发与开源社区

源码构建环境要求：**JDK 21**、**Android SDK（`compileSdk 35`）**、**Node.js `>= 22.12.0`** 与 **pnpm `10+`**。

```bash
# 1. 安装前端与 Stdio 桥接工作区依赖（web-console + mcp-stdio-bridge）
pnpm install --frozen-lockfile

# 2. 执行 Biome 规范检查、类型检查、单文件 Web 控制台打包与桥接测试
pnpm check

# 3. 执行完整 Android 单测、Spotless、Detekt、API 镜像锁与 Release 零残留门禁
./gradlew check verifyReleaseZeroFootprint verifyMavenPomPurity
```

- **架构宪章与规格驱动文档（SSOT）：** [AGENTS.md](./AGENTS.md) · [文档中心（`docs/01`–`08`）](./docs/README.md) · [公开 Kotlin API 契约](./docs/02-Public-API-and-DX.md) · [14 个 MCP 工具契约](./docs/06-Domain-Contracts-Spec.md) · [黄金测试与零残留验收](./docs/07-Golden-Verification.md)
- **社区治理与发布：** [贡献指南](./CONTRIBUTING.md) · [发布指南](./docs/releasing.md) · [安全策略](./SECURITY.md) · [更新日志](./CHANGELOG.md) · [行为准则](./CODE_OF_CONDUCT.md) · [第三方开源声明](./THIRD_PARTY_NOTICES.md)

## 开源许可证

Apache License 2.0，详见 [LICENSE](./LICENSE) 与 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
