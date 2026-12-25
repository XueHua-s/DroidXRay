# 06 - 产品专属契约规范：MCP 协议 Schema、Web 接口与探针细则

本文件是 `:droidxray` 服务端与 `web-console` 前端编码的**唯一字段级事实来源（Single Source of Truth）**。所有路径、工具名、入参字段与安全校验规则在实现时严禁私自篡改。

---

## 1. HTTP 网关路由、会话与防跨站安全协议

### 1.1 完整端点路由表（默认 `127.0.0.1:18080`）

| HTTP 方法与路径 | 用途 | 请求 / 响应格式 |
| :--- | :--- | :--- |
| `POST /mcp` | MCP Streamable HTTP JSON-RPC 2.0 主入口（支持单条对象或 Batch 数组） | 请求 `application/json`；<br>Notification 返回 `202 Accepted`（空体）；<br>Request 返回 `200 OK` (`application/json`) |
| `GET /mcp` | MCP 服务端主动通知 SSE 通道（保活心跳与工具列表变更通知 `notifications/tools/list_changed`） | `text/event-stream` |
| `DELETE /mcp` | MCP 客户端显式销毁会话（携带 `Mcp-Session-Id`） | `204 No Content` |
| `GET /` | 返回内置单页 Web 调试工作台（直出 AAR 资产 `assets/droidxray/index.html.gzip`，源自 `web-console/dist/index.html.gz`） | `text/html; charset=utf-8` (`Content-Encoding: gzip`) |
| `POST /api/v1/rpc` | Web 调试台统一调用底层探针的 JSON-RPC 接口（复用全部 MCP 工具执行器 + Web 专属大页读取） | `application/json` |
| `GET /api/v1/events` | Web 调试台实时事件流（实时推送新增 Network 记录摘要、新增 Error Log、Mock 命中通知） | `text/event-stream` |
| `GET /api/v1/files/download` | Web 调试台下载沙盒内原始文件（如导出配置文件或图片资产，查询参数 `?root=files&path=...`） | `application/octet-stream` |
| `POST /api/v1/files/upload` | Web 调试台流式上传二进制测试文件至沙盒目录（Query `?root=files&path=...`，原始二进制请求体，硬上限 `32 MB`） | `application/json` |
| `GET /api/v1/db/download` | Web 调试台导出已发现的文件型 SQLite `.db` 二进制库（查询参数 `?dbName=<name>`，导出前自动执行被动 WAL Checkpoint 并校验规范目录边界，防止路径穿越） | `application/octet-stream` |
| `GET /api/v1/ui/screenshot` | Web 调试台捕获当前前台/顶层 Activity 实时渲染帧（查询参数 `?maxWidth=540&quality=78`，API 26+ 优先 `PixelCopy`，低版本/失败时降级为主线程软件 `Canvas` 渲染，并在后台线程完成 WebP 压缩；完全独立于 MCP `<= 32 KB` AI 文本通道，零影响） | `image/webp`（附带响应头 `X-DroidXRay-Screen-Width` / `X-DroidXRay-Screen-Height`） |

### 1.2 安全中间件执行顺序（每一次请求必过）

1. **Host & Origin 防 DNS Rebinding 校验**：
   * 当 `allowLanAccess == false` 时，`Host` 头（剥离端口后）必须属于 `{"127.0.0.1", "localhost", "[::1]"}`；若请求携带 `Origin` 头，其 hostname 也必须属于上述集合（注：Claude Code / curl 等非浏览器客户端不带 `Origin` 头，正常放行；恶意外部网页从浏览器发起请求必带外部 `Origin` 头，直接返回 `403 Forbidden`）。
2. **LAN Bearer Token 鉴权**：
   * 当 `allowLanAccess == true` 且请求来源 `socket.inetAddress.isLoopbackAddress == false` 时，校验 `Authorization: Bearer <token>`（Web 控制台首次打开时弹窗输入 Logcat 打印的 32 位十六进制随机 Bearer Token 并通过该 Header 请求）；针对浏览器原生下载与 `<img>` 资源加载场景，`/api/v1/files/download`、`/api/v1/db/download` 与 `/api/v1/ui/screenshot` 除 `Authorization: Bearer <token>` 外同时支持 `?token=<token>` 查询参数鉴权；不匹配立即返回 `401 Unauthorized`。
3. **MCP 协议协商与 Session 头**：
   * `initialize` 请求：服务端兼容客户端声明的 `"2025-03-26"`、`"2024-11-05"` 及后续兼容版本，生成唯一 `Mcp-Session-Id` 置于 HTTP 响应头返回；后续请求若携带该 Header 则关联会话，若未携带（无状态简化客户端）同样兼容放行，最大化各类 AI 客户端兼容性。
   * `initialize` 响应体：在返回 `protocolVersion`、`capabilities.tools.listChanged` 与 `serverInfo` 的同时，按 MCP `2025-03-26` 规范附带精简的 `instructions` 字符串字段（约 `400–700` 字符），引导接入的 AI 编程助手先调用 `app_get_overview`，再按故障域使用网络抓包/实时 Mock、崩溃后现场取证、先查 Schema 再读写 SQLite、KV 与 UI 语义树工具。

---

## 2. MCP 标准工具集精确契约（V1 全部 15 个内置工具）

所有工具返回值均包装在标准 MCP `CallToolResult` 结构中：

```json
{
  "content": [{ "type": "text", "text": "<紧凑格式化的 JSON 字符串>" }],
  "isError": false
}
```

若内部序列化后的 `text` 超过 `config.maxMcpResponseBytes`（默认 `32_768` 字节），统一由 `McpOutputGuard` 按安全边界截断并附加截断元数据提示分页参数。

### 域一：全局诊断与单进程日志（2 个工具）

#### 1. `app_get_overview`

* **描述**：获取宿主 App 运行态全景概览（包名、版本、PID、前台 Activity 名称、JVM 内存水位、上次崩溃摘要是否存在、已发现的 SQLite 库名列表、KV 命名空间列表及六大探针激活状态）。排查任何问题时建议首先调用。
* **入参 Schema**：`{ "type": "object", "properties": {} }`

#### 2. `logs_query_recent`

* **描述**：检索当前应用进程（单 PID 隔离）最近的 Logcat 环形缓冲日志及最近一次未捕获崩溃堆栈。
* **入参 Schema**：
  * `minLevel`: `"V" | "D" | "I" | "W" | "E"`（默认 `"W"`）
  * `tagContains`: `string`（可选，大小写不敏感匹配 Tag）
  * `messageContains`: `string`（可选，大小写不敏感匹配正文）
  * `includeLastCrash`: `boolean`（默认 `true`，若存在上次闪退快照则置顶附带）
  * `limit`: `integer`（默认 `80`，范围 `1..200`）

---

### 域二：网络抓包与运行时 Mock（4 个工具）

#### 3. `network_list_recent`

* **描述**：按时间倒序列出最近的 HTTP 请求摘要（不含正文以节省上下文）。需宿主已挂载 `DroidXRayOkHttp.interceptor()`。
* **入参 Schema**：
  * `urlContains`: `string`（可选）
  * `method`: `"GET" | "POST" | "PUT" | "DELETE" | "PATCH"`（可选）
  * `statusCode`: `integer`（可选，精确匹配状态码）
  * `onlyErrors`: `boolean`（默认 `false`；为 `true` 时仅筛出状态码 `>= 400` 或网络 IO 异常的失败请求）
  * `limit`: `integer`（默认 `20`，范围 `1..50`）

#### 4. `network_get_detail`

* **描述**：根据 `requestId` 读取单条 HTTP 事务的完整请求头、请求体、响应头、耗时与响应体片段（敏感字段已脱敏；超大 Body 支持通过 `bodyOffset` 分段续读）。
* **入参 Schema**：
  * `requestId`: `string`（必填）
  * `bodyOffset`: `integer`（默认 `0`，用于分段读取响应体字节/字符偏移）
  * `maxBodyLength`: `integer`（默认 `20480`，上限 `24576`）

#### 5. `network_upsert_mock_rule`

* **描述**：动态新增或更新一条运行时 HTTP Mock 拦截规则，命中后无需访问真实后端直接返回预设状态码与报文（支持模拟延迟）。
* **入参 Schema**：
  * `ruleId`: `string`（可选，传已有 ID 则覆盖更新，不传则自动生成如 `"mock_1"`）
  * `method`: `"ANY" | "GET" | "POST" | "PUT" | "DELETE" | "PATCH"`（默认 `"ANY"`）
  * `urlPattern`: `string`（必填；普通字符串按 URL 子串匹配，以 `"regex:"` 开头则按正则表达式匹配）
  * `statusCode`: `integer`（默认 `200`，范围 `100..599`）
  * `responseHeaders`: `object`（可选，键值均为 string，默认含 `"Content-Type": "application/json"`）
  * `responseBody`: `string`（必填，返回的模拟报文文本）
  * `delayMs`: `integer`（默认 `0`，范围 `0..15000`）
  * `times`: `integer`（默认 `-1` 表示持续生效；传 `1` 表示单次消费后自动失效，极适合复现瞬时重试逻辑）

#### 6. `network_remove_mock_rules`

* **描述**：列出、停用或删除指定的运行时 HTTP Mock 规则（传 `clearAll = true` 清空全部规则）。
* **入参 Schema**：
  * `ruleId`: `string`（可选，删除指定规则）
  * `clearAll`: `boolean`（默认 `false`；若 `ruleId` 为空且 `clearAll` 为 `false`，则仅返回当前生效的全部 Mock 规则列表）

---

### 域三：SQLite / Room 数据库（3 个工具）

#### 7. `db_inspect_schema`

* **描述**：列出所有已发现及已注册的 SQLite/Room 数据库；若指定 `dbName`，则返回该库内所有表、视图、字段定义、主键与索引 DDL。
* **入参 Schema**：
  * `dbName`: `string`（可选）

#### 8. `db_execute_query`

* **描述**：在指定 SQLite/Room 数据库上执行安全只读查询（仅限单条 `SELECT` / `PRAGMA table_info` / `EXPLAIN`）。
* **入参 Schema**：
  * `dbName`: `string`（必填）
  * `sql`: `string`（必填，严禁分号拼接多条语句或写操作关键字）
  * `bindArgs`: `array`（可选，元素支持 `string | number | boolean | null`）
  * `limit`: `integer`（默认 `50`，上限 `200`）
  * `offset`: `integer`（默认 `0`）

#### 9. `db_execute_mutation`

* **描述**：在独立事务中执行参数化数据修改语句（`INSERT` / `UPDATE` / `DELETE`）并返回 `affectedRows`。默认拦截无 `WHERE` 子句的 `UPDATE` / `DELETE`。
* **入参 Schema**：
  * `dbName`: `string`（必填）
  * `sql`: `string`（必填）
  * `bindArgs`: `array`（可选）
  * `allowFullTableMutation`: `boolean`（默认 `false`）

---

### 域四：Key-Value 键值存储（2 个工具）

#### 10. `kv_list_stores_and_keys`

* **描述**：列出所有可用的键值存储实例（`SP`、`DATASTORE`、`MMKV`）；当传入 `engine` 与 `storeName` 时，分页返回其中的键值对与类型信息。
* **入参 Schema**：
  * `engine`: `"SP" | "DATASTORE" | "MMKV"`（可选）
  * `storeName`: `string`（可选）
  * `keyContains`: `string`（可选）
  * `limit`: `integer`（默认 `100`，上限 `300`）
  * `offset`: `integer`（默认 `0`）

#### 11. `kv_mutate_entry`

* **描述**：写入或删除 `SharedPreferences`、`Preferences DataStore` 或 `MMKV` 中的指定键，实时触发宿主进程内的监听流更新。
* **入参 Schema**：
  * `engine`: `"SP" | "DATASTORE" | "MMKV"`（必填）
  * `storeName`: `string`（必填）
  * `action`: `"SET" | "REMOVE" | "CLEAR_STORE"`（必填）
  * `key`: `string`（`SET` 与 `REMOVE` 时必填）
  * `valueType`: `"STRING" | "INT" | "LONG" | "FLOAT" | "DOUBLE" | "BOOLEAN" | "STRING_SET"`（`SET` 时必填；注：`SharedPreferences` 不原生支持 `DOUBLE`，传入 `DOUBLE` 时返回明确不支持提示，而 `DATASTORE` 与 `MMKV` 原生支持 `DOUBLE`）
  * `value`: `string | number | boolean | array<string>`（`SET` 时必填）

---

### 域五：沙盒文件系统（2 个工具）

#### 12. `fs_list_or_read`

* **描述**：浏览应用私有沙盒目录（`files`、`cache`、`external_files`）下的子目录与文件元数据，或读取指定文本/JSON 文件内容（二进制文件自动返回 Hex 头部摘要与大小提示）。
* **入参 Schema**：
  * `root`: `"files" | "cache" | "external_files"`（必填）
  * `relativePath`: `string`（默认 `""` 代表该根目录）
  * `offsetBytes`: `integer`（默认 `0`）
  * `maxBytes`: `integer`（默认 `16384`，上限 `24576`）

#### 13. `fs_write_or_delete`

* **描述**：在应用私有沙盒目录中写入测试配置文件（UTF-8 文本或 Base64 编码小文件）或删除指定测试文件/空目录。严格限制在沙盒 Canonical Path 内，禁止触碰 `databases` 与 `shared_prefs` 系统托管目录。
* **入参 Schema**：
  * `root`: `"files" | "cache" | "external_files"`（必填）
  * `relativePath`: `string`（必填，不得为空字符串）
  * `action`: `"WRITE_TEXT" | "WRITE_BASE64" | "DELETE"`（必填）
  * `content`: `string`（写入时必填，单次写入上限 `512 KB`；超大资产通过 Web 控制台 `/api/v1/files/upload` 流式传输）

---

### 域六：UI 语义树快照与进程内交互（2 个工具）

#### 14. `ui_dump_hierarchy`

* **描述**：抓取当前前台 Activity 窗口的精简 UI 组件层级树（自动融合传统 Android `ViewGroup/View`、内嵌 **Jetpack Compose Semantics** 以及 **Flutter `FlutterView` Semantics** 节点），返回类名/角色、文本、`resourceId` / `testTag`（Flutter `identifier`）、屏幕像素坐标 `[left, top, right, bottom]`、顶层 `composeDetected` / `flutterDetected` 标记及可见/可点击/已选中/焦点/可勾选(`checked`)/可聚焦(`focusable`)/可滚动(`scrollable`)状态。当 Flutter 进程冷启动未开启系统无障碍时，自动在主线程触发 `onAndroidAccessibilityEnabled()` 并在后台线程短暂重试后回读语义树（不调用 `createAccessibilityNodeInfo()`，不篡改 `accessibleNavigation`）。
* **入参 Schema**：
  * `maxDepth`: `integer`（默认 `18`，范围 `1..40`）
  * `onlyVisible`: `boolean`（默认 `true`）
  * `includeComposeUnmerged`: `boolean`（默认 `false`；默认导出符合用户感知的 Merged Semantics 树以减小体积，设为 `true` 则导出细粒度 Unmerged 树）

#### 15. `ui_perform_action`

* **描述**：在宿主前台 Activity 窗口内执行进程内 UI 交互操作（无需 `adb`），支持按最近一次 `ui_dump_hierarchy` 快照中的 `nodeId`（基于防泄漏 `WeakReference` 映射表，每次 dump 原子替换）或屏幕像素坐标定位，统一覆盖 Android View、Jetpack Compose 与 Flutter `FlutterView`。所有多阶段手势均通过 `Handler.postDelayed` 在主线程非阻塞分步派发 `MotionEvent`（严禁主线程 `Thread.sleep`），自动换算窗口坐标并在结束/异常时保障终端 `ACTION_UP`/`ACTION_CANCEL` 与 `MotionEvent.recycle()`。仅作用于宿主前台 Activity 窗口（无法点击系统权限弹窗或其他应用）。
* **入参 Schema**：
  * `action`: `"tap" | "long_press" | "swipe" | "input_text" | "key_event"`（必填）
  * `nodeId`: `string`（可选；来自最近一次 `ui_dump_hierarchy` 的节点 `id`，如 `"view_3"` / `"compose_10"` / `"flutter_5"`；找不到时返回 `ERR_NODE_NOT_FOUND`）
  * `x`, `y`: `integer`（可选；屏幕像素坐标，未传 `nodeId` 时用于 `tap`/`long_press`，或作为 `swipe` 起点/锚点）
  * `endX`, `endY`: `integer`（可选；`swipe` 终点屏幕像素坐标）
  * `direction`: `"up" | "down" | "left" | "right"`（可选；`swipe` 快捷方向，手指移动方向：`"up"` 由下向上滑动、`"down"` 由上向下滑动、`"left"` 由右向左、`"right"` 由左向右，默认在 `nodeId` 或窗口安全内边距 `20%..80%` 内滑动）
  * `durationMs`: `integer`（可选；手势时长毫秒数，`long_press` 默认 `600` 范围 `100..2000`，`swipe` 默认 `300` 范围 `50..1500`）
  * `text`: `string`（`input_text` 必填，上限 `4096` 字符；按 Flutter `AccessibilityBridge.performAction(ACTION_SET_TEXT)` → Android `EditText`/可编辑 `TextView` → 当前焦点/目标视图 `InputConnection.commitText` 顺序写入）
  * `key`: `"back" | "enter" | "delete" | "tab" | "escape" | "dpad_up" | "dpad_down" | "dpad_left" | "dpad_right"`（`key_event` 必填；`"back"` 在 `dispatchKeyEvent` 未消费时自动降级调用 `OnBackPressedDispatcher` / `onBackPressed()`）

*(外加动态扩展槽：宿主通过 `DroidXRay.registerCustomTool` 注册的任意业务工具将自动追加在 `tools/list` 末尾，并当注册表发生变更时向活跃 SSE 会话广播 `notifications/tools/list_changed`)*。

---

## 3. 三方库底层探测与读写防坑实施细则

1. **SQLite 只读安全预检器（SQL Guard）**：
   * 执行前先剥离 SQL 首尾空白与 `/* ... */`、`-- ...` 注释。
   * 检查语句内部（引号字符串字面量之外）是否包含分号 `;` 拼接多语句；若有直接拒绝（`ERR_MULTI_STATEMENT_FORBIDDEN`）。
   * `db_execute_query` 仅放行首关键字为 `SELECT`、`EXPLAIN` 或只读白名单 `PRAGMA`（仅限 `table_info`、`table_xinfo`、`index_list`、`index_info`、`foreign_key_list`、`user_version`，严禁放行 `PRAGMA writable_schema` 等危险指令），且打开游标查询本身不开启写事务。
2. **Preferences DataStore 类型精确更新**：
   * DataStore 中的每个条目由 `Preferences.Key<T>` 强类型标识；执行 `kv_mutate_entry` 的 `SET` 或 `REMOVE` 时，根据入参 `valueType` 精确调用 `stringPreferencesKey(key)`、`intPreferencesKey(key)`、`doublePreferencesKey(key)` 等工厂方法在 `dataStore.edit { prefs -> ... }` 挂起事务中原子修改；若同一 `key` 此前存过不同类型的值，先遍历 `prefs.asMap().keys` 移除同名旧类型 Key 再写入新类型 Key，防止同名异构键并存引发混淆。
3. **Tencent MMKV 目录枚举与安全解码**：
   * 预检：`ClassPresenceGate.isPresent("com.tencent.mmkv.MMKV")` 为真，且反射/桥接调用 `MMKV.getRootDir()` 返回非空路径（若为 `null` 说明宿主尚未初始化 MMKV，此时返回空列表并提示 `"MMKV not initialized yet"`，**严禁代宿主调用 `MMKV.initialize()`** 以免篡改宿主自定义根目录）。
   * 扫描 `File(MMKV.getRootDir()).listFiles()`：剔除后缀为 `.crc`、`.meta`、`.ashmem`、`.lock` 的辅助文件，剩余文件名即为合法的 `mmapID`（注：对于多进程模式创建的 MMKV，先尝试默认 `SINGLE_PROCESS_MODE`，若宿主已按多进程打开则捕获或兼容读取）。
   * 解码展示：由于 MMKV 原生 Protobuf 存储不保留值的类型标签，读取列表时对每个 Key 读取原始 `decodeBytes(key)` 字节长度，并提供安全的 UTF-8 可打印文本启发式预览与 `int32 / int64 / float / double / bool` 多视图候选解码，在 Web 控制台与 MCP 返回值中清晰标注 `"typeHint": "raw_mmkv"`，写入时严格依据用户传入的 `valueType` 编码。
4. **Web 控制台实时事件帧协议（`GET /api/v1/events`）**：
   * 采用标准 SSE 格式：`event: <topic>\ndata: <json>\n\n`。
   * 仅定义 3 类高频轻量主题：`network_recorded`（仅推单条新请求摘要，不含 Body）、`log_error`（仅推 `E` 级别日志提醒）、`mock_matched`（当某条 Mock 规则拦截生效时闪烁提示），推送频率内置 `100ms` 节流合并，杜绝刷屏卡死浏览器。