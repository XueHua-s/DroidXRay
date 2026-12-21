# 01 - DroidXRay 产品需求与 MVP 范围基线 (PRD)

## 1. 产品背景与核心痛点

1. **AI 编程代理在 Android 端的“运行态失明”**：Web 开发者使用 Claude Code、Cursor 等工具时，AI 可通过 Chrome DevTools MCP 直接审视网络报错、本地存储和 DOM 状态；而在 Android 开发中，现有基于外部 `adb` 的 MCP 工具只能慢速截屏、导出笨重的无障碍 XML 或拉取混杂全系统噪音的 Logcat，AI 完全看不见应用进程内部的真实 HTTP 报文、Room/SQLite 表记录、DataStore/MMKV 键值与 Compose 组件语义状态。
2. **现代浏览器端本地调试工作台断代**：曾获 8.6k+ Star 的 `Android-Debug-Database` 已停更逾 6 年，不支持 Jetpack DataStore、腾讯 MMKV、沙盒文件拖拽上传及接口运行时 Mock；而 Flipper 依赖臃肿的桌面端且频繁引发原生 C++ 依赖冲突。

## 2. 产品愿景与黄金传播锚点

* **一句话定位**：*Chrome DevTools MCP & Local Web Inspector, embedded right inside your Android Debug app.*
* **首屏 10 秒核心演示场景（README Hero Demo）**： 开发者在真机上点击登录按钮无响应 -> 在终端对 Claude Code 说 *"刚点登录没反应，帮我连真机查下原因并修好"* -> Claude Code 自动调用进程内 `DroidXRay` 的 `network_list_recent` 与 `kv_list_stores_and_keys` 工具 -> 1 秒内定位到 `/api/v1/profile` 返回 HTTP `401 (TOKEN_EXPIRED)` 且 `MMKV` 中的 `refresh_token` 为空字符串 -> AI 直接定位到 `AuthRepository.kt` 漏写持久化逻辑并完成代码修复，随后调用 `network_upsert_mock_rule` 现场验证异常兜底弹窗。

## 3. 目标用户画像

1. **AI 原生 Android / 跨端开发者**：重度使用 Claude Code、Cursor、Windsurf、Cline 等工具，希望打通“写代码 -> 真机运行 -> AI 自主内省排障 -> 自愈修复”完整闭环。
2. **客户端研发与测试工程师（QA）**：需要在电脑浏览器大屏上免 Root 实时查看、修改手机数据库、DataStore/MMKV 实验开关，管理私有目录文件，或免重编在线 Mock 某个接口返回码。

## 4. MVP 功能分级（V1.0 范围锁死）

### P0（首发必做核心能力）

* **免配置自动挂载**：基于 AndroidX `App Startup` 在应用主进程自动初始化（支持禁用自动启动并手动调用 `DroidXRay.start(context)`）。
* **单端口双模服务引擎**：默认监听 `127.0.0.1:18080`（冲突自动顺延），同一端口同时服务：
  * `POST/GET /mcp`：符合 MCP Streamable HTTP 规范的 AI 工具服务端点。
  * `GET /` 与 `/api/v1/*`：内置现代单文件 Web 调试台（含 REST RPC 与 SSE 实时状态流）。
* **六大核心内省与操控域（共 14 个内置标准 MCP 工具 + 宿主自定义工具扩展槽）**：
  1. **App 概览与单进程 Logcat 域**：进程运行态健康概览、仅限当前 PID 的无噪音结构化日志检索与最近一次未捕获崩溃堆栈留存。
  2. **Network 抓包与在线 Mock 域（OkHttp）**：环形缓冲采集请求/响应详情、敏感凭据自动脱敏，以及**运行时动态 HTTP Mock 拦截（改状态码、改 Body、注入延迟）**。
  3. **SQLite / Room 数据库域**：自动发现标准数据库 + 支持注册自定义/加密 `SupportSQLiteDatabase`，提供 DDL 结构内省、只读安全查询与防误删全表事务修改。
  4. **Key-Value 存储域**：统一读写原生 `SharedPreferences`、**Jetpack Preferences DataStore** 与 **Tencent MMKV**。
  5. **Sandbox 文件沙盒域**：安全浏览 `filesDir` / `cacheDir` / `externalFilesDir`（严格防御路径穿越），支持文本分段预览、二进制下载与测试文件写入/删除。
  6. **UI 树语义快照域**：一键导出前台 Activity 的精简传统 `View` 树与 **Jetpack Compose Semantics** 节点树（文本、坐标框、`testTag`、可交互状态）。

### P1（首发体验放大器）

* **Logcat 启动引导卡片**：启动时直接在控制台输出可直接复制的 `adb forward`、浏览器地址以及 `claude mcp add` 一键配置指令。
* **宿主自定义业务工具注册（`DroidXRay.registerCustomTool`）**：允许宿主 App 暴露业务专属快捷指令（如“一键切换预发环境”、“清空本地购物车缓存”）供 AI 与 Web 调试台直接调用。

## 5. 反目标清单（Non-Goals —— V1 坚决不做）

1. **不做线上生产环境监控（APM）**：Release 包彻底剥离所有逻辑，绝不向任何外部云端发送遥测或分析数据。
2. **不做 AGP 编译期字节码插桩（ASM Transform Gradle Plugin）**：避免拖慢增量编译及引发 AGP 大版本兼容灾难；仅网络抓包需显式加一行 `.addInterceptor(DroidXRayOkHttp.interceptor())`，其余探针均免改业务代码。
3. **不支持无 Schema 的任意 Proto DataStore 盲反序列化编辑**：V1 原生支持 `Preferences DataStore`；`Proto DataStore` 因编译后丢失 `.proto` 字段名映射，V1 不做二进制盲猜修改。
4. **不做重型 CPU 火焰图与 `.hprof` 内存堆解析器**：重度性能剖析交由 Android Studio Profiler 负责。

## 6. 硬性非功能指标基线（SLO）

| 维度 | 硬性指标要求 | 验收测量方式 |
| :--- | :--- | :--- |
| **Release 包体积增量** | `< 2 KB`（开启 R8 压缩后趋近 `0 Bytes`，且零新增权限/组件） | 对比 `:sample-app` 接入 `releaseImplementation` 前后的 `apkanalyzer` 差值 |
| **Debug AAR 总包体积** | `<= 350 KB`（其中内嵌 `index.html.gz` `<= 180 KB`） | CI 构建检查 `:droidxray` 产出的 `.aar` 文件字节数 |
| **App 冷启动主线程耗时** | `< 3 ms` | `DroidXRayInitializer.create()` 仅保存 `applicationContext` 并向后台线程池投递启动任务 |
| **运行时常驻内存增量** | `<= 8 MB`（网络缓存受条数与 `4 MB` 字节总水位双重硬封顶） | 连续发送 1000 次 1MB 报文后测量 JVM Heap 留存增量 |
| **系统版本兼容范围** | Android 6.0 (`API 23`) \~ Android 16 (`API 36`) | CI 模拟器矩阵启动与全探针 E2E 测试 |