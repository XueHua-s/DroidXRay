# DroidXRay 全局编码宪章 (AGENTS.md)

本文件适用于人类开发者与所有 AI 编码代理（Claude Code / Cursor / Codex / Windsurf / Gemini）。遵循“短指令 + 按需加载技能”原则：本文件仅保留项目北极星愿景、不可违背的工程红线与无法从代码推断的仓库约定；领域工作流按需读取 `.agents/skills/`。

## 1. 项目愿景与北极星

`DroidXRay` 是一行 `debugImplementation` 即可嵌入 Android 应用进程内部的轻量调试运行时（Release 包使用无负担空壳 `droidxray-noop`）。应用启动后免 Root 通过 `adb forward`（或可选局域网鉴权）在同一端口同时提供：

* **给 AI 编程助手的进程内“透视眼”（MCP Streamable HTTP）**：让 Claude Code / Cursor 直接检视 Room/SQLite 实时表数据、读写 DataStore/MMKV/SP 键值、拉取失败 OkHttp 完整报文、检视 View/Compose 语义树并现场注入接口 Mock，终结外部 `adb` 只能慢速截屏的“半盲”调试。
* **给人类开发者的现代本地调试台（单文件 Web Inspector）**：浏览器即开即用的现代版 `Android-Debug-Database`，零桌面端安装、零原生 C++ 依赖冲突。
* **首屏 5 秒北极星验收**：用户在真机点击登录无响应 → 终端对 AI 说“刚点登录没反应，帮我查原因” → AI 通过 DroidXRay 在秒级抓出 OkHttp `401` 与 MMKV 过期/空 Token，现场定位并修复代码。完整原始愿景见 `.agents/skills/droidxray-project/references/origin-vision.md`。

## 2. 绝对工程红线（违反即阻断合并）

1. **生产环境绝对零泄漏（Zero Production Footprint）**：`:droidxray-noop` 严禁包含网络 Socket、反射、磁盘 I/O、线程创建、任何 `AndroidManifest` 权限/组件声明或运行时第三方传递依赖；经 R8 压缩后宿主 DEX 增量 `< 2 KB`。`:droidxray` 与 `:droidxray-noop` 的 `.api` 二进制公共签名必须 100% 字节级一致（`./gradlew verifyNoopApiParity`）。
2. **宿主免崩溃与 `compileOnly` 物理隔离**：可选三方生态库（OkHttp、Room/AndroidX SQLite、DataStore、MMKV、Compose UI）一律声明为 `compileOnly`。主入口 `DroidXRay` / `DroidXRayConfig` 严禁在方法签名中暴露任何三方类型；三方桥接必须拆分至独立门面类（`DroidXRayOkHttp`、`DroidXRayDataStore`、`DroidXRaySqlite`），内部探针须经 `ClassPresenceGate` 预检后再按需加载。严禁吞掉 `CancellationException` 或捕获致命 JVM `Error`（仅隔离 `NoClassDefFoundError` / `NoSuchMethodError` 并优雅降级为 `UNAVAILABLE`）。
3. **零强制第三方传递依赖**：`:droidxray` 的运行时 `implementation` 依赖仅限 Kotlin 标准库与 `androidx.startup:startup-runtime`；嵌入式 HTTP/SSE 微内核与 JSON 编解码采用 `java.net.ServerSocket` 与原生 `org.json.*` 自研实现，严禁引入 Ktor、Netty、Gson、Jackson 或 `kotlinx-serialization`。
4. **安全回环绑定与防 DNS Rebinding**：默认仅绑定 `127.0.0.1`（冲突时 `18080..18099` 自动顺延），强制校验 `Host` 与 `Origin` 为本地源以阻断浏览器跨站访问；仅在 `allowLanAccess = true` 时绑定 `0.0.0.0` 并对非回环请求强制校验随机 Bearer Token。
5. **大模型上下文窗口护栏**：任何 MCP Tool 返回的单次文本负载严格 `<= 32 KB`（`32_768` UTF-8 字节，可配置），超限必须结构化截断并附带分页游标与 `truncated = true`。

## 3. 仓库关键约定（不可从代码自动推断）

* **规格驱动（SSOT）**：`docs/01`~`08` 为唯一需求、API、Schema 与验收事实来源（见 `docs/README.md`）。修改公开 API 或 MCP 工具契约前先核对 `docs/02-Public-API-and-DX.md` 与 `docs/06-Domain-Contracts-Spec.md`。
* **编译与并发纪律**：Kotlin 2.0+ 强制开启 `explicitApi()`，`minSdk = 23` / `compileSdk = 35`。所有 Socket/文件/数据库操作运行于 `DroidXRayDispatchers.io`（4 线程后台守护池）；仅 UI 树快照限时切入主线程（目标 `< 8ms`，硬超时 `1500ms`，严禁主线程 JSON 序列化）；`DroidXRayInitializer` 通过主线程首帧末尾异步投递启动（冷启动主线程耗时 `< 3ms`）。
* **体积硬上限**：`:droidxray` AAR `<= 350 KB`，内嵌 Gzip 单文件 Web 控制台 `<= 180 KB`（Vite 构建输出 `web-console/dist/index.html.gz`，注入 AAR 资产 `assets/droidxray/index.html.gzip` 以规避 AGP 自动解压 `.gz`）；网络缓存受条数与 `4 MB` 字节双封顶。
* **原子化开发与文件行数红线**：单个生产业务代码文件**不得超过 500 行（`<= 500 LOC`）**；按深模块的知识边界拆分，切勿为了凑行数制造浅层透传文件。
* **阶段交接优先于长会话压缩**：完成一个 Milestone 或分叉并行开发（如 Android 运行时 vs `web-console/`）时，将目标、已验证决策与精确文件路径写入简短交接备忘并开启新会话，避免长线程有损压缩。

## 4. 项目技能索引（按需加载）

所有技能统一维护于 `.agents/skills/`（`.claude/skills` 软链接指向此处），仅在任务匹配时加载：

* `droidxray-project`：DroidXRay 原始愿景、文档按需路由、Milestone 1–5 垂直切片执行与阶段交接模板。
* `atomic-development`：原子化垂直切片开发与单业务文件 `<= 500` 行约束及校验脚本。
* `software-design-philosophy`：《软件设计的哲学》深模块设计、信息隐藏与复杂度诊断框架。
* `kotlin-api-design`：Kotlin 显式公开 API 设计、双包 `.api` 镜像一致与 `compileOnly` 门面隔离。
* `mcp-builder`：零依赖 Kotlin MCP Streamable HTTP 服务端与工具 Schema 设计及协议验证。
* `r8-analyzer`：Android R8 混淆/裁剪规则审查与 Release 零体积残留校验。
* `anr-audit-and-fix`：Android 主线程阻塞、ANR 风险静态审计与堆栈定位。
* `vite`：`web-console/` 的 Vite + Preact + `vite-plugin-singlefile` 单文件打包与 Gzip 体积控制。
* `frontend-design`：高密度暗黑 Web 调试台视觉规范与渲染截图自检流程。
* `release-kotlin-library`：Maven Central 发版前校验、人工审批门禁与产物回读验证。
