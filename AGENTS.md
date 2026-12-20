# DroidMCP 全局编码宪章 (AGENTS.md)

本文件适用于人类开发者及所有 AI 编码代理（Claude Code / Cursor / Codex / Windsurf / Gemini）。在修改或新增任何代码前，必须严格遵守以下工程边界与架构铁律。

## 1. 项目一句话定位

`DroidMCP` 是一个通过 `debugImplementation` 零侵入嵌入 Android 应用进程内部的调试运行时：同时向 AI 编程助手暴露标准 **MCP (Model Context Protocol)** 工具集端点，并向人类开发者提供单文件 **现代 Web 调试工作台**（实时检视与操控 Network & Mock、SQLite/Room、SharedPreferences/DataStore/MMKV、沙盒文件、Logcat 与 View/Compose 语义树）。

## 2. 绝对工程红线（违反即阻断合并）

1. **生产环境零泄漏（Zero Production Footprint）**
   * `:droidmcp-noop` 模块严禁包含任何网络 Socket、反射、磁盘 I/O、线程创建、`AndroidManifest` 权限/组件声明或运行时第三方传递依赖。
   * `:droidmcp`（Debug 核心包）与 `:droidmcp-noop`（Release 空壳包）的 **Public Kotlin/Java 二进制签名（`.api` 文件）必须 100% 字节级一致**，任何 API 变更必须通过 `./gradlew verifyNoopApiParity`。
2. **宿主绝对免崩溃与可选依赖类隔离（Host Never Crashes & Classpath Isolation）**
   * 所有对宿主可选框架（`OkHttp`、`Room/AndroidX SQLite`、`DataStore`、`MMKV`、`Compose UI`）的引用必须声明为 Gradle `compileOnly`。
   * **严禁在核心入口类 `DroidMcp` 的方法签名中直接暴露任何 `compileOnly` 第三方类型**！涉及第三方类型的公开桥接 API 必须拆分至独立的门面类（`DroidMcpOkHttp`、`DroidMcpDataStore`、`DroidMcpSqlite`），内部探针实现也必须经过 `ClassPresenceGate` 预检后再按需加载独立桥接类，彻底杜绝宿主缺失某库时触发 `NoClassDefFoundError` 或 `VerifyError`。
   * 严禁吞掉协程 `CancellationException`；严禁捕获 `OutOfMemoryError` / `StackOverflowError` 等致命 JVM `Error`，但必须隔离捕获 `LinkageError` 子类中的 `NoClassDefFoundError` / `NoSuchMethodError`（防宿主三方库版本极端不兼容）并将对应探针优雅降级为 `UNAVAILABLE`。
3. **零强制第三方传递依赖冲突**
   * `:droidmcp` 的公开与传递 `implementation` 依赖仅限 Kotlin 标准库与 `androidx.startup:startup-runtime`。
   * 嵌入式 HTTP/SSE/WebSocket 服务与 JSON 序列化必须采用基于 JDK / Android 原生 API（`java.net.ServerSocket`、`org.json.*`）的零外部依赖实现，严禁引入 Ktor、Netty、Gson、Jackson 或 `kotlinx-serialization` 污染宿主依赖树。
4. **安全回环绑定与防 DNS Rebinding 攻击**
   * 内置服务端默认仅绑定 `127.0.0.1`（通过 `adb forward tcp:18080 tcp:18080` 访问）。
   * **强制校验 `Host` 与 `Origin` 请求头**：回环模式下仅接受 `Host` 为 `localhost` / `127.0.0.1` / `[::1]`（含端口），且当存在 `Origin` 头时必须同样匹配本地源，防止恶意外部网页通过浏览器发起本地端口跨站请求（DNS Rebinding / CSRF）。
   * 仅当显式配置 `allowLanAccess = true` 时才绑定 `0.0.0.0`，此时所有 `/mcp` 与 `/api/*` 请求强制校验启动期随机生成的 Bearer Token。
5. **大模型上下文窗口保护（Context Window Guard）**
   * 任何 MCP Tool 返回的单次文本负载严格 `<= 32 KB`（`32_768` UTF-8 字节，可配置）。超出部分必须结构化截断并返回分页游标（`nextOffset` / `nextCursor`）与 `truncated = true` 标记。

## 3. Monorepo 模块职责速查

| 模块路径 | 产物类型 | 依赖与体积约束 |
| :--- | :--- | :--- |
| `:droidmcp` | Debug 核心 AAR | `implementation` 仅含 Kotlin Stdlib + App Startup；可选生态库一律 `compileOnly`；总 AAR `<= 350 KB` |
| `:droidmcp-noop` | Release 空壳 AAR | `AndroidManifest.xml` 无组件无权限；经 R8 压缩后宿主增量 `< 2 KB` |
| `web-console/` | 单文件内联 Web 调试台 | Preact + Tailwind + Vite 单文件打包并 Gzip 预压缩为 `index.html.gz`，硬上限 `<= 180 KB` |
| `tools/mcp-stdio-bridge/` | 可选本地辅助脚本 | 零依赖 Node.js 单文件脚本，供仅支持 `stdio` 模式的旧版 MCP 客户端自动执行 `adb forward` 并桥接至 HTTP |
| `:sample-app` | 全栈宿主验收工程 | 完整集成 Room、DataStore、MMKV、OkHttp、Compose UI 的演练与 E2E 测试宿主 |
| `:sample-barebone` | 纯净零三方库宿主 | 不引入任何三方库的最小 Android 壳工程，专用于 CI 验证“缺失全部可选依赖时绝不崩溃” |

## 4. 代码风格与并发约定

* 语言与编译：Kotlin 2.0+，强制开启 `explicitApi()` 严格模式；`minSdk = 23`，`compileSdk = 35`。
* 线程纪律：所有 Socket 监听、文件 I/O 与数据库查询必须在独立守护线程池 `DroidMcpDispatchers.io`（固定 4 线程，后台优先级）中运行；仅 UI 树快照允许限时切入主线程（单次主线程同步采集目标耗时 `< 8ms`，硬超时 `1500ms`，且严禁在主线程执行 JSON 序列化）。