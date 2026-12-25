export const PLATFORM_BENCH = {
  crossPlatform: {
    title: "React Native、Expo、Flutter、KMP 与 Capacitor Android 调试指南 — DroidXRay",
    description:
      "使用 DroidXRay MCP 与浏览器调试台高效调试 React Native、Expo、Flutter、Kotlin Multiplatform（KMP）与 Capacitor 的 Android 端，附能力矩阵与一键复制接入配方。",
    ogImageAlt:
      "DroidXRay 跨平台 Android 调试指南：覆盖 React Native、Expo、Flutter、KMP 与 Capacitor",
    breadcrumb: "跨平台指南",
    aboutTopics: [
      "React Native Android 调试",
      "Expo OkHttpClientProvider 抓包与 Mock",
      "Flutter Android sqflite 数据库查看",
      "Kotlin Multiplatform Compose 调试",
      "Capacitor Android 本地存储调试",
    ],
    howToName: "在 React Native、Expo、Flutter、KMP 与 Capacitor 的 Android 端集成 DroidXRay",
    howToSteps: [
      {
        name: "在 Android 模块添加 DroidXRay Gradle 依赖",
        text: '添加 debugImplementation("io.github.xuehua-s:droidxray:0.1.3") 与 releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")，Flutter 同步将 profileImplementation 指向 droidxray-noop。',
        hash: "#react-native",
      },
      {
        name: "挂载 React Native OkHttpClientProvider 或 KMP Ktor 拦截器",
        text: "在 React Native/Expo 的 MainApplication.kt 用 DroidXRayOkHttp.interceptor() 包装 OkHttpClientProvider，抓取并实时 Mock 全部 JS fetch/axios 请求；KMP 挂载到 Ktor OkHttp 引擎。",
        hash: "#react-native",
      },
      {
        name: "可选：通过 MethodChannel 桥接 Flutter Dart 状态",
        text: "在 MainActivity.kt 注册 DroidXRay.registerCustomTool，将 Riverpod、Bloc 或 Dio 实时日志暴露给 MCP 与浏览器面板。",
        hash: "#flutter",
      },
      {
        name: "连接桌面浏览器或 AI 编程助手",
        text: "执行 adb forward tcp:18080 tcp:18080 打开 http://localhost:18080，或接入 droidxray-mcp-bridge，与 Metro 8081 端口并行无冲突。",
        hash: "#connect",
      },
    ],
    h1: "React Native、Expo、Flutter、KMP 与 Capacitor Android 调试指南",
    lead: "跨平台框架的 Android 端同样运行在标准 Android 进程中，底层共享 SQLite 文件、<code>SharedPreferences</code>、MMKV、沙盒目录、<code>OkHttp</code> 与渲染视图。只需在 <code>android/</code> 加入 DroidXRay，即可以 <strong>&lt; 2 KB Release DEX</strong> 成本获得浏览器与 MCP 透视能力。",
    matrixHeading: "各跨平台框架能力速查矩阵",
    matrixCols: [
      "能力维度",
      "React Native (0.73+) & Expo",
      "Flutter (3.22+)",
      "Kotlin Multiplatform (KMP / CMP)",
      "Capacitor / Hybrid WebView",
    ],
    matrixRows: [
      [
        "<strong>SQLite 与一键导出 <code>.db</code></strong>",
        "自动：AsyncStorage（<code>RKStorage</code>）、<code>expo-sqlite</code>（<code>files/SQLite/</code>）、WatermelonDB、quick-sqlite、op-sqlite",
        "自动：<code>sqflite</code>（<code>databases/</code>）与 <code>drift</code>（<code>app_flutter/</code>）",
        "自动：Room KMP、SQLDelight（<code>AndroidSqliteDriver</code>）",
        "自动：<code>@capacitor-community/sqlite</code>",
      ],
      [
        "<strong>键值存储（SP / DataStore / MMKV）</strong>",
        "自动 SP；<code>react-native-mmkv</code> v4 加 1 行 Debug 初始化即可编辑",
        "自动 <code>FlutterSharedPreferences</code> 与 <code>mmkv</code> 插件",
        "自动 <code>multiplatform-settings</code> 与 MMKV；DataStore 一行注册",
        "自动 <code>@capacitor/preferences</code>（<code>CapacitorStorage</code>）",
      ],
      [
        "<strong>沙盒文件</strong>",
        "自动（<code>expo-file-system</code>、<code>react-native-fs</code>）",
        "自动（<code>path_provider</code> 目录）",
        "自动",
        "自动（<code>@capacitor/filesystem</code>）",
      ],
      [
        "<strong>网络抓包与实时 Mock</strong>",
        "<strong>4 行 <code>OkHttpClientProvider</code> 钩子</strong>抓取并 Mock 全部 JS fetch/axios/XHR",
        "Dart VM 独立 Socket；可用 <code>MethodChannel</code> 自定义工具暴露 Dio 状态",
        "<strong>1 行 Ktor <code>OkHttp</code> 拦截器</strong>抓取并 Mock 全部请求",
        "WebView 走 Chromium 栈；原生 OkHttp 插件直接可用",
      ],
      [
        "<strong>真机同屏、UI 树与交互</strong>",
        "实时同屏 + Paper/Fabric View 树（<code>testID</code> 映射 <code>testTag</code>）+ <code>ui_perform_action</code>",
        "实时 <code>FlutterSurfaceView</code> 同屏 + <strong>Flutter 语义树（<code>ui_dump_hierarchy</code>）</strong> + <code>ui_perform_action</code>",
        "实时同屏 + <strong>100% 原生 Compose Multiplatform</strong> 语义树 + <code>ui_perform_action</code>",
        "实时 WebView 画面 + <code>ui_perform_action</code>；DOM 调试搭配 <code>chrome://inspect</code>",
      ],
      [
        "<strong>日志与自定义 AI 工具</strong>",
        "自动（<code>ReactNativeJS</code> + 原生崩溃）+ 自定义工具",
        "自动（<code>flutter</code> 日志 + JNI 崩溃）+ MethodChannel 工具",
        "自动 + <code>registerCustomTool</code>",
        "自动（Chromium 控制台日志）+ 自定义工具",
      ],
    ],
    rnHeading: "1. React Native（0.73+ / 新架构）与 Expo",
    rnLead:
      'React Native <code>0.77+</code> 与 Expo SDK <code>53+</code> 已内置 Kotlin <code>2.0.21+</code>；RN <code>0.73–0.76</code> 在 <code>android/build.gradle</code> 设置 <code>kotlinVersion = "2.0.21"</code>，Expo SDK <code>52</code> 设置 <code>android.kotlinVersion=2.0.21</code>。',
    rnHookLead:
      "在 <code>MainApplication.kt</code> 中加入 4 行 <code>OkHttpClientProvider</code> 工厂，保留原有 CookieJar 与 10 MB 缓存的同时抓取并实时 Mock 全部 JS <code>fetch()</code> / <code>axios</code> 请求：",
    rnNotes: [
      "<code>AsyncStorage</code> 自动识别为 <code>RKStorage</code> 数据库（<code>catalystLocalStorage</code> 表）。",
      "<code>react-native-mmkv</code> v4 在 <code>MainApplication.onCreate()</code> 增加 <code>if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)</code> 即可在线读写键值。",
      "Metro（<code>adb reverse tcp:8081 tcp:8081</code>）与 DroidXRay（<code>adb forward tcp:18080 tcp:18080</code>）端口独立，完全无冲突。",
    ],
    flutterHeading: "2. Flutter（3.22+）",
    flutterLead:
      "确认 Kotlin 插件版本为 <code>2.0.21+</code>，并将 <code>profile</code> 与 <code>release</code> 构建类型统一指向 <code>droidxray-noop</code>，保证 <code>flutter run --profile</code> 性能剖析不受干扰：",
    flutterBridgeLead:
      "<code>sqflite</code>、<code>drift</code>（<code>app_flutter/</code>）、<code>FlutterSharedPreferences</code>、<code>mmkv</code>、<code>path_provider</code>、真机同屏、<strong>Flutter 语义树（<code>ui_dump_hierarchy</code>）</strong>、进程内 <code>ui_perform_action</code> 与 Dart 日志全部开箱即用；也可通过 <code>MethodChannel</code> 将 Riverpod/Bloc/Dio 状态注册为自定义 MCP 工具：",
    kmpHeading: "3. Kotlin Multiplatform（KMP 与 Compose Multiplatform）",
    kmpLead:
      "KMP 与 Compose Multiplatform 原生运行于 Kotlin 2.0+、<code>AndroidComposeView</code>、Room KMP、SQLDelight 与 Ktor <code>OkHttp</code>：",
    capHeading: "4. Capacitor 与混合 WebView 应用",
    capLead:
      "Capacitor Android 工程甚至无需引入 Kotlin 插件——在 <code>android/app/build.gradle</code> 加入两行 Groovy 依赖，即可自动透视 <code>@capacitor/preferences</code>、<code>@capacitor-community/sqlite</code>、<code>@capacitor/filesystem</code>、WebView 实时画面与 Chromium 控制台报错。",
    connectHeading: "5. 连接浏览器与 AI 编程助手",
  },
  benchmarks: {
    title: "实测体积、耗时与 Release 零残留基准 — DroidXRay",
    description:
      "公开 DroidXRay v0.1.3 实测产物体积（116,443 B 压缩 Web UI、+392 B / 0 B Release DEX）、CI 硬性体积门禁、运行时延迟 SLO 与本地复现命令。",
    ogImageAlt:
      "DroidXRay v0.1.3 实测性能与体积基准：113.7 KiB Web 调试台、+392 B / 0 B Release DEX 与 CI 门禁",
    breadcrumb: "性能与体积基准",
    aboutTopics: [
      "DroidXRay v0.1.3 产物体积实测",
      "Android R8 Release 零残留验证",
      "单文件 Web 调试台 Gzip 体积预算",
      "Android 主线程启动耗时 SLO",
      "MCP 响应 32 KB 截断护栏",
    ],
    h1: "实测体积、耗时与 Release 零残留基准",
    lead: "本页严格区分 <strong>v0.1.3 构建产物直接实测字节数</strong> 与 <strong>CI 强制执行的 Gradle 体积门禁及架构 SLO</strong>，每项数据均源自仓库构建输出与自动化校验任务，并支持本地一键复现。",
    measuredHeading: "1. 实测产物体积（v0.1.3 工作区构建）",
    measuredCols: ["构建产物", "实测体积", "硬性预算", "余量与依赖特征"],
    measuredRows: [
      [
        "<code>web-console/dist/index.html.gz</code>（AAR <code>assets/droidxray/index.html.gzip</code>）",
        "<strong>116,443 B</strong>（113.71 KiB）",
        "&le; 184,320 B（180 KiB）",
        '<span class="pill">余量 67,877 B</span>（仅占预算 63.2%，校验 gzip 魔数 <code>1f 8b</code>）',
      ],
      [
        "<code>web-console/dist/index.html</code>（未压缩单文件 HTML）",
        "<strong>399,185 B</strong>（389.83 KiB）",
        "单文件零外链",
        "零外部 CDN 请求；完整内联 7 个面板、8 种语言与明暗双主题",
      ],
      [
        "<code>tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs</code>",
        "<strong>23,266 B</strong>（22.72 KiB）",
        "零运行时 npm 依赖",
        '<span class="pill">0 运行时依赖</span>（仅使用 <code>node:*</code> 内置模块，Node &ge; 22.12.0）',
      ],
      [
        "<code>io.github.xuehua-s:droidxray:0.1.3</code> Debug AAR",
        "<strong>353,370 B</strong>（345.1 KiB）",
        "&le; 358,400 B（350 KiB）",
        "仅依赖 <code>kotlin-stdlib</code> 与 <code>startup-runtime</code>；三方 SDK 全部 <code>compileOnly</code>",
      ],
      [
        "<code>io.github.xuehua-s:droidxray-noop:0.1.3</code> Release AAR",
        "<strong>8,345 B</strong>（8.1 KiB）",
        "零残留门禁",
        "经 R8 裁剪后 <code>:sample-app</code> 实测 <code>+392 B</code>，<code>:sample-barebone</code> 为 <code>0 B</code>",
      ],
    ],
    ciHeading: "2. CI 强制门禁与 Release 零残留校验",
    ciLead:
      "每次 PR 与发版均在开启 R8 压缩的 <code>:sample-app</code> 与 <code>:sample-barebone</code> 上运行 <code>VerifyReleaseZeroFootprintTask</code>、<code>VerifyWebConsoleSizeTask</code>、<code>VerifyNoopApiParityTask</code> 与 <code>VerifyMavenPomPurityTask</code>：",
    ciCols: ["核心不变量", "CI 强制阈值", "执行校验任务"],
    ciRows: [
      [
        "<strong>Release APK DEX 增量</strong>（接入版对比基线版）",
        "<strong>&lt; 2,048 B</strong>（实测 +392 B / 0 B）",
        "<code>VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES</code>",
      ],
      [
        "<strong>Release 内部类泄漏检测</strong>",
        "<strong>0 个类</strong>（<code>io.droidxray.internal.*</code>）",
        "<code>dexdump</code> 与 R8 <code>mapping.txt</code> 双重审计",
      ],
      [
        "<strong>Release 清单纯净度</strong>",
        "<strong>0 Provider · 0 新增 INTERNET 权限</strong>",
        "基于 <code>aapt2</code> 审计 <code>:sample-barebone</code> 合并清单",
      ],
      [
        "<strong>Debug 与 Release AAR 总体积</strong>",
        "<strong>&le; 358,400 B</strong>（&le; 350 KiB）",
        "<code>VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES</code>",
      ],
      [
        "<strong>内置 Web 调试台 Gzip 体积</strong>",
        "<strong>&le; 184,320 B</strong>（&le; 180 KiB）",
        "<code>VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES</code>",
      ],
      [
        "<strong>双包二进制公共 API 一致性</strong>",
        "<strong>100% 字节级一致</strong>",
        "<code>./gradlew verifyNoopApiParity</code>（Binary Compatibility Validator）",
      ],
    ],
    sloHeading: "3. 运行时延迟、内存与上下文护栏 SLO",
    sloLead:
      "定义于 <code>docs/01-PRD-and-Scope.md</code>、<code>docs/04-Technical-Architecture.md</code> 与 <code>docs/07-Golden-Verification.md</code>：",
    sloCols: ["运行时指标", "硬上限 / 目标 SLO", "架构保障机制"],
    sloRows: [
      [
        "<strong>冷启动主线程耗时</strong>",
        "<strong>&lt; 3 ms</strong>",
        "<code>DroidXRayInitializer</code> 在首帧末尾异步投递至后台守护线程池启动",
      ],
      [
        "<strong>UI 视图树主线程采样耗时</strong>",
        "目标 <strong>&lt; 8 ms</strong> / 硬超时 <strong>1,500 ms</strong>",
        "主线程仅抓取轻量 View + Compose 快照，JSON 序列化全部在后台线程执行",
      ],
      [
        "<strong>网络环状缓冲内存上限</strong>",
        "<strong>200 条记录</strong> &amp; <strong>4 MB</strong> 双封顶",
        "单条正文 <code>256 KB</code> 上限；二进制流与 SSE 零拷贝跳过",
      ],
      [
        "<strong>压力测试稳态堆内存增长</strong>",
        "<strong>&le; 8 MB</strong>",
        "50 并发 200 KB HTTP 流 + 25 QPS 探针持续 30 秒压测约束",
      ],
      [
        "<strong>崩溃快照同步落盘耗时</strong>",
        "<strong>&lt; 5 ms</strong> 同步写入",
        "持久化致命堆栈、最后 20 条单 PID 日志与 12 条失败请求后转交原异常处理器",
      ],
      [
        "<strong>单次 MCP 工具响应体积上限</strong>",
        "<strong>&le; 32,768 UTF-8 字节</strong>（32 KB）",
        "<code>McpOutputGuard</code> 自动结构化截断并附带 <code>truncated: true</code> 与分页游标",
      ],
    ],
    reproHeading: "4. 本地一键复现全部测量数据",
    reproLead:
      "环境要求：<code>JDK 21</code>、<code>Android SDK 35</code>、<code>Node.js &gt;= 22.12.0</code> 与 <code>pnpm 10+</code>：",
  },
};
