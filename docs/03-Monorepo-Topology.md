# 03 - Monorepo 目录拓扑与跨语言构建流水线

`DroidXRay` 采用 **Gradle (Kotlin/Android) + pnpm (Web Console & Stdio Bridge)** 混合单仓（Monorepo）结构。所有子模块保持严格单向无环依赖（DAG），支持 `./gradlew check` 完成前端编译、Gzip 体积断言、JVM 黄金单测与双包 API 镜像校验，并由独立任务 `./gradlew verifyReleaseZeroFootprint` 完成 AAR `<= 350 KB` 与 Release R8 `< 2 KB` 零残留验收。

## 1. 仓库完整目录拓扑

```text
droidxray/
├── AGENTS.md                           # AI 协作全局编码宪章
├── CLAUDE.md -> AGENTS.md              # 符号链接，自动兼容 Claude Code 上下文加载
├── THIRD_PARTY_NOTICES.md              # 运行时、内嵌 Web 资产与仓库开发技能第三方许可证声明
├── package.json                        # pnpm Workspace 根清单（统一 Biome 校验、构建与测试脚本）
├── pnpm-workspace.yaml                 # 注册 web-console 与 tools/mcp-stdio-bridge 工作区
├── pnpm-lock.yaml                      # 单仓统一前端与工具链依赖锁文件
├── build.gradle.kts                    # 根构建脚本（聚合 droidxray.quality、verifyNoopApiParity、verifyReleaseZeroFootprint）
├── settings.gradle.kts                 # includeBuild("build-logic") 并注册 :droidxray, :droidxray-noop, :sample-app, :sample-barebone
├── gradle/
│   └── libs.versions.toml              # 统一依赖版本目录（Version Catalog）
├── build-logic/                        # 【Composite Build 约定插件与自定义门禁任务】
│   └── convention/src/main/kotlin/io/droidxray/buildlogic/
│       ├── DroidXRayAndroidLibraryPlugin.kt # Android 库模块公共编译、explicitApi() 与 BCV 配置
│       ├── DroidXRayQualityPlugin.kt        # Spotless (ktlint) 与 Detekt 静态检查约定
│       ├── DroidXRayMavenPublishPlugin.kt   # 基于 Gradle maven-publish + signing 的发版与 POM 装配
│       ├── BuildWebConsoleTask.kt           # 驱动 pnpm 构建并将 dist/index.html.gz 注入为 index.html.gzip
│       ├── VerifyWebConsoleSizeTask.kt      # 内嵌 index.html.gzip <= 180 KB 体积硬门禁
│       ├── VerifyNoopApiParityTask.kt       # :droidxray 与 :droidxray-noop .api 逐字节镜像锁
│       ├── VerifyReleaseZeroFootprintTask.kt# Release R8 零内部类、零权限泄漏与 < 2 KB DEX 增量校验
│       └── VerifyMavenPomPurityTask.kt      # 校验发布 POM 零 compileOnly 三方依赖泄漏
├── docs/                               # 规格驱动工程文档集（01 ~ 08）
│
├── droidxray-noop/                      # 【Release 空壳产物】零逻辑、零权限、零运行时三方依赖
│   ├── build.gradle.kts
│   ├── api/droidxray-noop.api           # 二进制公共签名锁文件（CI 强制与 droidxray.api 逐字节比对）
│   ├── consumer-rules.pro              # 引导宿主 R8 内联擦除空配置调用的混淆规则
│   └── src/main/
│       ├── AndroidManifest.xml         # 纯空 <manifest />，严禁声明 INTERNET 权限或 Provider！
│       └── kotlin/io/droidxray/         # 5 个公开类型的极简空实现（DroidXRay, DroidXRayConfig, DroidXRayOkHttp 等）
│
├── droidxray/                           # 【Debug 核心产物】嵌入式 MCP + Web 调试运行时
│   ├── build.gradle.kts                # 挂载 buildWebConsole 任务并将生成目录注册入 assets.srcDirs
│   ├── api/droidxray.api                # 二进制公共签名锁文件
│   ├── consumer-rules.pro              # 保留 App Startup Initializer 与可选桥接入口规则
│   └── src/
│       ├── main/
│       │   ├── AndroidManifest.xml     # 声明 INTERNET 权限（仅 Debug 合并）与 App Startup Initializer
│       │   └── kotlin/io/droidxray/
│       │       ├── DroidXRay.kt         # 核心公开门面（零三方类型依赖）
│       │       ├── DroidXRayConfig.kt   # 公开配置类
│       │       ├── DroidXRayOkHttp.kt   # OkHttp 隔离公开门面
│       │       ├── DroidXRayDataStore.kt# DataStore 隔离公开门面
│       │       ├── DroidXRaySqlite.kt   # SupportSQLiteDatabase 隔离公开门面
│       │       └── internal/           # 全部标记为 internal
│       │           ├── startup/        # DroidXRayInitializer、主进程判定、Activity 生命周期追踪器
│       │           ├── server/         # ServerSocket HTTP/1.1 + SSE 微内核、Host/Origin 防护与 Bearer 鉴权
│       │           ├── mcp/            # JSON-RPC 2.0 引擎、Session 管理、14+N 工具路由、32KB 截断器
│       │           ├── console/        # 服务于 Web 调试台的 /api/v1/* 处理器与 SSE 实时事件广播站
│       │           ├── probes/         # 六大探针域（严格经过 ClassPresenceGate 按需加载）
│       │           │   ├── overview/   # App 基础信息、内存水位与探针激活矩阵
│       │           │   ├── logcat/     # 当前 PID 日志流采集协程与 Thread.UncaughtExceptionHandler 链式包装
│       │           │   ├── network/    # OkHttp 抓包 Tee 流、4MB 封顶环形缓冲与动态 Mock 匹配器
│       │           │   ├── sqlite/     # databaseList 扫描、已注册 DB 池与 SQL 只读/防误删预检执行器
│       │           │   ├── kv/         # SP / Preferences DataStore / MMKV 隔离适配器
│       │           │   ├── files/      # CanonicalPath 防穿越校验、目录枚举、分段读取与上传/删除
│       │           │   └── ui/         # 前台 DecorView 遍历 + AndroidComposeView 语义树反射/编译期隔离提取器
│       │           └── util/           # org.json 类型安全封装、脱敏掩码器、SafeCatcher、DroidXRayDispatchers
│       └── test/                       # JVM 单元测试（HTTP 报文解析、MCP 协议、SQL 安全预检、脱敏、截断）
│
├── web-console/                        # 【前端工作台】Preact + Tailwind CSS + Vite 单文件应用
│   ├── package.json
│   ├── vite.config.ts                  # vite-plugin-singlefile + 构建后自动生成 dist/index.html.gz
│   └── src/
│       ├── transport/                  # /api/v1/rpc 客户端与 /api/v1/events SSE 自动重连订阅
│       └── panels/                     # Overview, Network & Mock, SQLite Studio, KV Editor, File Explorer, UI Tree, Logs
│
├── tools/
│   └── mcp-stdio-bridge/               # 【零依赖 Stdio 桥接 CLI】@droidxray/mcp-stdio-bridge
│       ├── package.json
│       ├── tsdown.config.ts            # 将 TypeScript 源码打包为单文件 ESM CLI
│       ├── src/                        # cli.ts, bridge.ts, adb.ts, session.ts, sse.ts, config.ts
│       └── dist/
│           └── droidxray-bridge.mjs    # 构建产物（供仅支持 stdio 的 MCP 客户端转发 HTTP + 自动 adb forward）
│
├── sample-app/                         # 【全功能演练宿主】集成 Room + DataStore + MMKV + OkHttp + Compose
└── sample-barebone/                    # 【零三方库纯净宿主】验证缺失所有 compileOnly 库时的绝对免崩能力
```

## 2. 模块依赖拓扑与 `compileOnly` 版本基线

```text
               ┌────────────────────┐
               │    web-console     │ (pnpm build -> dist/index.html.gz -> build/generated/assets/droidxray/index.html.gzip)
               └─────────┬──────────┘
                         │ Gradle Task Input/Output 绑定
                         ▼
┌──────────────┐   debugImplementation    ┌───────────────────┐
│ :sample-app  ├─────────────────────────►│    :droidxray      │
│              │  releaseImplementation   ├───────────────────┤
│              ├─────────────────────────►│  :droidxray-noop   │
└──────────────┘                          └───────────────────┘
```

在 `gradle/libs.versions.toml` 中，`:droidxray` 与 `:droidxray-noop` 用于编译桥接类的 `compileOnly` 依赖采用主流稳定最低兼容签名版本（确保兼容最广泛的宿主版本）：

* `okhttp`: `4.12.0`（其 `Interceptor` 与 `Chain` 核心接口自 3.x 至 5.x 均保持二进制兼容）
* `androidx.datastore:datastore-preferences`: `1.0.0`（兼容 `1.0.x ~ 1.1.x+`）
* `androidx.sqlite:sqlite`: `2.3.0`（兼容 Room `2.5.x ~ 2.7.x+`）
* `com.tencent:mmkv`: `1.3.0`（兼容 `1.2.x ~ 2.x`）
* `androidx.compose.ui:ui`: `1.5.0`（仅 `:droidxray` 需要 `compileOnly`，用于类型安全读取 `SemanticsOwner`）

## 3. 跨语言确定性构建流水线（Gradle + pnpm）

1. **增量缓存与免 Node 环境降级策略**：
   * `:droidxray` 中定义 `register<BuildWebConsoleTask>("buildWebConsole")` 任务：声明 `web-console/src`、`web-console/index.html`、`web-console/package.json`、`web-console/vite.config.ts` 与仓库根 `pnpm-lock.yaml` 为输入文件（`@InputFiles`），将 Vite 产出的 `web-console/dist/index.html.gz` 复制到输出路径 `layout.buildDirectory.file("generated/assets/droidxray/index.html.gzip")`（`@OutputFile`，最终打包为 AAR 内 `assets/droidxray/index.html.gzip` 并配置 `androidResources.noCompress += "gzip"`，防止 AGP 合并资产时自动解压并剥离 `.gz` 后缀）。
   * 若前端源码无变更，Gradle 直接命中 `UP-TO-DATE` 缓存，耗时 `0ms`。
2. **硬性体积断言任务（`verifyWebConsoleSize`）**：
   * 紧随 `buildWebConsole` 之后（`VerifyWebConsoleSizeTask`）校验生成的 `droidxray/index.html.gzip`（源自 `web-console/dist/index.html.gz`）字节大小：若 `> 184_320` 字节（`180 KB`），立即抛出 `GradleException` 阻断打包。
3. **双包 API 镜像一致性锁（`verifyNoopApiParity`）**：
   * 挂载至根工程 `check` 生命周期：自动读取 `droidxray/api/droidxray.api`（将文件头模块名归一化后）与 `droidxray-noop/api/droidxray-noop.api` 进行逐行精确对比，不一致则构建失败并打印 Diff。