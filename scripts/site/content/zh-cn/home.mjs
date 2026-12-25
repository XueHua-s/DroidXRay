export const HOME = {
  ui: {
    siteDesc:
      "一行依赖嵌入 Android Debug 进程的开源运行时，内置 15 个 MCP 工具与 113 KB 单文件浏览器调试台，Release 生产包零残留。",
    appAltName: "Android 进程内 MCP 服务器与本地浏览器调试台",
    appSubCategory: "Android 调试与 MCP 开发工具",
    browserReq: "现代桌面浏览器（Chrome、Safari、Edge 或 Firefox）",
    llmsFullTitle: "供 AI 代理阅读的完整纯文本文档",
    primaryNavLabel: "主导航",
    breadcrumbLabel: "面包屑导航",
    languageLabel: "切换语言",
    languagesFooterLabel: "多语言版本",
    nav: {
      overview: "概览",
      liveDemo: "在线沙盒",
      alternatives: "竞品对比",
      aiAgents: "AI 代理",
      crossPlatform: "跨平台指南",
      benchmarks: "性能与体积",
    },
    starCta: "去 GitHub 点 Star",
    tryDemoCta: "免连真机在线试玩",
    quickInstallCta: "30 秒快速接入",
    copyLabel: "复制",
    copiedLabel: "已复制",
    closeLabel: "关闭",
    modalTitle: "30 秒快速接入 DroidXRay",
    modalSub: "在 Android 项目中加入 2 行 Gradle 依赖，即可用浏览器或 AI 编程助手透视运行中 App。",
    modalSteps: [
      "1. 添加 Gradle 依赖（app/build.gradle.kts）",
      "2. 连接 Claude Code、Cursor 或直连 MCP Streamable HTTP",
      "3. 可选：安装官方 droidxray-debug Agent Skill",
      "4. 打开内置桌面浏览器调试台",
    ],
    footerMeta: "DroidXRay v0.1.3 · Apache-2.0 协议 · MCP 标识",
    datasetName: "DroidXRay 在线交互沙盒场景目录",
    datasetDesc:
      "包含 4 个高频 Android 调试场景（登录 401 实时 Mock、Room 数据库修复、Compose 布局透视、崩溃现场回溯）与中英 AI 提示词的机器可读目录。",
    helpLabels: [
      "精简 AI 文档索引（llms.txt）",
      "完整纯文本技术参考（llms-full.txt）",
      "MCP Registry 清单（server.json）",
    ],
  },
  scenarios: [
    {
      id: "login-401",
      label: "登录 401 实时 Mock",
      hint: "OkHttp + MMKV",
    },
    {
      id: "room-dirty-data",
      label: "Room/SQLite 脏数据修复",
      hint: "表格内联编辑",
    },
    {
      id: "compose-inspector",
      label: "Compose UI 透视",
      hint: "真机画面 + 节点边框",
    },
    {
      id: "crash-forensics",
      label: "崩溃现场取证",
      hint: "堆栈 + 失败请求回溯",
    },
  ],
  overview: {
    title: "DroidXRay — Android 进程内 MCP 服务器与本地浏览器调试台",
    description:
      "一行 debugImplementation 嵌入 Android 运行时的开源调试工具：内置 15 个 MCP 工具与 113 KB 浏览器调试台，支持 OkHttp 实时 Mock、Room/SQLite/SQLCipher、DataStore/MMKV 与 View/Compose/Flutter 语义透视及交互，Release 增量 < 2 KB。",
    ogImageAlt: "DroidXRay 概览：15 个 Android 进程内 MCP 工具与内置桌面浏览器调试工作台",
    keywords:
      "Android MCP 服务器, Android 浏览器调试台, OkHttp 实时 Mock, Room SQLite 调试, SQLCipher 数据库查看, DataStore MMKV 编辑器, Jetpack Compose Flutter 语义检查器, Claude Code Android 调试, Cursor Android 调试",
    featureList: [
      "内置 15 个 MCP Streamable HTTP 工具（含进程内 ui_perform_action），直连 Claude Code、Cursor、Windsurf、Codex 与 Claude Desktop",
      "113.7 KiB 单文件桌面浏览器调试台，零桌面端安装，全面替代 Android-Debug-Database、Stetho、Chucker 与 Flipper",
      "抓取 OkHttp 完整请求/响应报文并注入状态码、响应体与延迟实时 Mock，无需重新编译",
      "自动发现（覆盖 databases/、files/ 与 app_flutter/）并在线编辑 Room、SQLite 与 SQLCipher 数据库，支持一键导出 .db 文件",
      "统一检索并实时修改 SharedPreferences、Jetpack DataStore 与腾讯 MMKV 键值存储",
      "PixelCopy 实时真机同屏叠加 View、Jetpack Compose 与 Flutter 语义树，支持进程内交互与持久化崩溃现场快照",
    ],
    eyebrow: "MCP Streamable HTTP · 内置桌面浏览器调试台 · Apache-2.0",
    h1: "Android 进程内 MCP 服务器与本地浏览器调试台",
    lead: "无论是直接在<strong>桌面浏览器</strong>替代传统数据库/抓包插件，还是让 <strong>Claude Code、Cursor、Windsurf、Codex</strong> 通过 MCP 透视运行中的 Android Debug 进程：DroidXRay 都能免 Root 实时抓取 OkHttp <code>401/500</code> 报文并免编译注入 Mock、读写 Room/SQLite/SQLCipher 与 <code>SharedPreferences</code>/DataStore/MMKV、查看并操控 <code>View</code> + Compose + Flutter 语义树，且 Release 增量 <code>&lt; 2 KB</code>。",
    bookmarkMicro:
      "手头没连安卓手机？先点上方按钮 3 秒免连真机体验沙盒，或点 Star 收藏到 GitHub 下次排障随时用。",
    stats: [
      {
        value: "15 个工具 · 7 大面板",
        label: "同一端口同时提供 /mcp 与浏览器可视化调试台",
      },
      {
        value: "113.7 KiB",
        label: "实测单文件 Gzip 前端体积（硬上限 <= 180 KiB）",
      },
      {
        value: "< 2 KB DEX",
        label: "CI 实测 Release 增量（+392 B / 0 B，零内部类残留）",
      },
      {
        value: "API 23+ · Kotlin 2.0+",
        label: "零第三方 HTTP、JSON 或 C++/NDK 传递依赖",
      },
    ],
    demoAlt:
      "DroidXRay 交互式浏览器调试台预览：展示 OkHttp 401 实时 Mock、Room SQLite 编辑、MMKV 键值修改与 Compose 布局透视",
    demoCaption: "点击预览图或下方任意场景标签，零配置立即打开免连真机在线交互沙盒。",
    goalsHeading: "你的目标 → 从哪开始",
    goalsLead:
      "无论你是完全不用 MCP 的传统 Android 开发者，还是重度使用 AI 编程助手的团队，都可以按需直达。",
    goalsCols: ["你的目标", "推荐起点"],
    goalsRows: [
      [
        "<strong>不用 AI / MCP，只想在浏览器里替代 Android-Debug-Database、Stetho、Chucker 与 Flipper</strong>",
        "接入 2 行 Gradle 依赖，执行 <code>adb forward tcp:18080 tcp:18080</code>，打开 <code>http://localhost:18080</code> 即可一站式调试数据库、MMKV/DataStore、网络 Mock、文件、屏幕与日志。",
      ],
      [
        "<strong>让 Claude Code、Cursor、Windsurf 或 Codex 直接读取真机运行态并定位修 Bug</strong>",
        "配置 <code>droidxray-mcp-bridge</code>（自动端口转发 + 崩溃自动重连）并安装 <code>npx skills add XueHua-s/DroidXRay</code>，详见 AI 代理指南。",
      ],
      [
        "<strong>调试 React Native、Expo、Flutter、KMP 或 Capacitor 的 Android 端</strong>",
        "在 <code>android/</code> 模块加入 DroidXRay，自动发现 AsyncStorage/<code>expo-sqlite</code>/<code>sqflite</code>/<code>drift</code>/SQLDelight，查看 Flutter 语义树并执行 <code>ui_perform_action</code>，同时调试 MMKV 与 RN <code>OkHttpClientProvider</code> 请求。",
      ],
      [
        "<strong>手头没有测试机，想先花 3 秒体验全部 7 个面板与 MCP 能力</strong>",
        "打开免连真机<strong>在线沙盒</strong>，直接上手登录 401 Mock、Room 脏数据修复、Compose 透视与崩溃取证 4 大真实场景。",
      ],
      [
        "<strong>接入生产仓库前核实 Release 零泄漏与 R8 裁剪数据</strong>",
        "查看性能与体积基准页中的 v0.1.3 实测字节数（<code>+392 B</code> / <code>0 B</code> Release DEX、<code>345 KB</code> Debug AAR）与一键本地复现命令。",
      ],
    ],
    quickHeading: "30 秒快速上手",
    quickLead:
      "支持 Android 6.0+（<code>API 23+</code>）与 Kotlin <code>2.0+</code>。通过 AndroidX <code>App Startup</code> 在首帧后异步自启于 <code>127.0.0.1:18080</code>（端口冲突时自动顺延 <code>18081..18099</code>），无需手写初始化代码。",
    quickSteps: [
      {
        title: "1. 添加 2 行 Gradle 依赖与可选 OkHttp 拦截器",
        body: "Debug 引入 <code>droidxray</code>，Release 引入二进制 API 100% 一致的空壳 <code>droidxray-noop</code>，生产零负担。",
        snippetKey: "gradle",
      },
      {
        title: "2. 连接 Claude Code、Cursor、Windsurf 或 Codex（可选）",
        body: "<code>droidxray-mcp-bridge@0.1.3</code>（零 npm 依赖，Node &gt;= 22.12.0）自动执行 <code>adb forward</code>，并在 App 崩溃重启后无缝恢复 MCP 会话。",
        snippetKey: "mcpQuick",
      },
      {
        title: "3. 在任意桌面浏览器打开内置调试台",
        body: "不依赖任何 AI 工具即可独立使用，在 Chrome、Safari、Edge 或 Firefox 中直观排查网络、数据库、键值、文件与 UI。",
        snippetKey: "browser",
      },
    ],
    capHeading: "15 个内置 MCP 工具与 7 大浏览器面板",
    capLead:
      "浏览器调试台与 AI 编程助手共享同一套实时进程内探针数据，还可通过 <code>DroidXRay.registerCustomTool(...)</code> 注册业务自定义命令。",
    capCols: ["能力域", "浏览器调试台面板（localhost:18080）", "内置 MCP 工具（POST /mcp）"],
    capRows: [
      [
        "<strong>进程概览与自定义工具</strong>",
        "PID、前台 Activity、堆内存仪表、探针状态与自定义工具执行器",
        "<code>app_get_overview</code> + <code>registerCustomTool</code>",
      ],
      [
        "<strong>网络抓包与实时 Mock</strong>",
        "SSE 实时瀑布流、JSON 树查看、状态码/响应体/延迟实时改写规则",
        "<code>network_list_recent</code>, <code>network_get_detail</code>, <code>network_upsert_mock_rule</code>, <code>network_remove_mock_rules</code>",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "自动发现（覆盖 <code>databases/</code>、<code>files/</code>、<code>app_flutter/</code>）、DDL 查看、SQL 控制台、内联编辑与一键导出 <code>.db</code>",
        "<code>db_inspect_schema</code>, <code>db_execute_query</code>, <code>db_execute_mutation</code>",
      ],
      [
        "<strong>键值存储</strong>",
        "统一检索与实时编辑 SharedPreferences、Jetpack DataStore 与腾讯 MMKV",
        "<code>kv_list_stores_and_keys</code>, <code>kv_mutate_entry</code>",
      ],
      [
        "<strong>应用沙盒文件</strong>",
        "浏览 <code>filesDir</code>/<code>cacheDir</code>、文本预览、下载与 32 MB 拖拽上传",
        "<code>fs_list_or_read</code>, <code>fs_write_or_delete</code>",
      ],
      [
        "<strong>真机同屏、UI 布局与交互</strong>",
        "PixelCopy 实时 WebP 同屏叠加 View、Compose 与 Flutter 语义树，支持进程内交互",
        "<code>ui_dump_hierarchy</code>, <code>ui_perform_action</code>",
      ],
      [
        "<strong>应用日志与崩溃取证</strong>",
        "单 PID 实时日志及崩溃前持久化的致命堆栈与最近 12 条失败请求",
        "<code>logs_query_recent</code>（<code>includeLastCrash = true</code>）",
      ],
    ],
    cmpHeading: "核心能力对比速览",
    cmpLead:
      "既是 Android-Debug-Database 与 Stetho 的零安装现代接班人，也是专为 AI 编程代理打造的进程内 MCP 服务器。",
    cmpCols: [
      "对比维度",
      "DroidXRay v0.1.3",
      "Android-Debug-DB / Stetho / Flipper",
      "外部 ADB MCP",
    ],
    cmpRows: [
      [
        "<strong>浏览器调试台</strong>",
        "内置 113.7 KiB 单文件界面（零桌面端安装、8 种语言）",
        "多年停更归档，或需重型 Electron 桌面端 + C++ 依赖",
        "仅 CLI / AI 对话，无可视化数据库/网络面板",
      ],
      [
        "<strong>AI MCP 与免编译 Mock</strong>",
        "15 个进程内工具（含 UI 交互）+ OkHttp 实时接口 Mock",
        "无 MCP 协议支持；网络仅可查看无法实时 Mock",
        "只能跨应用外部截屏与点击，无法读取 HTTP 报文或 Mock",
      ],
      [
        "<strong>Room、SQLCipher 与 MMKV</strong>",
        "自动支持 Room/SQLite + SQLCipher + DataStore + MMKV",
        "仅支持未加密 SQLite 与 SharedPreferences",
        "需 Root 或脆弱的外部 shell 拼接",
      ],
      [
        "<strong>Release 生产包影响</strong>",
        "R8 后实测 +392 B / 0 B DEX（droidxray-noop）",
        "引入 SoLoader/C++ 原生库或旧式 Debug 依赖",
        "不侵入 APK（适合与 DroidXRay 互补联用）",
      ],
    ],
    cmpLinkText: "查看完整 7 款工具横向对比与客观选型建议 →",
    safetyHeading: "生产安全、隔离与体积红线",
    safetyCards: [
      {
        title: "生产环境绝对零残留",
        body: "<code>droidxray-noop:0.1.3</code> 与正式版公共 Kotlin API 100% 字节级一致，零 Socket、零线程、零反射、零清单权限；CI 硬性验收 R8 后 Release DEX 增量 <code>&lt; 2 KB</code>。",
      },
      {
        title: "零第三方传递依赖冲突",
        body: "运行时仅依赖 <code>kotlin-stdlib</code> 与 <code>androidx.startup:startup-runtime</code>；内置 HTTP/SSE 基于原生 <code>ServerSocket</code> 与 <code>org.json</code>，可选探针全部 <code>compileOnly</code> 物理隔离。",
      },
      {
        title: "回环安全与脱敏护栏",
        body: "默认仅绑定 <code>127.0.0.1</code> 并强制校验 <code>Host</code>/<code>Origin</code> 防御 DNS Rebinding（<code>403</code>）；局域网访问需显式开启并验证 128 位随机 Bearer Token，敏感凭据落盘前自动脱敏。",
      },
      {
        title: "AI 上下文与主线程限流",
        body: "首帧后异步启动（<code>&lt; 3 ms</code> SLO）、网络环状缓冲 <code>4 MB</code> 封顶、单次 MCP 响应 <code>&lt;= 32 KB</code> 自动结构化截断并附分页游标，兼顾流畅度与上下文预算。",
      },
    ],
    guidesHeading: "专题文档与实战指南",
    guidesCards: [
      {
        kind: "alternatives",
        title: "工具横向对比与选型指南 →",
        body: "客观对比 DroidXRay 与 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 及外部 ADB MCP。",
      },
      {
        kind: "ai-agents",
        title: "AI 编程助手配置与排障剧本 →",
        body: "Claude Code、Cursor、Windsurf、Codex 与 Claude Desktop 一键配置、Agent Skill 与 401/Room/崩溃剧本。",
      },
      {
        kind: "cross-platform",
        title: "跨平台 Android 真机调试指南 →",
        body: "React Native、Expo、Flutter、Kotlin Multiplatform（KMP/CMP）与 Capacitor 的能力矩阵与接入配方。",
      },
      {
        kind: "benchmarks",
        title: "实测体积、耗时与 CI 门禁基准 →",
        body: "公开 v0.1.3 实测字节数、Release 零残留自动化断言、运行时 SLO 与本地复现命令。",
      },
    ],
    machineCallout:
      '<strong>供 AI 代理与 RAG 管线读取的机器可读文档：</strong><a href="/llms.txt"><code>llms.txt</code></a> · <a href="/llms-full.txt"><code>llms-full.txt</code></a> · <a href="/server.json"><code>server.json</code></a> · <a href="/demo/catalog.json"><code>/demo/catalog.json</code></a>。',
    faqHeading: "常见问题解答",
    faq: [
      {
        q: "不用 Claude Code 或 MCP，可以只把 DroidXRay 当浏览器调试台用吗？",
        a: "完全可以。DroidXRay 零桌面端安装，是 Android-Debug-Database、Stetho、Chucker 与 Flipper 的现代浏览器替代品。添加两行 Gradle 依赖并执行 adb forward tcp:18080 tcp:18080，打开 http://localhost:18080 即可可视化调试 OkHttp 抓包与 Mock、Room/SQLite/SQLCipher、SP/DataStore/MMKV、沙盒文件、真机同屏与单进程日志。",
      },
      {
        q: "DroidXRay 和外部 adb MCP 服务器有什么本质区别？",
        a: "外部 adb MCP 在进程外通过截屏、uiautomator XML 和全机混杂 Logcat 猜测状态；DroidXRay 直接运行在 Android Debug 进程内部，让 AI 秒级读取 OkHttp 401/500 JSON 报文、免编译注入实时接口 Mock、查询修改 Room/SQLite/SQLCipher（自动覆盖 databases/、files/ 与 app_flutter/）与 DataStore/MMKV、读取 View + Compose + Flutter 语义树、在进程内执行点击/滑动/输入（ui_perform_action）并回溯崩溃快照。",
      },
      {
        q: "引入 DroidXRay 会增大 Release APK 体积或引发三方依赖冲突吗？",
        a: "不会。Release 构建引入 io.github.xuehua-s:droidxray-noop:0.1.3，API 与 Debug 版 100% 一致但零网络、零线程、零反射、零清单权限，经 R8 裁剪后在 sample-app 仅增 +392 B、在 sample-barebone 为 0 B。Debug AAR 仅依赖 kotlin-stdlib 和 startup-runtime，所有三方生态探针均为 compileOnly 物理隔离。",
      },
      {
        q: "DroidXRay 支持 React Native、Expo、Flutter、KMP 和 Capacitor 吗？",
        a: "支持。跨平台 Android 应用同样运行在标准 Android 进程中，AsyncStorage（RKStorage）、files/SQLite/ 下的 expo-sqlite、sqflite、app_flutter/ 下的 drift、SQLDelight、SharedPreferences/MMKV、沙盒文件、日志、Flutter 语义树（ui_dump_hierarchy）与进程内 ui_perform_action 均开箱即用；React Native 加 4 行 OkHttpClientProvider 钩子即可抓取并 Mock 全部 JS fetch/axios 请求，KMP 只需 1 行 Ktor OkHttp 拦截器。",
      },
      {
        q: "DroidXRay 如何保障本地与局域网调试安全？",
        a: "默认严格仅绑定 127.0.0.1，并对 Host 与 Origin 执行防 DNS Rebinding 校验（非法来源返回 403）。开启局域网模式需显式设置 allowLanAccess = true，非回环请求强制校验随机 128 位 Bearer Token，且 Authorization 与 Cookie 敏感凭据在入库前自动脱敏。",
      },
    ],
  },
};
