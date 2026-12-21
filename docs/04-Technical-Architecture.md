# 04 - 运行时技术架构、线程模型与生命周期规范

## 1. 整体运行时分层架构

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ 外部客户端：Claude Code / Cursor (MCP HTTP/SSE)   |   浏览器 (Web Console) │
└───────────────────────────────┬───────────────────┴───────────┬────────────┘
                                │  adb forward tcp:18080        │
════════════════════════════════▼═══════════════════════════════▼═════════════
  宿主 Android App 主进程 (仅 Debug 构建包含以下运行时)
┌────────────────────────────────────────────────────────────────────────────┐
│ 1. 接入与安全网关层 (Embedded Socket Server - 默认绑定 127.0.0.1:18080)    │
│    • Host & Origin Guard (阻断 DNS Rebinding 与恶意网页跨站请求)           │
│    • LAN Bearer Auth Guard (仅 allowLanAccess=true 时启用)                 │
│    • Router: [/mcp] | [/api/v1/rpc] | [/api/v1/events] | [/api/v1/files/*] │
├───────────────────────────────────┬────────────────────────────────────────┤
│ 2. 协议编排与输出治理层           │                                        │
│    • MCP JSON-RPC 2.0 & Session   │  • Web Console RPC & SSE Broadcaster   │
│    • 32KB Context Size Truncator  │  • Header / JSON Key Masking Filter    │
├───────────────────────────────────┴────────────────────────────────────────┤
│ 3. 探针装配与工具注册层 (BuiltInProbeAssembler + McpToolRegistry)          │
│    • ClassPresenceGate 预检隔离，按需惰性实例化六大探针域：                │
│   ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────┐ ┌───────┐ │
│   │ Overview │ │ Network  │ │ SQLite / │ │ KV Store │ │Sandbox │ │UI Tree│ │
│   │ & Logcat │ │ & Mock   │ │ Room     │ │SP/DS/MMKV│ │ Files  │ │View/CP│ │
│   └──────────┘ └──────────┘ └──────────┘ └──────────┘ └────────┘ └───────┘ │
└────────────────────────────────────────────────────────────────────────────┘
```

## 2. 内嵌 HTTP/1.1 + SSE 微内核设计要点

为什么使用 `java.net.ServerSocket` 自研约 450 行的嵌入式微内核？除了彻底消灭第三方传递依赖冲突外，还针对 Android 端侧做了以下专门定制：

1. **不受 Android 9+ 明文流量限制影响**：Android `networkSecurityConfig` 的 `cleartextTrafficPermitted="false"` 仅拦截应用**向外发起**的 HTTP 客户端请求（如 `HttpURLConnection` / `OkHttp`），对进程内 `ServerSocket` 监听 `127.0.0.1` 接受 `adb forward` 入站连接**完全不受限制**，无需诱导宿主修改网络安全配置。
2. **零解压静态资源直出**：浏览器请求 `GET /` 时，若请求头 `Accept-Encoding` 包含 `gzip`，微内核直接将 AAR 资产 `assets/droidxray/index.html.gzip`（由 `web-console/dist/index.html.gz` 注入，改用 `.gzip` 后缀以避免 AGP 资产合并期自动解压 `.gz`）原始字节流配合 `Content-Encoding: gzip` 响应头零拷贝写出；若极少数调试工具不带 `gzip` 头，服务端通过 `GZIPInputStream` 流式解压回退。
3. **长连接与并发隔离**：
   * 普通 RPC 请求（`POST /mcp`、`POST /api/v1/rpc`）走固定容量为 `4` 的工作线程池 `DroidXRayDispatchers.io`，单次 Socket 读写超时设为 `15s`。
   * SSE 订阅长连接（`GET /mcp`、`GET /api/v1/events`）由独立的轻量连接表（上限最多保留 `4` 个活跃 SSE 订阅者，超出时踢掉最旧的失效连接）维护心跳（每 `15s` 发送 `: ping\n\n`），绝不占满常规 RPC 工作线程池！

## 3. 进程、初始化时序与生命周期治理

1. **多进程防抢占（Main Process Only）**：
   * `DroidXRayInitializer` 通过 `ProcessDetector.isMainProcess(context)`（API 28+ 直接调 `Application.getProcessName()`，API 23\~27 读取 `/proc/self/cmdline` 兜底，避免调用耗时的 `ActivityManager.getRunningAppProcesses()`）判断当前进程。
   * 默认仅在包名完全一致的主进程自动拉起服务；`:push`、`:remote` 等子进程直接跳过。
2. **`Application.onCreate()` 配置覆盖时序保证**：
   * AndroidX `App Startup` 的 `ContentProvider.onCreate()` 执行时机**早于**宿主 `Application.onCreate()`。
   * 为了避免“App Startup 先用默认 `18080` 启动了一遍，几毫秒后宿主在 `Application.onCreate()` 里调 `DroidXRay.configure { port = 19000 }` 导致二次重启抖动”，`DroidXRayInitializer` 将异步启动任务通过 `Handler(Looper.getMainLooper()).post { launchServerInBackground() }` 延迟到当前主线程启动帧末尾（即 `Application.onCreate()` 同步执行完毕之后）再真正绑定 `ServerSocket`！
3. **前台 Activity 弱引用追踪与后台 Socket 自愈**：
   * 注册 `Application.ActivityLifecycleCallbacks`，使用 `WeakReference<Activity>` 记录当前处于 `RESUMED`（或退而求其次 `STARTED`）状态的前台 `Activity`，严禁强引用导致 Activity 内存泄漏。
   * 当活跃 Activity 计数从 `0 -> 1`（应用从后台切回前台）时，后台线程自动校验 `ServerSocket.isClosed`；若曾被国产 ROM 后台冻结策略关闭，立即静默重新绑定端口。

## 4. 并发、锁与线程安全纪律

* **隔离线程池**：`DroidXRayDispatchers` 内部持有：
  * `acceptorThread`：单守护线程专门执行 `serverSocket.accept()`。
  * `rpcWorkerPool`：4 线程固定守护池（`Process.THREAD_PRIORITY_BACKGROUND`），处理所有 MCP / REST 请求与探针磁盘查询。
  * `sseWriterThread`：单线程串行向活跃 SSE 客户端推送心跳与实时网络/日志事件，防止多线程并发写同一 `OutputStream` 导致报文交错损坏。
* **网络环形缓冲内存双封顶**：
  * `NetworkRingBuffer` 使用 `ReentrantReadWriteLock` 保护。
  * **条数上限**：默认 `200` 条；**字节总水位上限**：硬编码 `4 * 1024 * 1024`（`4 MB`）。
  * OkHttp 拦截器在读取响应体时：
    * 若响应 `Content-Type` 为二进制媒体流（`image/*`、`video/*`、`audio/*`、`application/octet-stream`、`application/zip`）或 `text/event-stream` 流式响应，**仅记录 Header 与元数据，绝不阻塞消费或缓存其 Body 流**！
    * 对于文本/JSON/XML/表单报文，使用有界 Tee 缓冲最多截取前 `maxBodyCaptureBytes`（默认 `256 KB`），且自动处理 OkHttp Gzip 透明压缩场景（识别 `Content-Encoding: gzip` 解压预览副本，原样透传底层原始网络流）。
* **未捕获崩溃钩子链式委托（Crash Snapshot）**：
  * 注册 `Thread.setDefaultUncaughtExceptionHandler` 时，**必须保存宿主原有的 `previousHandler`**（如 Crashlytics / Bugly / 系统默认崩溃处理器）。
  * 发生崩溃时，先以同步非阻塞方式将异常堆栈写入内存与 `cacheDir/droidxray_last_crash.json`（耗时 `< 5ms`），确保 App 重启后 AI 仍可通过 `logs_query_recent(includeLastCrash = true)` 读到上一次闪退现场，随后**无条件转交给 `previousHandler.uncaughtException(thread, throwable)`**。