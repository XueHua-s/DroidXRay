# 05 - 架构决策记录 (Architecture Decision Records)

任何后续迭代或 AI 辅助编码在试图推翻以下核心设计前，必须先审阅本决策记录。

---

## ADR-001：采用 MCP Streamable HTTP 单端口直连为主协议，附赠零依赖 Stdio 桥接脚本

* **状态**：已锁定
* **背景**：现代主流 AI 编码客户端（Claude Code、Cursor、VS Code Copilot 等）均已支持 MCP **Streamable HTTP (`POST/GET /mcp`)**，部分早期客户端仅支持本地 `stdio` 进程通信。
* **决策**：手机端直接暴露标准 MCP Streamable HTTP 端点（配合系统自带的 `adb forward tcp:18080 tcp:18080` 直连），同时在仓库 `tools/mcp-stdio-bridge/` 提供零运行时 npm 依赖的 Node.js 转发桥接包 `@droidxray/mcp-stdio-bridge`（由 `src/*.ts` 经 `tsdown` 构建为 `tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs`，支持 `npx` 免克隆运行）兼容纯 `stdio` 客户端。
* **理由**：让 95% 的主流用户在无需安装任何桌面守护进程或全局 npm 包的前提下，两行终端命令在 10 秒内连上真机，最大化开源首发的试用转化率。

---

## ADR-002：零第三方 HTTP 服务端与 JSON 库运行时依赖

* **状态**：已锁定
* **背景**：Android 宿主工程对 `OkHttp`、`Kotlinx Serialization`、`Coroutines`、`Ktor`、`Gson` 的版本极其敏感，一旦调试库引入高版本传递依赖，极易引发宿主编译或运行期 `NoSuchMethodError`。
* **决策**：`:droidxray` 仅依赖 Kotlin 标准库与 `androidx.startup:startup-runtime`；HTTP/SSE 微内核基于 `java.net.ServerSocket` 自研，JSON 解析与生成基于 Android 系统内置的 `org.json.JSONObject` / `JSONArray` 封装类型安全读写器。
* **理由**：实现彻底的“零依赖冲突”，并将核心代码体积压至 `150 KB` 以内。

---

## ADR-003：可选三方库桥接采用“物理拆分门面类 + 内部 ClassPresenceGate”双层隔离

* **状态**：已锁定
* **背景**：若将 `okhttp3.Interceptor`、`DataStore`、`SupportSQLiteDatabase` 放在同一个 `DroidXRay` 单例的方法参数中，缺失任一 `compileOnly` 库的宿主在加载 `DroidXRay` 类或运行 Lint/R8 时会触发类解析失败。
* **决策**：
  1. **公开 API 层**：主入口 `DroidXRay` 保持纯 Android SDK 签名；第三方类型桥接物理拆分为 `DroidXRayOkHttp`、`DroidXRayDataStore`、`DroidXRaySqlite` 三个独立公开对象。
  2. **内部探针层**：通过不含任何第三方 `import` 的 `ClassPresenceGate.isPresent(fqcn)` 执行 `Class.forName(fqcn, false, classLoader)` 预检，通过后才实例化独立子包下的桥接探针类。
* **理由**：利用 JVM 惰性类加载机制，从编译期到运行期 100% 保证“宿主缺什么库都不会崩”。

---

## ADR-004：拒绝 AGP 编译期字节码插桩，网络层采用显式单行 Interceptor

* **状态**：已锁定
* **背景**：开发 AGP `AsmClassVisitorFactory` 虽能免手写挂载 OkHttp 拦截器，但极易随 AGP 版本升级破裂并拖慢全量编译速度。
* **决策**：V1 坚决不做 Gradle 字节码插件；网络层采用与 `Chucker` 一致的显式单行 `.addInterceptor(DroidXRayOkHttp.interceptor())`，其余五大探针域（SQLite、KV、Files、Logcat、UI Tree）保持零代码自动发现。
* **理由**：极大降低开发者接入新开源库时的信任门槛与编译期故障率。

---

## ADR-005：双构件镜像签名（`droidxray` + `droidxray-noop`），不拆分第三个 `-api` 包

* **状态**：已锁定
* **背景**：如果抽离公共 `droidxray-api` 模块，该模块会被 `implementation` 打入正式 Release 包的 DEX 类表中。
* **决策**：仅发布 `droidxray` 与 `droidxray-noop` 两个 Maven 构件，在 CI 中强制校验两者的 `.api` 二进制签名文件完全相等，且 `droidxray-noop` 的 `AndroidManifest.xml` 保持纯空（不污染 Release 包权限）。
* **理由**：确保 Release 生产包无多余接口类残留、无多余 `INTERNET` 权限注入。

---

## ADR-006：延迟至主线程首帧末尾绑定 Socket，消除 App Startup 与 `Application.onCreate` 时序竞态

* **状态**：已锁定
* **背景**：`App Startup` 的 `Initializer.create()` 早于 `Application.onCreate()` 执行；若在 `Initializer` 内立即按默认配置启动 Socket，用户在 `Application.onCreate()` 中调用 `DroidXRay.configure { port = ... }` 时就会引发无谓的端口解绑与重绑。
* **决策**：`DroidXRayInitializer` 在主线程通过 `Handler(Looper.getMainLooper()).post { ... }` 将实际后台启动动作推迟到 `Application.onCreate()` 同步执行结束之后（若用户在此之前已显式调用 `DroidXRay.start()` 则幂等跳过）。
* **理由**：兼顾“不写一行代码自动启动”和“在 `Application.onCreate` 中自定义配置一次生效不抖动”。