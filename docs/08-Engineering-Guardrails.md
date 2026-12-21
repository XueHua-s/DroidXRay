# 08 - 工程质量门禁与垂直切片开发路线图

为保证多模块跨端开发的一次编码准确率，严禁“把所有探针铺开写一半再拼装”。必须严格遵循以下自动化质量门禁与 **5 个垂直切片里程碑（Vertical Slices）** 推进。

---

## 1. 自动化工程门禁（CI Guardrails）

在 `Milestone 1` 初始化仓库时即刻配置并挂载至 `./gradlew check`：

1. **Kotlin Explicit API Strict Mode**：`:droidxray` 与 `:droidxray-noop` 均开启 `kotlin { explicitApi() }`，强制所有公开类、属性、函数显式声明可见性与返回类型。
2. **双包二进制签名镜像锁（`verifyNoopApiParity`）**：
   * 引入 `org.jetbrains.kotlinx.binary-compatibility-validator` 生成 `droidxray/api/droidxray.api` 与 `droidxray-noop/api/droidxray-noop.api`。
   * 任何公开方法增删改若未同步至 `:droidxray-noop`，`./gradlew check` 直接报错阻断。
3. **精准安全的 R8 Consumer 混淆规则**：
   * `droidxray-noop/consumer-rules.pro` 中**仅对返回 `Unit` (`void`) 的纯配置/注册方法**声明无副作用消除（切勿对有返回值的 `interceptor()` 或 `isRunning` 滥用 `-assumenosideeffects` 以免引发字节码栈校验问题；有返回值的方法依靠极简常量返回由 R8 自动内联折叠）：

     ```proguard
     -assumenosideeffects class io.droidxray.DroidXRay {
         public void configure(kotlin.jvm.functions.Function1);
         public void start(android.content.Context);
         public void stop();
         public void registerCustomTool(...);
         public static void registerCustomTool$default(...);
     }
     -assumenosideeffects class io.droidxray.DroidXRayDataStore {
         public void register(...);
         public void unregister(...);
     }
     -assumenosideeffects class io.droidxray.DroidXRaySqlite {
         public void register(...);
         public void unregister(...);
     }

     -dontwarn okhttp3.**
     -dontwarn androidx.datastore.**
     -dontwarn androidx.sqlite.**
     ```
   * `droidxray/consumer-rules.pro`（防止宿主在 Debug 模式下开启 `minifyEnabled` 时误删反射、Startup 入口或已引用的可选桥接门面）：

     ```proguard
     -keep class io.droidxray.internal.startup.DroidXRayInitializer { *; }

     -keepclassmembers class io.droidxray.DroidXRayOkHttp {
         public okhttp3.Interceptor interceptor();
     }
     -keepclassmembers class io.droidxray.DroidXRayDataStore {
         public void register(java.lang.String, androidx.datastore.core.DataStore);
         public void unregister(java.lang.String);
     }
     -keepclassmembers class io.droidxray.DroidXRaySqlite {
         public void register(java.lang.String, androidx.sqlite.db.SupportSQLiteDatabase);
         public void unregister(java.lang.String);
     }

     -dontwarn okhttp3.**
     -dontwarn okio.**
     -dontwarn androidx.datastore.**
     -dontwarn androidx.sqlite.**
     -dontwarn androidx.compose.ui.**
     -dontwarn com.tencent.mmkv.**
     -dontwarn kotlinx.coroutines.**
     ```
   * *注*：`-dontwarn` 极其关键！当宿主在 Debug 包也开启了 R8 但未引入 MMKV 或 DataStore 时，缺少上述 `-dontwarn` 会导致 R8 扫描 `:droidxray` 内部可选桥接类时因找不到 `compileOnly` 引用类而中断构建。
4. **静态代码安全红线（Detekt）**：
   * 严禁在 `io.droidxray.internal` 中直接写裸 `catch (e: Throwable)`，统一走 `SafeCatcher.runIsolated`（内部强制重抛 `CancellationException` 及非 `LinkageError` 的致命 JVM `Error`，如 `OutOfMemoryError`）。

---

## 2. 五阶段垂直切片开发里程碑（2.5 周冲刺计划）

### Milestone 1：Monorepo 骨架、双包 API 锁与 MCP 微服务器闭环（Day 1 - 3）

* **交付范围**：
  * 建立 `:droidxray`、`:droidxray-noop`、`:sample-app`、`:sample-barebone` 四个 Gradle 模块，配通 `verifyNoopApiParity` 与 Release APK 零残留校验任务。
  * 实现 `DroidXRayInitializer`（主进程识别 + 主线程首帧末尾延迟启动）、端口顺延（`18080..18099`）、`Host/Origin` 防护与 LAN Token 鉴权网关。
  * 实现 MCP Streamable HTTP (`POST/GET/DELETE /mcp`) JSON-RPC 2.0 路由、32KB 输出截断器，以及首批 2 个基础工具：`app_get_overview`、`logs_query_recent`（含崩溃链式快照）。
* **完成判定（DoD）**：启动 `:sample-app` 并执行 `adb forward`，在真实 **Claude Code / Cursor** 中添加 HTTP MCP 后提问 *"当前连接的 App 包名、PID 和最近的错误日志是什么？"*，AI 1 秒内准确调用工具作答。

### Milestone 2：OkHttp 抓包环形缓冲、脱敏与运行时在线 Mock（Day 4 - 6）

* **交付范围**：
  * 实现独立门面 `DroidXRayOkHttp.interceptor()`、二进制/流式报文智能跳过、Gzip 预览透明解压、`4 MB` 字节水位硬封顶环形缓冲、Header 与 JSON Key 脱敏器。
  * 实现 `network_list_recent`、`network_get_detail`、`network_upsert_mock_rule`（含单次消费 `times` 与延迟模拟）、`network_remove_mock_rules`。
* **完成判定（DoD）**：通过 `G-MCP-02/03` 与 `G-MASK-01` 单元测试；让 Claude Code 实时查出 `:sample-app` 的 500 报错接口，并由 AI 直接下发一条 Mock 规则使 App 界面免重编当场恢复正常渲染。

### Milestone 3：全栈存储与沙盒文件探针（SQLite/Room + SP/DataStore/MMKV + Files）（Day 7 - 10）

* **交付范围**：
  * 实现 `ClassPresenceGate` 及 `DroidXRayDataStore`、`DroidXRaySqlite` 独立桥接门面。
  * 实现 SQLite 自动扫描 + SQL 词法只读/防误删预检执行器（`db_inspect_schema`、`db_execute_query`、`db_execute_mutation`）。
  * 实现 `SharedPreferences`、`Preferences DataStore`、`Tencent MMKV` 统一读写适配器（`kv_list_stores_and_keys`、`kv_mutate_entry`）。
  * 实现 Canonical Path 防穿越沙盒文件读写器（`fs_list_or_read`、`fs_write_or_delete` 及二进制下载/上传端点）。
* **完成判定（DoD）**：黄金安全用例 `G-SEC-01/02/03`、`G-SQL-01/02` 全绿；`:sample-barebone`（缺失所有可选三方库）遍历调用全量工具 100% 免崩通过。

### Milestone 4：View/Compose 语义树探针与内嵌单文件 Web 调试台（Day 11 - 14）

* **交付范围**：
  * 实现限时主线程采集前台 `DecorView` 与 `AndroidComposeView` Semantics 树的融合快照探针（`ui_dump_hierarchy`）。
  * 在 `web-console/` 中完成深色极客风单文件 Web 工作台（Overview、Network 瀑布流 & Mock 编辑器、SQL 查询与行内编辑表格、KV 三引擎面板、沙盒文件拖拽上传下载、UI 树检视器、一键复制 Claude/Cursor MCP 命令弹窗），打通 Gradle `buildWebConsole`（`BuildWebConsoleTask`）将 `web-console/dist/index.html.gz` 自动注入为 AAR 资产 `assets/droidxray/index.html.gzip` 并验证 `<= 180 KB`。
* **完成判定（DoD）**：电脑浏览器打开 `http://localhost:18080` 秒开控制台，网页端修改 Room 字段或 MMKV 开关，手机端 Compose UI 实时联动刷新。

### Milestone 5：高转化开源物料打磨与全球社区首发（Day 15 - 17）

* **交付范围**：
  * 完善 `tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs`（由 `src/*.ts` 经 `tsdown` 构建的 `@droidxray/mcp-stdio-bridge`）兼容桥接器与 Maven Central 自动签名发布流水线。
  * 录制 **10 秒首屏一镜到底高帧率分屏 GIF / MP4**（左屏 Claude Code 自动内省抓出真机接口 401 + MMKV 空 Token 隐蔽 Bug 并自愈修复，右屏真机与浏览器 Web 调试台实时联动）。
  * 完成英文主 `README.md` 与中文 `README.zh-CN.md`，按节奏同步投放 V2EX / 掘金、Hacker News (`Show HN`)、Reddit (`r/androiddev`, `r/ClaudeAI`)、X 与 *Android Weekly*。