# 07 - 黄金测试语料、极端边界用例与发版验收表

所有模块在合入主干及发布 Maven Central 前，必须 100% 通过本文件定义的确定性黄金测试夹具（Golden Fixtures）与宿主破坏性测试。

## 1. 核心协议与安全黄金测试用例（JVM 单元测试必过）

| 用例编号 | 测试夹具输入（Fixture Input） | 预期确定性输出断言 |
| :--- | :--- | :--- |
| **G-MCP-01** | 发送 MCP `initialize` 请求，紧接着发送 `notifications/initialized`（无 `id` 字段的 JSON-RPC Notification） | 1\. `initialize` 返回 HTTP `200 OK`、响应头含 `Mcp-Session-Id`、正文含 14 个工具能力声明；<br>2. `notifications/initialized` 严格返回 HTTP `202 Accepted` 且无多余 JSON 错误响应 |
| **G-MCP-02** | 模拟 OkHttp 收到 `5 MB` JSON 响应，随后调用 `network_get_detail(requestId)` | 1\. 环形缓冲最多仅缓存前 `256 KB`；<br>2. 单次 MCP 返回文本严格 `<= 32 KB`，且携带 `"truncated": true` 与可续读的 `"nextBodyOffset"` |
| **G-MCP-03** | 模拟 OkHttp 请求一张 `10 MB` 的 `image/png` 图片或订阅一条无限 `text/event-stream` 流 | 拦截器识别媒体/流式 `Content-Type`，**零字节拷贝跳过 Body 捕获**，下游图片正常秒开、SSE 流不被阻塞挂起 |
| **G-SEC-01** | 调用 `fs_list_or_read` 或 `fs_write_or_delete`，传入 `relativePath = "../../shared_prefs/auth.xml"` 或指向沙盒外的软链接 | Canonical Path 校验直接拒绝，返回 `isError = true` 与 `ERR_PATH_TRAVERSAL_DENIED`，磁盘零改动 |
| **G-SEC-02** | 向 `127.0.0.1:18080/mcp` 发送带有 `Origin: https://evil.example.com` 或 `Host: evil.rebind.network` 的请求 | 安全网关直接返回 HTTP `403 Forbidden`，阻断浏览器 DNS Rebinding 与跨站攻击 |
| **G-SEC-03** | 开启 `allowLanAccess = true`，模拟局域网 IP `192.168.1.50` 不带或带错误 Bearer Token 请求 `/api/v1/rpc` | 立即返回 HTTP `401 Unauthorized` |
| **G-SQL-01** | 调用只读 `db_execute_query`，分别传入 `"SELECT 1; DELETE FROM users"`、`"/*comment*/ UPDATE users SET a=1"`、`"PRAGMA writable_schema=1"` | SQL 词法预检器 100% 拦截上述三种绕过手法，返回 `ERR_READONLY_VIOLATION` |
| **G-SQL-02** | 调用 `db_execute_mutation`，传入 `"DELETE FROM cart_items"`（未带 `WHERE` 且 `allowFullTableMutation = false`） | 拦截执行并返回安全提示，数据库记录条数保持不变 |
| **G-MASK-01** | 请求携带 `Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig9876` 及请求体 `{"username":"a","password":"mySecretPassword"}`（已配置 `redactJsonKeys("password")`） | 1\. 抓包详情中 Header 掩码为 `"Bearer eyJh...9876"`，JSON 中 `"password"` 掩码为 `"***REDACTED***"`；<br>2. 下游真实服务端收到的原始 Header 与请求体分毫未改 |

## 2. 宿主极端环境与兼容性验收（Android Instrumentation Test）

1. **零三方库纯净宿主测试（`:sample-barebone` E2E Test）**：
   * 在完全未引入 OkHttp、Room、DataStore、MMKV、Compose 的 `:sample-barebone` APK 中集成 `debugImplementation(project(":droidxray"))`。
   * **验收标准**：冷启动零崩溃、零异常堆栈；通过 HTTP 客户端自动遍历调用 `tools/list` 及全部 **14 个内置工具**：
     * `network_*`、`MMKV`、`DataStore`、`Compose` 分支平滑返回清晰的不可用状态说明；
     * `app_get_overview`、`logs_query_recent`、原生 `SQLite`、原生 `SharedPreferences`、`fs_*`、传统 `View` 树快照 100% 正常读写返回。
2. **高并发读写与内存封顶压测（`:sample-app` Stress Test）**：
   * 宿主并发执行 50 路 OkHttp 请求（每路返回 200KB JSON）+ Room 高频批量写入，同时外部测试协程以 25 QPS 并发调用 `network_list_recent`、`db_execute_query`、`kv_list_stores_and_keys` 与 `ui_dump_hierarchy` 持续 30 秒。
   * **验收标准**：零崩溃、零 ANR、宿主业务请求成功率 100%、`NetworkRingBuffer` 总字节水位始终 `<= 4 MB`、进程 Java Heap 净增长 `<= 8 MB`。
3. **同机双 App 端口自动避让与主进程隔离测试**：
   * 同时在同一模拟器拉起 `:sample-app` 与 `:sample-barebone`（均由 `ProcessDetector.isMainProcess` 确认主进程后默认配置 `18080`）。
   * **验收标准**：前者监听 `18080`，后者自动顺延监听 `18081` 且 `DroidXRay.activePort == 18081`（非主进程子进程自动跳过绑定）。

## 3. Release 生产包“绝对零残留”发版核对清单（CI 自动化脚本）

每次通过 `./gradlew verifyReleaseZeroFootprint` 构建 `:sample-app:assembleIntegratedRelease` / `:sample-app:assembleBaselineRelease` 与 `:sample-barebone:assembleIntegratedRelease` / `:sample-barebone:assembleBaselineRelease`（均开启 R8 `isMinifyEnabled = true`）后，CI 自动执行以下三条硬性断言：

1. **内部类彻底清零**：扫描 `sample-app-integrated-release.apk` 与 `sample-barebone-integrated-release.apk` 全量 DEX 类表及 R8 mapping，包名前缀 `io.droidxray.internal` 的类数量必须严格等于 **`0`**。
2. **Manifest 零污染**：反编译合并后的 Release `AndroidManifest.xml`，断言不存在 `DroidXRayInitializer`；在 `:sample-barebone:assembleIntegratedRelease`（宿主本身未声明网络权限）中，断言合并后的 Release Manifest **不包含 `android.permission.INTERNET`**！
3. **体积增量达标**：对比 `integratedRelease`（接入 `releaseImplementation(project(":droidxray-noop"))`）与 `baselineRelease`（完全移除依赖）编出的两个 Release APK，DEX 字节差值必须 `< 2048 Bytes`。