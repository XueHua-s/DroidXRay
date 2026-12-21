<div align="center">

# DroidXRay

**嵌入 Android Debug 应用进程内部的 Chrome DevTools MCP 与现代本地 Web 调试台。**

[English](README.md) | **简体中文**

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![Android API](https://img.shields.io/badge/API-23%2B-3DDC84.svg?logo=android&logoColor=white)](docs/01-PRD-and-Scope.md)
[![Release Footprint](https://img.shields.io/badge/Release%20%E9%9B%B6%E6%AE%8B%E7%95%99-%3C%202%20KB%20DEX-brightgreen.svg)](docs/07-Golden-Verification.md)
[![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP-7C3AED.svg)](docs/06-Domain-Contracts-Spec.md)

</div>

---

## 为什么需要 DroidXRay？

写前端时，Claude Code / Cursor 拥有 **Chrome DevTools MCP**，能直接看网络报错、查本地存储、审视 DOM。

但写 Android 时，AI 编程助手依然处于**“半盲”状态**：
- **外部 `adb` 类 MCP** 只能慢吞吞截屏、拉取混杂全系统噪音的 Logcat，或靠无障碍 XML 盲点坐标——完全看不见应用进程内部真实的 OkHttp 请求/响应体、Room/SQLite 表数据、DataStore/MMKV 键值与 Compose 语义状态。
- **传统本地调试工具已经断代**：曾获 8.6k Star 的 `Android-Debug-Database` 已停更逾 6 年，不支持 Jetpack DataStore、腾讯 MMKV、沙盒文件上传与在线 Mock；Flipper 依赖臃肿的桌面端且频繁引发原生 C++ 依赖冲突。

**DroidXRay** 仅需一行 `debugImplementation`（Release 包搭配零残留空壳 `droidxray-noop`），应用启动后免 Root 在本地回环端口 `127.0.0.1:18080` 同时提供：
- **给 AI 编程助手的进程内“透视眼”**：标准 **MCP Streamable HTTP** 服务端点（`/mcp`）。
- **三合一零安装浏览器调试工作台（`/`）**：单文件内联 **Web Inspector**，浏览器即开即用，一站融合 **`Android-Debug-Database`**（SQLite / KV）+ **`Chucker`**（网络抓包 / 在线 Mock）+ **Android Studio Layout Inspector**（真机实时画面渲染与交互式 View / Compose 覆盖层）。

---

## 5 秒核心演示（Hero Demo）

> **真实场景**：你在真机上点击**登录按钮**毫无反应。不再翻找漫长的 Logcat 或加临时日志重编，直接对 Claude Code 说：
>
> *“刚点登录没反应，帮我连真机查下原因并修好。”*

```text
开发者 ──▶ Claude Code：“刚点登录没反应，帮我连真机查下原因并修好。”
            │
            ├─ 1. 调用 network_list_recent(onlyErrors = true)             [< 100 ms]
            │     └─ 立即定位 POST /api/v1/profile -> HTTP 401 {"code":"TOKEN_EXPIRED"}
            │
            ├─ 2. 调用 kv_list_stores_and_keys(engine = "MMKV", storeName = "auth")
            │     └─ 发现 refresh_token 为空字符串 ""！
            │
            ├─ 3. 精准定位 AuthRepository.kt 漏写持久化逻辑并直接修复代码。
            │
            └─ 4. 调用 network_upsert_mock_rule(urlPattern = "/api/v1/profile", statusCode = 401, ...)
                  └─ 无需重新编译，直接在真机上注入 401 Mock 验证登录态过期兜底弹窗！
```

---

## 30 秒极速接入

### 1. 添加 Gradle 依赖

零业务代码侵入，通过 AndroidX `App Startup` 自动启用 **SQLite / Room**、**SharedPreferences**、**MMKV**、**沙盒文件**、**单进程 Logcat** 与 **View + Compose UI 语义树**：

```kotlin
dependencies {
    debugImplementation("io.github.droidxray:droidxray:0.1.0")
    releaseImplementation("io.github.droidxray:droidxray-noop:0.1.0")
}
```

启动 Debug 应用后，Logcat 自动打印可直接复制的连接引导卡片：

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ 🚀 DroidXRay Server started on 127.0.0.1:18080 (PID: 24918)               │
│                                                                          │
│ 1. Forward port via ADB:                                                 │
│    adb forward tcp:18080 tcp:18080                                       │
│ 2. Open Web Console:                                                     │
│    http://localhost:18080                                                │
│ 3. Connect Claude Code (MCP):                                            │
│    claude mcp add --transport http droidxray http://localhost:18080/mcp   │
└──────────────────────────────────────────────────────────────────────────┘
```

### 2. 可选一行增强接入（OkHttp、DataStore、加密库与自定义 AI 工具）

所有可选三方生态桥接均按 `compileOnly` 物理拆分至独立门面类，未引入对应库的宿主绝不会触发 `NoClassDefFoundError`；在 Release 包（`droidxray-noop`）下全部为空操作直通：

```kotlin
// 1. 挂载 OkHttp 抓包与运行时在线 Mock 拦截器
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()

// 2. 注册 Jetpack Preferences DataStore 或加密/内存 Room/SQLite 数据库
//    （注：默认目录下的非加密 Room/SQLite 数据库会自动发现，无需手动注册）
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

// 4. 向 AI 助手与 Web 调试台暴露业务专属调试指令
DroidXRay.registerCustomTool(
    name = "app_switch_env",
    description = "切换测试/预发环境并清理本地鉴权缓存",
    inputJsonSchema = """{"type":"object","properties":{"env":{"type":"string"}},"required":["env"]}""",
) { argsJson ->
    // 你的 Debug 专属快捷逻辑
    """{"status":"switched"}"""
}
```

### 3. 连接 AI 编程助手

USB 连接真机后执行一次端口转发：

```bash
adb forward tcp:18080 tcp:18080
```

**Claude Code（原生 Streamable HTTP）：**

```bash
claude mcp add --transport http droidxray http://localhost:18080/mcp
```

**Cursor / Windsurf（`mcp.json`）：**

```json
{
  "mcpServers": {
    "droidxray": {
      "url": "http://localhost:18080/mcp"
    }
  }
}
```

**Stdio 桥接回退方案（内置自动重连与 `adb forward` 保活）：**

构建零依赖 Node.js 桥接脚本（`pnpm --filter @droidxray/mcp-stdio-bridge build`），在仅支持 stdio 的 MCP 客户端中指向 `tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs`。当 App 崩溃重启或端口重绑时，`droidxray-bridge` 会自动刷新 `adb forward` 并重连 `/mcp`，让 AI 调试会话不断线：

```json
{
  "mcpServers": {
    "droidxray": {
      "command": "node",
      "args": [
        "/absolute/path/to/DroidXRay/tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs",
        "--url",
        "http://127.0.0.1:18080/mcp"
      ]
    }
  }
}
```

*（若开启了 `allowLanAccess = true` 跨局域网连接，可追加 `--token <bearer-token>` 或设置环境变量 `DROIDXRAY_TOKEN`。）*

### 4. 打开三合一零安装浏览器调试工作台

浏览器直接访问 **`http://localhost:18080`**——由内嵌单文件产物（Gzip `<= 180 KB`）直出，一站替代 **`Android-Debug-Database`**（SQLite / KV）+ **`Chucker`**（网络抓包 / 在线 Mock）+ **Android Studio Layout Inspector**（真机实时画面渲染），支持**可自由拖拽缩放的分栏工作区**、**8 种界面语言**、**浅色 / 深色双主题**，内置 **7 大核心调试面板**：

1. **Overview & MCP Live Topology（概览与交互式 MCP 实时节点拓扑）**：进程运行态、PID、前台 Activity、JVM 堆内存、六大探针激活状态、快捷诊断，以及实时可视化 AI 代理与各探针链路的**交互式 MCP Live Node-Graph Topology**。
2. **Network & Live Mock（网络与在线 Mock）**：SSE 实时请求流、脱敏报文查看，以及运行时 Mock 规则编辑器（免重编修改状态码、Body、响应头或注入延迟）。
3. **SQLite Studio（数据库工作台）**：自动发现与注册的 Room/SQLite 库、DDL 结构浏览、只读安全 SQL 查询、行内编辑，以及 **一键导出 `.db` 二进制文件**（`GET /api/v1/db/download?dbName=<name>`，自动执行被动 WAL Checkpoint）。
4. **Unified KV（统一键值面板）**：同屏查看与修改 `SharedPreferences`、**Jetpack Preferences DataStore** 与 **Tencent MMKV**。
5. **Sandbox Files（沙盒文件）**：安全浏览 `filesDir` / `cacheDir` / `externalFilesDir`，支持拖拽上传二进制测试文件、下载导出与文本/Hex 预览。
6. **Live Screen & UI Layout Inspector（真机实时画面与 UI 布局检查器）**：基于 `GET /api/v1/ui/screenshot`（API 26+ `PixelCopy` WebP 渲染，零占用 MCP `<= 32 KB` AI 文本通道）提供**真机实时画面渲染**，叠加融合传统 Android `View` 树与 **Jetpack Compose Semantics**（`testTag`、屏幕坐标、文本与可交互状态）的**交互式覆盖层**，支持可拖拽分栏精查属性。
7. **Single-PID Logs & Crash Forensics（单进程日志与崩溃取证）**：按当前 PID 隔离的无噪音实时日志流，以及跨进程留存的崩溃堆栈、崩溃前尾部日志与失败 HTTP 请求现场。

---

## 跨崩溃现场取证（Crash-Surviving Forensics）

> *“App 崩溃退出后进程都没了，AI 怎么拉取刚刚崩溃那一刻的报错和最近一次失败的 OkHttp 请求？”*

DroidXRay 在进程彻底退出前将关键排障现场落盘至 `cacheDir`；App 下次拉起（配合 `droidxray-bridge` 自动重连）后，AI 助手可瞬间还原完整崩溃链路：

- **崩溃堆栈 + 崩溃前最后 20 条 PID 日志（`droidxray_last_crash.json`）**：`CrashSnapshotStore` 链式挂载 `Thread.UncaughtExceptionHandler`（无条件透传给系统 / Crashlytics 处理器），同步持久化异常堆栈及崩溃前的**最后 20 条单进程日志**。调用 `logs_query_recent(includeLastCrash = true)` 即可一次拿到堆栈与上下文日志。
- **最近 12 条脱敏失败 OkHttp 请求（`droidxray_last_failed_network.json`）**：所有失败请求（HTTP `>= 400` 或网络 I/O 异常，已完成 `NetworkMasker` 脱敏且单条报文磁盘上限 `8 KB`）通过后台防抖落盘，并在**未捕获异常钩子内同步刷盘**（`< 3 ms`）——哪怕接口返回 `500`/`401` 后 1 ms 主线程立刻崩溃，请求现场也不会丢失。应用重启后，`network_list_recent(onlyErrors = true)` 与 `network_get_detail` 会自动回载这些记录并标注 `fromPreviousProcess: true` 与 `previousPid`。

---

## 常见问题（FAQ）：DroidXRay vs. 现有调试方案

| 能力维度 | **DroidXRay** | Android Studio App Inspection | Android-Debug-Database | 外部 ADB 类 MCP |
| :--- | :--- | :--- | :--- | :--- |
| **原生 AI 编程助手 MCP（`/mcp`）** | 原生 Streamable HTTP + 自动重连 `droidxray-bridge` | 不支持（仅限 IDE 图形界面） | 不支持 | 仅支持外部 `adb` 命令与慢速截屏 |
| **进程内 OkHttp 报文与在线 Mock** | 完整脱敏请求/响应体 + 免重编实时注入 Mock 规则 | 仅只读查看，无 AI 接口与在线 Mock | 不支持 | 无法读取进程内 HTTP 报文 |
| **SQLite / Room 与一键导出 `.db`** | 自动发现 + 加密/内存库 + 安全 SQL + `/api/v1/db/download` | Database Inspector（绑定 IDE） | 支持（但已停更 6 年+） | 依赖 Root 或 `run-as` Shell 拼接 |
| **现代键值存储（SP / DataStore / MMKV）** | 三大引擎统一检索与原地读写 | 不支持 MMKV，视图割裂 | 仅 SharedPreferences | 不支持 |
| **真机实时画面与 View / Compose 布局检查器** | 真机实时画面渲染（`/api/v1/ui/screenshot`）+ 交互式 `View` 与 **Compose Semantics** 融合覆盖层（`< 8 ms` 抓树） | Layout Inspector（连接较重） | 不支持 | 慢速 `uiautomator` XML / 截屏 |
| **跨崩溃现场留存** | 重启后自动回载上次崩溃堆栈 + 前 20 条日志 + 最近 12 条失败请求 | 进程退出即断开，需人工翻 Logcat | 不支持 | 仅全系统噪音 Logcat |
| **三合一零安装浏览器工作台（免 IDE 绑定）** | 内嵌 `<= 180 KB` Gzip 单文件界面（`localhost:18080`），支持可拖拽分栏、8 国语言、浅/深双主题与交互式 MCP 实时节点拓扑 | 必须启动 Android Studio | 旧版浏览器页面 | 无 Web 界面 |
| **Release 生产包体积开销** | `< 2 KB` R8 DEX 增量（`droidxray-noop`，零三方传递依赖） | 仅 IDE 侧 | 仅 Debug（老旧 AGP 兼容差） | 外部工具 |

---

## 全部 14 个内置标准 MCP 工具一览（6 大域）

除宿主通过 `DroidXRay.registerCustomTool(...)` 动态注册的业务工具外，DroidXRay V1.0 内置冻结 **14 个标准 MCP 工具**（完整 JSON Schema 见 [docs/06-Domain-Contracts-Spec.md](docs/06-Domain-Contracts-Spec.md)）：

| 调试域 | 工具名称 | 功能说明 |
| :--- | :--- | :--- |
| **全局诊断与单进程日志** | `app_get_overview` | 获取进程信息、PID、前台 Activity、JVM 内存水位、上次崩溃标记、已发现数据库/KV 列表与各探针状态。 |
| | `logs_query_recent` | 按级别、Tag、关键词检索当前 PID 环形日志缓冲，并可置顶附带最近一次未捕获崩溃堆栈。 |
| **网络抓包与运行时 Mock** | `network_list_recent` | 按时间倒序列出最近 OkHttp 请求摘要，支持 URL、Method、状态码及 `onlyErrors` 失败筛选。 |
| | `network_get_detail` | 按 `requestId` 读取脱敏后的完整请求/响应头、耗时与分段响应体（`bodyOffset` 续读）。 |
| | `network_upsert_mock_rule` | 动态新增或更新运行时 HTTP Mock 规则（子串或 `regex:` 匹配、状态码、Body、延迟与单次消费 `times`）。 |
| | `network_remove_mock_rules` | 列出当前生效的 Mock 规则、按 `ruleId` 删除单条规则，或 `clearAll = true` 一键清空。 |
| **SQLite / Room 数据库** | `db_inspect_schema` | 列出所有自动发现与已注册数据库，或返回指定 `dbName` 的表、视图与索引 DDL。 |
| | `db_execute_query` | 执行只读安全查询（仅放行 `SELECT`、`EXPLAIN` 与白名单只读 `PRAGMA`），支持参数绑定与分页。 |
| | `db_execute_mutation` | 在独立事务中执行参数化 `INSERT` / `UPDATE` / `DELETE`（默认拦截无 `WHERE` 子句的全表修改）。 |
| **Key-Value 键值存储** | `kv_list_stores_and_keys` | 枚举所有 `SP`、`DATASTORE`、`MMKV` 实例，或按关键词分页读取键值对与类型提示。 |
| | `kv_mutate_entry` | 对 SharedPreferences、Preferences DataStore 或 MMKV 执行 `SET`、`REMOVE` 或 `CLEAR_STORE`。 |
| **沙盒文件系统** | `fs_list_or_read` | 浏览私有沙盒目录（`files`、`cache`、`external_files`）或分段读取文本/Hex 摘要（Canonical Path 防穿越）。 |
| | `fs_write_or_delete` | 写入 UTF-8 文本或 Base64 小文件（上限 `512 KB`）或删除文件/空目录（禁止触碰 `databases` 与 `shared_prefs`）。 |
| **UI 语义树快照** | `ui_dump_hierarchy` | 导出前台 Activity 融合传统 `View` 与 **Jetpack Compose Semantics** 的精简语义层级树（坐标、`testTag`、文本与状态）。 |

---

## 生产包零残留与安全护栏

| 保障维度 | 工程实现机制 |
| :--- | :--- |
| **双包 `.api` 字节级镜像一致** | 通过 Kotlin Binary Compatibility Validator 强制校验 `:droidxray` 与 `:droidxray-noop` 的 `.api` 签名 100% 字节级一致（`./gradlew verifyNoopApiParity`）。 |
| **Release R8 增量 `< 2 KB`** | `:droidxray-noop` 零 Socket、零反射、零磁盘 I/O、零线程、零 Manifest 权限/组件声明，且无任何第三方传递依赖（仅 `kotlin-stdlib`），由 `./gradlew verifyReleaseZeroFootprint` 自动验收。 |
| **零强制第三方传递依赖** | `:droidxray` 仅依赖 `kotlin-stdlib` 与 `androidx.startup:startup-runtime`（自研 `ServerSocket` HTTP/SSE 微内核 + 原生 `org.json`）；可选生态库全部为 `compileOnly`，绝不泄漏进发布 POM。 |
| **回环绑定与防 DNS Rebinding** | 默认仅绑定 `127.0.0.1`（冲突时 `18080..18099` 自动顺延），每次请求严格校验 `Host` 与 `Origin` 阻断跨站浏览器攻击（`403 Forbidden`）。 |
| **局域网随机 Bearer 鉴权** | 仅在显式开启 `allowLanAccess = true` 时监听 `0.0.0.0`，并对所有非回环请求强制校验随机 `Authorization: Bearer <token>`（`401 Unauthorized`）。 |
| **敏感凭据自动脱敏** | 内置并支持扩展 Header 与 JSON 键名脱敏（`Authorization`、`Cookie`、`password`、`access_token`、`refresh_token` 等），数据离开设备前即完成遮罩。 |
| **32 KB 大模型上下文护栏** | 任意 MCP 工具单次文本返回严格封顶 `32_768` UTF-8 字节（可配置），超限自动按结构化边界截断并附带分页游标。 |
| **内存与主线程硬预算** | 网络环形缓冲受条数与 `4 MB` 字节总水位双封顶；冷启动主线程耗时 `< 3 ms`；UI 树抓取 `1500 ms` 硬超时且严禁主线程 JSON 序列化。 |

### 核心 SLO 基线指标

| 维度 | 硬性指标 |
| :--- | :--- |
| Release 包体积增量（R8） | `< 2 KB`（零新增权限与组件） |
| Debug AAR 总包体积 | `<= 350 KB`（内嵌 `index.html.gzip <= 180 KB`） |
| App 冷启动主线程耗时 | `< 3 ms` |
| 运行时常驻内存增量 | `<= 8 MB`（网络缓冲 `4 MB` 硬封顶） |
| 系统版本兼容范围 | Android 6.0 (`API 23`) ~ Android 16 (`API 36`) |

---

## 本地开发与验证命令

环境要求：JDK 21、Android SDK（`compileSdk 35`、`build-tools 35.0.0`）、Node.js `>= 22.12`、`pnpm 10`。

```bash
# 1. 安装前端与桥接工作区依赖（web-console + mcp-stdio-bridge）
pnpm install --frozen-lockfile

# 2. 执行 Biome 规范检查、类型检查、构建与桥接验证
pnpm check

# 3. 执行完整 Android 单测、Spotless、Detekt、API 镜像锁与 Release 零残留验收
./gradlew check verifyReleaseZeroFootprint

# 4. 本地模拟 Maven 暂存发布并校验 POM 依赖纯净度
./gradlew publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity
```

### 规格驱动文档（Spec-Driven Docs）

参与开发或修改公开契约前，请先阅读 [AGENTS.md](AGENTS.md) 与 [docs/README.md](docs/README.md)：

- [docs/01-PRD-and-Scope.md](docs/01-PRD-and-Scope.md) — 产品范围、反目标清单与核心 SLO 指标
- [docs/02-Public-API-and-DX.md](docs/02-Public-API-and-DX.md) — 冻结公开 Kotlin API 与门面物理拆分原则
- [docs/04-Technical-Architecture.md](docs/04-Technical-Architecture.md) — 嵌入式 HTTP/SSE 微内核与并发线程模型
- [docs/06-Domain-Contracts-Spec.md](docs/06-Domain-Contracts-Spec.md) — HTTP 路由、安全中间件与全部 14 个 MCP 工具 Schema
- [docs/07-Golden-Verification.md](docs/07-Golden-Verification.md) — 黄金测试夹具、压测 E2E 与 Release 零残留验收清单

---

## License

本项目基于 [Apache License 2.0](LICENSE) 开源。
