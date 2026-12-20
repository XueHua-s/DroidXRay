# DroidMCP

**In-process MCP debugging bridge and zero-footprint Web inspector for Android debug builds.**

> *Chrome DevTools MCP & Local Web Inspector, embedded right inside your Android Debug app.*

`DroidMCP` 是一个通过 `debugImplementation` 零侵入嵌入 Android 应用进程内部的调试运行时：在同一本地回环端口（默认 `127.0.0.1:18080`）上，同时向 **Claude Code / Cursor / Windsurf / Cline** 等 AI 编程助手暴露标准 **MCP (Model Context Protocol) Streamable HTTP** 工具端点，并向人类开发者提供单文件内联 **Web 调试工作台**。

> **当前仓库状态**：已完成前期规格驱动设计（Spec-Driven Docs 基线冻结与工程宪章归档），准备进入 **Milestone 1** 脚手架与核心闭环实现阶段。

---

## 核心定位与设计亮点

- **进程内真实上下文（AI 不再“盲调”）**：突破外部 `adb` 只能截屏和拉取噪音日志的局限，直接向 AI 代理开放 6 大调试域、**14 个内置标准 MCP 工具**及宿主自定义业务工具扩展槽：
  - **App 概览与单进程 Logcat**：进程运行态健康面板、单 PID 过滤日志与链式未捕获崩溃快照。
  - **Network 抓包与运行时 Mock**：OkHttp 环形缓冲抓包、敏感 Header/JSON 字段脱敏、动态改状态码/报文/注入延迟。
  - **SQLite / Room 数据库**：自动发现数据库 + 注册加密/自定义 `SupportSQLiteDatabase`，支持 DDL 内省、只读 SQL 安全查询与防全表误删事务修改。
  - **Key-Value 存储**：统一读写原生 `SharedPreferences`、**Jetpack Preferences DataStore** 与 **Tencent MMKV**。
  - **Sandbox 沙盒文件**：Canonical Path 防路径穿越的文件浏览、文本分段预览、二进制上传/下载与测试文件写入删除。
  - **UI 语义树快照**：融合传统 Android `View` 树与 **Jetpack Compose Semantics** 节点树导出。
- **生产包绝对零残留（Zero Production Footprint）**：Release 构建通过 `:droidmcp-noop` 空壳镜像实现零网络、零权限、零反射与零第三方传递依赖，经 R8 压缩后 DEX 增量 `< 2 KB`。
- **零第三方依赖冲突与按需类隔离**：`:droidmcp` 运行时仅依赖 Kotlin Stdlib 与 `androidx.startup:startup-runtime`（自研 `ServerSocket` HTTP/SSE 微内核 + 原生 `org.json`）；可选生态库全部声明为 `compileOnly`，并通过物理拆分门面类（`DroidMcpOkHttp` / `DroidMcpDataStore` / `DroidMcpSqlite`）与 `ClassPresenceGate` 彻底杜绝 `NoClassDefFoundError`。
- **安全默认与上下文护栏**：默认仅绑定 `127.0.0.1` 并强制校验 `Host` / `Origin` 防御 DNS Rebinding（启用局域网访问时强制 Bearer Token 鉴权）；所有 MCP 返回负载硬控 `<= 32 KB` 并自动结构化分页截断。

---

## 接入预览（API 契约已冻结）

### 1. 零代码基础接入（自动启用 SQLite / SP / MMKV / Files / Logcat / UI Tree）

```kotlin
dependencies {
    debugImplementation("io.github.droidmcp:droidmcp:0.1.0")
    releaseImplementation("io.github.droidmcp:droidmcp-noop:0.1.0")
}
```

App 启动后，Logcat 将打印可直接复制的连接引导面板：

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ 🚀 DroidMCP Server started on 127.0.0.1:18080 (PID: 24918)               │
│                                                                          │
│ 1. Forward port via ADB:                                                 │
│    adb forward tcp:18080 tcp:18080                                       │
│ 2. Open Web Console:                                                     │
│    http://localhost:18080                                                │
│ 3. Connect Claude Code (MCP):                                            │
│    claude mcp add --transport http droidmcp http://localhost:18080/mcp   │
└──────────────────────────────────────────────────────────────────────────┘
```

### 2. 进阶接入（OkHttp 抓包/Mock、DataStore/加密库注册与全局配置）

```kotlin
// 1. 挂载 OkHttp 抓包与运行时在线 Mock 拦截器（独立桥接类，Release 下为直通空操作）
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidMcpOkHttp.interceptor())
    .build()

// 2. （可选）在 Application.onCreate 中定制端口、脱敏规则或业务自定义 AI 工具
DroidMcp.configure {
    port = 18080
    allowLanAccess = false
    maxNetworkRecords = 300
    redactHeaders("Authorization", "Cookie", "X-Api-Key")
    redactJsonKeys("password", "access_token", "refresh_token")
}

// 3. （可选）注册 Jetpack Preferences DataStore 或加密/内存 Room 数据库实例
DroidMcpDataStore.register("user_prefs", context.userPreferencesDataStore)
DroidMcpSqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase)
```

完整公开 API 签名与错误分级规范请参见 [docs/02-Public-API-and-DX.md](docs/02-Public-API-and-DX.md)。

---

## 核心 SLO 基线指标

| 维度 | 硬性指标 |
| :--- | :--- |
| **Release 包体积增量** | `< 2 KB`（开启 R8 后趋近 `0 Bytes`，且零新增权限与组件） |
| **Debug AAR 总包体积** | `<= 350 KB`（内嵌 Gzip 单文件 Web 控制台 `index.html.gz <= 180 KB`） |
| **App 冷启动主线程耗时** | `< 3 ms`（主线程首帧末尾异步投递后台线程绑定 Socket） |
| **运行时常驻内存增量** | `<= 8 MB`（网络环形缓冲条数与 `4 MB` 字节总水位双重封顶） |
| **Android 兼容范围** | Android 6.0 (`API 23`) ~ Android 16 (`API 36`) |

---

## 规格驱动文档导航（Spec-Driven Docs）

在编写或修改任何代码前，人类开发者与 AI 编码代理请先阅读 [AGENTS.md](AGENTS.md) 与 [文档中心导读](docs/README.md)：

| 文档 | 核心主题 |
| :--- | :--- |
| [AGENTS.md](AGENTS.md) | 仓库级 AI 编码宪章、北极星愿景、绝对工程红线与 `.agents/skills/` 技能索引（`CLAUDE.md` 软链接指向此文件） |
| [docs/README.md](docs/README.md) | 文档中心总览、上下游依赖拓扑与分角色阅读路线 |
| [docs/01-PRD-and-Scope.md](docs/01-PRD-and-Scope.md) | 产品背景、MVP V1.0 范围、反目标清单与核心 SLO 指标 |
| [docs/02-Public-API-and-DX.md](docs/02-Public-API-and-DX.md) | 冻结的公开 Kotlin API 契约、桥接类物理拆分原则与错误分级 |
| [docs/03-Monorepo-Topology.md](docs/03-Monorepo-Topology.md) | Monorepo 模块拓扑、`compileOnly` 基线与 Gradle + pnpm 构建流水线 |
| [docs/04-Technical-Architecture.md](docs/04-Technical-Architecture.md) | 运行时分层架构、嵌入式 HTTP/SSE 微内核、线程隔离与生命周期治理 |
| [docs/05-ADR-Log.md](docs/05-ADR-Log.md) | 架构关键决策记录（ADR-001 ~ ADR-006） |
| [docs/06-Domain-Contracts-Spec.md](docs/06-Domain-Contracts-Spec.md) | HTTP 路由、安全中间件、14 个内置 MCP 工具精确 Schema 与探针防坑细则 |
| [docs/07-Golden-Verification.md](docs/07-Golden-Verification.md) | 黄金测试语料夹具、纯净宿主/压测 E2E 与 Release 零残留验收清单 |
| [docs/08-Engineering-Guardrails.md](docs/08-Engineering-Guardrails.md) | 自动化 CI 门禁、R8 混淆规则与五阶段垂直切片开发里程碑 |

---

## 开发里程碑（Vertical Slices）

详细完成判定（DoD）见 [docs/08-Engineering-Guardrails.md](docs/08-Engineering-Guardrails.md)：

1. **Milestone 1（Day 1–3）**：Monorepo 骨架、双包 API 镜像锁（`verifyNoopApiParity`）、Release 零残留校验、HTTP/MCP 微服务器与首批基础工具（`app_get_overview`、`logs_query_recent`）。
2. **Milestone 2（Day 4–6）**：`DroidMcpOkHttp` 抓包环形缓冲、流式/媒体跳过、敏感信息脱敏与运行时在线 Mock（4 个 `network_*` 工具）。
3. **Milestone 3（Day 7–10）**：`ClassPresenceGate` 全栈存储与沙盒文件探针（SQLite/Room、SP/DataStore/MMKV、沙盒文件共 7 个工具）及 `:sample-barebone` 免崩验收。
4. **Milestone 4（Day 11–14）**：`View` / Compose 语义树融合探针（`ui_dump_hierarchy`）与单文件内嵌 Web 调试台（`index.html.gz <= 180 KB`）。
5. **Milestone 5（Day 15–17）**：`mcp-stdio-bridge` 零依赖兼容脚本、Maven Central 发布流水线、首屏演示物料与社区首发。

---

## License

本项目基于 [Apache License 2.0](LICENSE) 开源。
