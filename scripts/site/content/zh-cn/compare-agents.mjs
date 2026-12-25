export const COMPARE_AGENTS = {
  alternatives: {
    title:
      "DroidXRay 对比 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 与 ADB MCP",
    description:
      "客观横向对比 DroidXRay 与 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 及外部 ADB MCP，覆盖 AI MCP、OkHttp 实时 Mock、Room/MMKV/DataStore 与 Release DEX 影响。",
    ogImageAlt:
      "DroidXRay 与 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 及 ADB MCP 能力对比矩阵",
    breadcrumb: "竞品对比与选型",
    aboutTopics: [
      "Android 调试工具对比",
      "Android-Debug-Database 现代替代方案",
      "Flipper 与 Stetho 替代工具",
      "OkHttp 实时接口 Mock",
      "Android 进程内 MCP 服务器",
    ],
    h1: "DroidXRay 对比 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 与外部 ADB MCP",
    lead: "不同 Android 调试工具解决不同痛点：手机端 QA 浮窗、桌面 IDE 检查器、外部自动化点击以及进程内 AI/浏览器透视。下文提供客观能力矩阵与坦诚选型建议。",
    matrixHeading: "核心能力横向对比矩阵",
    matrixCols: [
      "能力维度",
      "DroidXRay (v0.1.3)",
      "外部 ADB MCP",
      "WormaCeptor",
      "Android-Debug-DB",
      "Chucker",
      "Flipper",
      "Stetho",
    ],
    matrixRows: [
      [
        "<strong>AI MCP 服务器</strong>",
        '<span class="pill">15 个进程内工具</span>（含 <code>ui_perform_action</code>）+ 自动 adb 转发与崩溃重连',
        "仅支持外部跨应用点击、截屏与 Logcat",
        "无内置 MCP",
        "无",
        "无",
        "无",
        "无",
      ],
      [
        "<strong>网络抓包与实时 Mock</strong>",
        "完整 OkHttp 报文 + <strong>免编译状态/响应体/延迟 Mock</strong>",
        "无法读取进程内 HTTP 报文",
        "手机端 OkHttp 抓包",
        "无",
        "手机端抓包（仅查看）",
        "桌面插件抓包（仅查看）",
        "Chrome DevTools（已归档）",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "自动发现（<code>databases/</code>、<code>files/</code>、<code>app_flutter/</code>）+ SQLCipher + 内联修改 + 一键导出 <code>.db</code>",
        "需要 Root 或脆弱 shell 命令",
        "手机端数据库查看",
        "仅未加密 SQLite（停更 6 年+）",
        "无",
        "桌面端数据库插件",
        "DevTools 未加密 SQLite",
      ],
      [
        "<strong>键值存储</strong>",
        "SharedPreferences + Jetpack DataStore + <strong>腾讯 MMKV</strong>",
        "无",
        "SP / DataStore",
        "仅 SharedPreferences",
        "无",
        "SharedPreferences 插件",
        "仅 SharedPreferences",
      ],
      [
        "<strong>真机同屏、UI 树与交互</strong>",
        "WebP 实时同屏 + 融合 View、<strong>Compose 与 Flutter</strong> 语义树 + <code>ui_perform_action</code>",
        "慢速 uiautomator XML，缺失 Compose/Flutter 标签",
        "手机端 Compose 浮窗",
        "无",
        "无",
        "布局插件（RN 已废弃）",
        "仅旧版 View 树",
      ],
      [
        "<strong>崩溃后现场取证</strong>",
        "持久化致命堆栈、20 条单 PID 日志与 12 条失败请求",
        "淹没在全机 Logcat 噪声中",
        "手机端崩溃记录",
        "无",
        "异常通知历史",
        "进程崩溃即断连",
        "进程崩溃即断连",
      ],
      [
        "<strong>界面与桌面端要求</strong>",
        "<strong>113.7 KiB 浏览器调试台</strong>（零安装、8 种语言）",
        "仅 CLI / AI 对话端",
        "手机屏幕内浮窗 UI",
        "旧版浏览器界面",
        "手机通知栏 + 独立 Activity",
        "重型 Electron 桌面客户端",
        "旧版 chrome://inspect",
      ],
      [
        "<strong>依赖与 Release 影响</strong>",
        "仅 kotlin-stdlib + startup-runtime；<strong>Release &lt; 2 KB</strong>",
        "零 App 依赖",
        "Debug 引入 Compose UI 依赖；提供 no-op",
        "仅 Debug AAR",
        "Debug 引入 Room 与 UI 依赖；提供 no-op",
        "SoLoader / C++ 原生库依赖",
        "已于 2021 年归档",
      ],
    ],
    decisionHeading: "何时选择哪款工具（客观选型建议）",
    decisionCards: [
      {
        title: "选择 DroidXRay，当你希望…",
        items: [
          "用零安装、113 KB 的现代浏览器工作台全面替代 Android-Debug-Database、Stetho 与 Flipper。",
          "让 Claude Code、Cursor、Windsurf 或 Codex 直接读取真实 401/500 报文、Room/SQLCipher 数据、MMKV/DataStore 与 Compose 节点。",
          "免重新编译注入 OkHttp 实时 Mock，同时保证零依赖冲突与 CI 校验的 < 2 KB Release DEX 增量。",
        ],
      },
      {
        title: "搭配外部 ADB MCP，当你需要…",
        items: [
          "操作宿主窗口之外的系统权限弹窗、系统设置、通知栏或跨应用安装测试。",
          "最佳实践：应用内部优先用 DroidXRay 进程内探针与 ui_perform_action，跨应用或系统级操作再配合外部 ADB。",
        ],
      },
      {
        title: "选择 Chucker 或 WormaCeptor，当你希望…",
        items: [
          "Chucker：测试或产品同学脱离电脑单独测包时，直接在手机通知栏快速查看并转发抓包记录。",
          "WormaCeptor：你更偏好直接在手机屏幕内悬浮 Jetpack Compose 调试界面，而非桌面浏览器工作台或 MCP。",
        ],
      },
      {
        title: "为何团队从 Android-Debug-Database、Stetho 与 Flipper 迁移",
        items: [
          "Android-Debug-Database 与 Stetho 多年停止维护，不支持 DataStore、MMKV、Compose 语义、SQLCipher、实时 Mock 与 MCP。",
          "Flipper 需维护重型 Electron 客户端及 C++/SoLoader 原生库，容易与新版 Android Gradle 和 React Native 冲突。",
        ],
      },
    ],
    faqHeading: "工具对比常见问题",
    faq: [
      {
        q: "Android-Debug-Database 和 Stetho 的最佳现代替代品是什么？",
        a: "DroidXRay 是 Android-Debug-Database（停更 6 年以上）与 Stetho（已归档）的直接现代接班人。它内置 113 KB 桌面浏览器工作台（http://localhost:18080），覆盖 Room/SQLite、SQLCipher、一键导出 .db、SharedPreferences、Jetpack DataStore、腾讯 MMKV、OkHttp 实时 Mock、沙盒文件、View/Compose/Flutter 语义树与 15 个 MCP 工具，且 Release DEX 增量 < 2 KB。",
      },
      {
        q: "我应该用 DroidXRay 替换 Flipper 或 Chucker 吗？",
        a: "如果你需要 AI 编程助手 MCP 集成、免编译 OkHttp 实时 Mock、统一 Room/DataStore/MMKV 调试以及零 Electron / C++ 依赖的浏览器工作台，首选 DroidXRay。如果 QA 人员需要在不连接电脑的手机上通过通知栏随手看请求，保留 Chucker 依然很顺手。",
      },
      {
        q: "DroidXRay 与 WormaCeptor、外部 ADB MCP 有何不同？",
        a: "WormaCeptor 侧重在手机端渲染 Jetpack Compose 调试浮窗；DroidXRay 提供零 UI/SQLite 传递依赖的桌面浏览器工作台与 15 个 MCP 工具，原生支持实时接口 Mock、腾讯 MMKV、SQLCipher、Flutter 语义树与进程内 ui_perform_action。外部 ADB MCP 适用于系统权限弹窗与跨应用操作，与 DroidXRay 互补联用。",
      },
    ],
    ctaCallout: "手头没有测试机？直接体验免连真机在线沙盒，或继续查看 AI 编程助手配置指南。",
  },
  aiAgents: {
    title: "用 Claude Code、Cursor、Windsurf、Codex 与 Claude Desktop 调试 Android — DroidXRay",
    description:
      "通过 MCP 将 Claude Code、Cursor、Windsurf、OpenAI Codex 与 Claude Desktop 接入 DroidXRay，包含 droidxray-mcp-bridge 配置、droidxray-debug Agent Skill 与 401/Room/MMKV/崩溃排障剧本。",
    ogImageAlt:
      "DroidXRay AI 编程代理指南：Claude Code、Cursor、Windsurf、Codex 与 Claude Desktop 接入配置",
    breadcrumb: "AI 编程代理指南",
    aboutTopics: [
      "Claude Code Android MCP 配置",
      "Cursor Android 进程内调试",
      "droidxray-mcp-bridge 桥接器",
      "OkHttp 401 排障与实时 Mock 剧本",
      "Android 崩溃现场取证回放",
    ],
    howToName:
      "使用 Claude Code、Cursor、Windsurf、Codex 与 Claude Desktop 调试运行中的 Android 应用",
    howToSteps: [
      {
        name: "在 Android Debug 构建中接入 DroidXRay",
        text: '在 app/build.gradle.kts 添加 debugImplementation("io.github.xuehua-s:droidxray:0.1.3") 与 releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")，并在 OkHttpClient.Builder 挂载 DroidXRayOkHttp.interceptor()。',
        hash: "#client-setup",
      },
      {
        name: "在 AI 编程宿主中注册 droidxray-mcp-bridge",
        text: "在 Claude Code 运行 claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp，或在 Cursor/Windsurf/Claude Desktop 的 mcp.json、Codex 的 ~/.codex/config.toml 中添加配置。",
        hash: "#client-setup",
      },
      {
        name: "安装官方 droidxray-debug Agent Skill",
        text: "执行 npx skills add XueHua-s/DroidXRay 安装官方调试技能，让 AI 自动遵循先 app_get_overview、带 WHERE 修改 SQL 与自动清理 Mock 的安全规范。",
        hash: "#agent-skill",
      },
      {
        name: "实时透视运行态并免编译注入 Mock 验证修复",
        text: "依次调用 network_list_recent(onlyErrors=true)、network_get_detail、kv_list_stores_and_keys、db_execute_query、network_upsert_mock_rule 与 logs_query_recent(includeLastCrash=true) 快速定位并验证修复。",
        hash: "#playbooks",
      },
    ],
    h1: "用 Claude Code、Cursor、Windsurf、OpenAI Codex 与 Claude Desktop 调试 Android",
    lead: "通过 <code>droidxray-mcp-bridge@0.1.3</code>（<code>Node.js &gt;= 22.12.0</code>，零运行时 npm 依赖）将你的 AI 编程助手直连 DroidXRay 内置 MCP Streamable HTTP 服务（<code>http://127.0.0.1:18080/mcp</code>）。桥接器自动维护 <code>adb forward</code>，并在 App 崩溃或重装后无感重放 <code>initialize</code>。",
    setupHeading: "1. 各大 MCP 客户端一键配置",
    setupBlocks: [
      {
        title: "Claude Code（命令行）",
        snippetKey: "claudeCode",
      },
      {
        title: "Cursor（.cursor/mcp.json）、Windsurf 与 Claude Desktop",
        snippetKey: "cursorJson",
      },
      {
        title: "OpenAI Codex CLI（~/.codex/config.toml）",
        snippetKey: "codexToml",
      },
      {
        title: "多设备 USB（--serial）与 Wi-Fi / 局域网鉴权（--token）",
        snippetKey: "multiDevice",
      },
    ],
    skillHeading: "2. 安装官方 droidxray-debug Agent Skill",
    skillLead:
      "安装 DroidXRay 官方 Agent Skill（<code>skills/droidxray-debug/SKILL.md</code>），让 Claude Code、Cursor、Codex 与 Antigravity 自动掌握最佳工具调用顺序、SQL 安全边界与 Mock 清理规范：",
    skillCallout:
      "<strong>Skill 赋予 AI 的工程纪律：</strong>先调 <code>app_get_overview</code> 确认上下文，优先用 <code>network_list_recent(onlyErrors=true)</code> 过滤错误再拉详情，查询 SQL 前先看 <code>db_inspect_schema</code>，写操作强制带 <code>WHERE</code>，验证完主动调 <code>network_remove_mock_rules</code> 清理。",
    playbooksHeading: "3. 高频实战排障剧本",
    playbooks: [
      {
        title: "剧本 A：OkHttp 401 定位与免编译实时 Mock",
        meta: "提示词：「刚点登录没反应，通过 DroidXRay 帮我查原因并修复。」",
        steps: [
          "<code>app_get_overview</code> 确认当前前台 Activity 与探针就绪状态。",
          "<code>network_list_recent(onlyErrors=true)</code> 秒级抓出 <code>/api/v1/profile</code> 返回 <code>401</code>。",
          "<code>network_get_detail(requestId)</code> 看到脱敏请求头与 <code>TOKEN_EXPIRED</code> 响应体。",
          '<code>kv_list_stores_and_keys(engine="MMKV")</code> 发现 <code>refresh_token</code> 为空。',
          "<code>network_upsert_mock_rule</code> 注入实时 <code>200 OK</code> 响应，不重新编译直接验证 UI 恢复。",
          "修复 Kotlin 代码后调用 <code>network_remove_mock_rules(clearAll=true)</code> 清理规则。",
        ],
      },
      {
        title: "剧本 B：Room、SQLite 与 SQLCipher 数据库排查",
        meta: '说明：标准数据库自动发现；SQLCipher 加密库只需注册一次 DroidXRaySqlite.register("cipher_db", db)。',
        steps: [
          "<code>db_inspect_schema()</code> 列出全部自动发现及手动注册的数据库。",
          '<code>db_inspect_schema(dbName="app.db")</code> 获取表结构、字段类型、主键与索引。',
          "<code>db_execute_query</code> 执行参数化只读 <code>SELECT</code>（词法层拦截多语句与写入关键字）。",
          "<code>db_execute_mutation</code> 在事务内修复脏数据，自动拒绝缺少 <code>WHERE</code> 的全表改删。",
        ],
      },
      {
        title: "剧本 C：SharedPreferences、DataStore 与腾讯 MMKV",
        meta: '说明：SP 与已初始化 MMKV 自动发现；DataStore 注册一次 DroidXRayDataStore.register("user_prefs", dataStore)。',
        steps: [
          "<code>kv_list_stores_and_keys()</code> 枚举全部 SP、DATASTORE 与 MMKV 命名空间。",
          '<code>kv_list_stores_and_keys(engine="DATASTORE", storeName="user_prefs", keyContains="flag")</code> 定位实验开关。',
          "<code>kv_mutate_entry</code> 按强类型写入或删除陈旧键，实时触发进程内 Flow 与监听器回调。",
        ],
      },
      {
        title: "剧本 D：App 闪退后的崩溃现场取证回放",
        meta: "崩溃瞬间 DroidXRay 在 < 5 ms 内同步落盘 cacheDir/droidxray_last_crash.json 并无缝转交 Crashlytics。",
        steps: [
          "重启 App 后 <code>droidxray-mcp-bridge</code> 自动重建 <code>adb forward</code> 并重放 MCP 会话。",
          "调用 <code>logs_query_recent(includeLastCrash=true)</code> 读取上次崩溃堆栈、最后 20 条单 PID 日志与 12 条失败请求。",
          "配合 <code>ui_dump_hierarchy</code> 与 <code>ui_perform_action</code> 核对并交互验证修复后的界面布局。",
        ],
      },
    ],
    ctaCallout:
      "正在开发 React Native、Expo、Flutter、KMP 或 Capacitor？请查看跨平台指南，或在 llms-full.txt 查阅全部 15 个工具 Schema。",
  },
};
