# 02 - 对外 API 契约与开发者体验规范 (Public API & DX Spec)

开源基础库的第一产品界面是调用方的接入代码。本规范冻结所有公开包名、Gradle 坐标与方法签名。`:droidxray` 与 `:droidxray-noop` **必须 100% 镜像实现本文件的全部公开类与方法签名**。

## 1. 关键架构修正：可选依赖桥接类的物理拆分原则

> **为什么不能把 `Interceptor`、`DataStore`、`SupportSQLiteDatabase` 直接写进 `DroidXRay` 主单例的方法参数里？** 当这些第三方库在库工程中声明为 `compileOnly` 时，若将它们全部塞进同一个 `DroidXRay` 类的方法签名中，一旦某个宿主 App **没有引入 DataStore**，当它在代码中调用 `DroidXRay.configure { ... }` 或经过 R8 / Lint 扫描 `DroidXRay.class` 的方法表时，JVM 类校验器与静态分析器会尝试解析 `DroidXRay` 内所有公开方法的参数类型，从而直接抛出 `NoClassDefFoundError: androidx/datastore/core/DataStore`！
>
> **工程铁律**：主入口 `DroidXRay` 与 `DroidXRayConfig` **仅允许引用 Android 原生 SDK (`android.*`) 与 Kotlin 标准库类型**；所有涉及第三方可选库类型的注册入口必须拆分到各自独立的门面类（`DroidXRayOkHttp`、`DroidXRayDataStore`、`DroidXRaySqlite`）。只要宿主不调用 `DroidXRayDataStore`，JVM 就永远不会加载该类。

## 2. 理想接入体验（README 驱动设计）

### 2.1 最简零代码接入（自动开启 SQLite / SP / MMKV / Files / Logcat / UI Tree）

```kotlin
dependencies {
    debugImplementation("io.github.droidxray:droidxray:0.1.0")
    releaseImplementation("io.github.droidxray:droidxray-noop:0.1.0")
}
```

App 启动后，Logcat 自动打印清晰的连接引导面板：

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ DroidXRay Server started on 127.0.0.1:18080 (PID: 24918)                 │
│                                                                          │
│ 1. Forward port via ADB:                                                 │
│    adb forward tcp:18080 tcp:18080                                       │
│ 2. Open Web Console:                                                     │
│    http://localhost:18080                                                │
│ 3. Connect Claude Code (MCP):                                            │
│    claude mcp add --transport http droidxray http://localhost:18080/mcp   │
└──────────────────────────────────────────────────────────────────────────┘
```

### 2.2 进阶接入（挂载 OkHttp 拦截器、DataStore 与全局配置）

```kotlin
// 1. 挂载 OkHttp 抓包与运行时在线 Mock 拦截器（独立桥接类，Release 下为直通空操作）
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()

// 2. （可选）在 Application.onCreate 中定制端口、脱敏规则或业务自定义 AI 工具
DroidXRay.configure {
    port = 18080
    allowLanAccess = false
    maxNetworkRecords = 300
    redactHeaders("Authorization", "Cookie", "X-Api-Key")
    redactJsonKeys("password", "access_token", "refresh_token")
}

// 3. （可选）注册 Jetpack Preferences DataStore 或加密/内存 Room 数据库实例
DroidXRayDataStore.register("user_prefs", context.userPreferencesDataStore)
DroidXRaySqlite.register("cipher_db", encryptedRoomDb.openHelper.writableDatabase)
```

## 3. 冻结公开 Kotlin API 签名（`package io.droidxray`）

所有公开 API 收敛于 `io.droidxray` 包下，共 **5 个公开类型**，内部实现一律置于 `io.droidxray.internal` 并标记为 `internal`。

### 3.1 核心零三方依赖门面：`DroidXRay` & `DroidXRayConfig`

```kotlin
package io.droidxray

import android.content.Context

public object DroidXRay {

    /**
     * 更新运行时配置。可在 Application.onCreate() 中随时调用。
     * 若服务已通过 App Startup 启动且监听地址/端口发生改变，内部将平滑重绑 Socket。
     */
    public fun configure(block: DroidXRayConfig.Builder.() -> Unit)

    /**
     * 手动启动服务（仅在宿主于 AndroidManifest 中禁用了 DroidXRayInitializer 时需要调用）。
     * 幂等操作，重复调用不会重复绑定端口。
     */
    public fun start(context: Context)

    /**
     * 手动停止内置 HTTP & MCP 服务并清空内存环形缓冲区。
     */
    public fun stop()

    /**
     * 当前调试服务是否正在监听。droidxray-noop 恒返回 false。
     */
    public val isRunning: Boolean

    /**
     * 当前实际绑定的本地端口号；未运行时（或 droidxray-noop）返回 -1。
     */
    public val activePort: Int

    /**
     * 注册宿主自定义 MCP 工具（允许业务代码向 AI 编程助手暴露快捷调试动作）。
     * @param name 工具名称，必须匹配正则 `^[a-z][a-z0-9_]{2,48}$`
     * @param description 供大模型理解用途的清晰描述
     * @param inputJsonSchema 标准 JSON Schema 对象字符串（如 `{"type":"object","properties":{}}`）
     * @param handler 异步执行闭包，入参为 JSON 对象字符串，返回结果文本
     */
    public fun registerCustomTool(
        name: String,
        description: String,
        inputJsonSchema: String = """{"type":"object","properties":{}}""",
        handler: suspend (argumentsJson: String) -> String,
    )
}

public class DroidXRayConfig private constructor(
    public val port: Int,
    public val allowLanAccess: Boolean,
    public val maxNetworkRecords: Int,
    public val maxBodyCaptureBytes: Int,
    public val maxMcpResponseBytes: Int,
    public val redactedHeaders: Set<String>,
    public val redactedJsonKeys: Set<String>,
) {
    public class Builder {
        public var port: Int = 18080
        public var allowLanAccess: Boolean = false
        public var maxNetworkRecords: Int = 200
        public var maxBodyCaptureBytes: Int = 262_144 // 256 KB
        public var maxMcpResponseBytes: Int = 32_768  // 32 KB

        public fun redactHeaders(vararg headerNames: String): Builder
        public fun redactJsonKeys(vararg keyNames: String): Builder
        public fun build(): DroidXRayConfig
    }
}
```

### 3.2 独立可选生态桥接门面（按需类加载隔离）

```kotlin
package io.droidxray

import okhttp3.Interceptor

/** 仅当宿主引入了 com.squareup.okhttp3:okhttp 并主动调用时才会由 JVM 加载 */
public object DroidXRayOkHttp {
    /**
     * 返回 OkHttp 抓包与在线 Mock 拦截器（建议通过 addInterceptor 挂载为 Application Interceptor）。
     * droidxray-noop 中返回无状态单例直通 Interceptor：chain.proceed(chain.request())。
     */
    public fun interceptor(): Interceptor
}
```

```kotlin
package io.droidxray

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences

/** 仅当宿主引入了 androidx.datastore:datastore-preferences 并主动调用时才会由 JVM 加载 */
public object DroidXRayDataStore {
    public fun register(name: String, dataStore: DataStore<Preferences>)
    public fun unregister(name: String)
}
```

```kotlin
package io.droidxray

import androidx.sqlite.db.SupportSQLiteDatabase

/** 仅当宿主引入了 androidx.sqlite:sqlite (或 Room) 并主动调用时才会由 JVM 加载 */
public object DroidXRaySqlite {
    /**
     * 注册自定义路径、内存模式或 SQLCipher 加密的 SupportSQLiteDatabase。
     * 注：位于 context.databaseList() 默认目录下的非加密 Room/SQLite 数据库会自动发现，无需手动注册。
     */
    public fun register(name: String, database: SupportSQLiteDatabase)
    public fun unregister(name: String)
}
```

## 4. 错误分级规范（Error Taxonomy）

| 故障场景 | 行为准则 | 日志与返回表现 |
| :--- | :--- | :--- |
| 默认端口 `18080` 已被占用（如同机运行多个集成 DroidXRay 的 App） | **自动顺延绑定**：在 `port..(port + 19)` 范围内依次尝试可用端口，绝不抛异常崩溃 | Logcat `WARN` 提示原端口占用并在启动面板高亮打印实际绑定的新端口（同时 `DroidXRay.activePort` 返回新端口） |
| 宿主未引入 MMKV / Compose / OkHttp / DataStore | **静默标记对应探针为 `UNAVAILABLE`** | `app_get_overview` 如实汇报各探针状态；调用不可用探针时返回可读引导信息而非堆栈异常 |
| AI 传入语法错误的 SQL、不存在的表名或缺失必填字段 | **返回 MCP 工具级可恢复错误** | JSON-RPC HTTP 层仍为 `200 OK`，MCP Result 中标记 `"isError": true` 并附带精确 SQLite/校验错误详情，触发大模型自动修正重试 |
| 数据库写锁冲突超过 `2500ms` 或主线程 UI 抓取超过 `1500ms` | **快速超时熔断** | 立即放弃本次采集并返回 `ERR_OPERATION_TIMEOUT`，绝不拖死宿主业务线程或诱发 ANR |