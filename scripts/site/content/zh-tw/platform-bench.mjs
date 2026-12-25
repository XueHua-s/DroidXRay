export const PLATFORM_BENCH = {
  crossPlatform: {
    title: "React Native、Expo、Flutter、KMP 與 Capacitor Android 除錯指南 — DroidXRay",
    description:
      "以 DroidXRay MCP 與瀏覽器除錯台除錯 React Native、Expo、Flutter、Kotlin Multiplatform（KMP）與 Capacitor 的 Android 端，附能力矩陣與快速整合配方。",
    ogImageAlt:
      "DroidXRay 跨平台 Android 除錯指南：React Native、Expo、Flutter、KMP 與 Capacitor 能力矩陣",
    breadcrumb: "跨平台指南",
    aboutTopics: [
      "React Native Android 除錯",
      "Expo OkHttpClientProvider 攔截與 Mock",
      "Flutter Android sqflite 資料庫檢視",
      "Kotlin Multiplatform Compose 除錯",
      "Capacitor Android 本機儲存檢視",
    ],
    howToName: "在 React Native、Expo、Flutter、KMP 與 Capacitor 的 Android 專案整合 DroidXRay",
    howToSteps: [
      {
        name: "在 Android 模組加入 DroidXRay Gradle 依賴",
        text: '加入 debugImplementation("io.github.xuehua-s:droidxray:0.1.3") 與 releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")，Flutter 另將 profileImplementation 指向 droidxray-noop。',
        hash: "#react-native",
      },
      {
        name: "掛載 React Native OkHttpClientProvider 或 KMP Ktor 攔截器",
        text: "在 React Native/Expo 的 MainApplication.kt 以 DroidXRayOkHttp.interceptor() 包裝 OkHttpClientProvider 攔截與 Mock JS fetch/axios；KMP 則掛載於 Ktor OkHttp 引擎。",
        hash: "#react-native",
      },
      {
        name: "選用：透過 MethodChannel 橋接 Flutter Dart 狀態",
        text: "在 MainActivity.kt 註冊 DroidXRay.registerCustomTool，將 Riverpod、Bloc 或 Dio 狀態暴露給 MCP 與瀏覽器除錯台。",
        hash: "#flutter",
      },
      {
        name: "連線桌面瀏覽器或 AI 程式代理",
        text: "執行 adb forward tcp:18080 tcp:18080 開啟 http://localhost:18080，或連線 droidxray-mcp-bridge，與 Metro 8081 埠號完全無衝突。",
        hash: "#connect",
      },
    ],
    h1: "React Native、Expo、Flutter、KMP 與 Capacitor Android 除錯指南",
    lead: "跨平台 Android App 皆執行於標準 Android 行程中，共用 SQLite 檔案、<code>SharedPreferences</code>、MMKV、沙盒目錄、<code>OkHttp</code> 與渲染畫面。於 <code>android/</code> 加入 DroidXRay 即可用 <strong>&lt; 2 KB Release DEX</strong> 享有瀏覽器與 MCP 透視。",
    matrixHeading: "跨平台框架能力一覽表",
    matrixCols: [
      "能力項目",
      "React Native (0.73+) & Expo",
      "Flutter (3.22+)",
      "Kotlin Multiplatform (KMP / CMP)",
      "Capacitor / Hybrid WebView",
    ],
    matrixRows: [
      [
        "<strong>SQLite 與一鍵匯出 <code>.db</code></strong>",
        "自動：AsyncStorage（<code>RKStorage</code>）、<code>expo-sqlite</code>（<code>files/SQLite/</code>）、WatermelonDB、quick-sqlite、op-sqlite",
        "自動：<code>sqflite</code>（<code>databases/</code>）與 <code>drift</code>（<code>app_flutter/</code>）",
        "自動：Room KMP、SQLDelight（<code>AndroidSqliteDriver</code>）",
        "自動：<code>@capacitor-community/sqlite</code>",
      ],
      [
        "<strong>鍵值儲存（SP / DataStore / MMKV）</strong>",
        "自動 SP；<code>react-native-mmkv</code> v4 加 1 行 Debug 初始化",
        "自動 <code>FlutterSharedPreferences</code> 與 <code>mmkv</code> 外掛",
        "自動 <code>multiplatform-settings</code> 與 MMKV；DataStore 一行註冊",
        "自動 <code>@capacitor/preferences</code>（<code>CapacitorStorage</code>）",
      ],
      [
        "<strong>沙盒檔案</strong>",
        "自動（<code>expo-file-system</code>、<code>react-native-fs</code>）",
        "自動（<code>path_provider</code> 目錄）",
        "自動",
        "自動（<code>@capacitor/filesystem</code>）",
      ],
      [
        "<strong>網路攔截與即時 Mock</strong>",
        "<strong>4 行 <code>OkHttpClientProvider</code> 鉤子</strong>攔截並 Mock JS fetch/axios/XHR",
        "Dart VM Socket；可用 <code>MethodChannel</code> 自訂工具暴露 Dio 日誌",
        "<strong>1 行 Ktor <code>OkHttp</code> 攔截器</strong>攔截並 Mock 所有呼叫",
        "WebView 使用 Chromium 堆疊；原生 OkHttp 外掛可用",
      ],
      [
        "<strong>實機畫面、UI 樹與互動</strong>",
        "即時畫面 + Paper/Fabric View 樹（<code>testID</code> → <code>testTag</code>）+ <code>ui_perform_action</code>",
        "即時 <code>FlutterSurfaceView</code> 畫面 + <strong>Flutter 語意樹（<code>ui_dump_hierarchy</code>）</strong> + <code>ui_perform_action</code>",
        "即時畫面 + <strong>100% 原生 Compose Multiplatform</strong> 語意樹 + <code>ui_perform_action</code>",
        "即時 WebView 畫面 + <code>ui_perform_action</code>；DOM 除錯搭配 <code>chrome://inspect</code>",
      ],
      [
        "<strong>日誌與自訂 AI 工具</strong>",
        "自動（<code>ReactNativeJS</code> + 原生當機）+ 自訂工具",
        "自動（<code>flutter</code> 日誌 + JNI 當機）+ MethodChannel 工具",
        "自動 + <code>registerCustomTool</code>",
        "自動（Chromium 主控台日誌）+ 自訂工具",
      ],
    ],
    rnHeading: "1. React Native（0.73+ / 新架構）與 Expo",
    rnLead:
      'React Native <code>0.77+</code> 與 Expo SDK <code>53+</code> 預設搭載 Kotlin <code>2.0.21+</code>；RN <code>0.73–0.76</code> 請於 <code>android/build.gradle</code> 設定 <code>kotlinVersion = "2.0.21"</code>。',
    rnHookLead:
      "在 <code>MainApplication.kt</code> 加入 4 行 <code>OkHttpClientProvider</code> 工廠，保留 CookieJar 與 10 MB 快取同時攔截並即時 Mock 全部 JS <code>fetch()</code> / <code>axios</code> 請求：",
    rnNotes: [
      "<code>AsyncStorage</code> 自動顯示為 <code>RKStorage</code> 資料庫（<code>catalystLocalStorage</code> 資料表）。",
      "<code>react-native-mmkv</code> v4 於 <code>MainApplication.onCreate()</code> 呼叫 <code>if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)</code> 即可線上編輯。",
      "Metro（<code>adb reverse tcp:8081 tcp:8081</code>）與 DroidXRay（<code>adb forward tcp:18080 tcp:18080</code>）並行零衝突。",
    ],
    flutterHeading: "2. Flutter（3.22+）",
    flutterLead:
      "確認 Kotlin 為 <code>2.0.21+</code>，並將 <code>profile</code> 與 <code>release</code> 皆指向 <code>droidxray-noop</code>，確保 <code>flutter run --profile</code> 零干擾：",
    flutterBridgeLead:
      "<code>sqflite</code>、<code>drift</code>（<code>app_flutter/</code>）、<code>FlutterSharedPreferences</code>、<code>mmkv</code>、<code>path_provider</code>、實機畫面、<strong>Flutter 語意樹（<code>ui_dump_hierarchy</code>）</strong>、行程內 <code>ui_perform_action</code> 與 Dart 日誌皆開箱即用；可選擇透過 <code>MethodChannel</code> 橋接 Riverpod/Bloc/Dio 狀態：",
    kmpHeading: "3. Kotlin Multiplatform（KMP 與 Compose Multiplatform）",
    kmpLead:
      "KMP 與 Compose Multiplatform 原生支援 Kotlin 2.0+、<code>AndroidComposeView</code>、Room KMP、SQLDelight 與 Ktor <code>OkHttp</code>：",
    capHeading: "4. Capacitor 與混合 WebView",
    capLead:
      "Capacitor Android 專案甚至無需引入 Kotlin 外掛——在 <code>android/app/build.gradle</code> 加入兩行 Groovy 依賴，即可檢視 <code>@capacitor/preferences</code>、<code>@capacitor-community/sqlite</code>、<code>@capacitor/filesystem</code>、WebView 畫面與 Chromium 主控台錯誤。",
    connectHeading: "5. 連線瀏覽器與 AI 程式工具",
  },
  benchmarks: {
    title: "實測體積、延遲與 Release 零殘留基準 — DroidXRay",
    description:
      "DroidXRay v0.1.3 實測建置產物大小（116,443 B 壓縮 Web UI、+392 B / 0 B Release DEX）、CI 強制門檻、執行階段 SLO 與本機重現指令。",
    ogImageAlt:
      "DroidXRay v0.1.3 實測體積與效能基準：113.7 KiB Web 工作台、+392 B / 0 B Release DEX 與 CI 門檻",
    breadcrumb: "效能與體積基準",
    aboutTopics: [
      "DroidXRay v0.1.3 產物體積實測",
      "Android R8 Release 零殘留驗證",
      "單檔 Web 除錯台 Gzip 預算",
      "Android 主執行緒啟動延遲 SLO",
      "MCP 回應 32 KB 截斷護欄",
    ],
    h1: "實測體積、延遲與 Release 零殘留基準",
    lead: "本頁嚴格區分 <strong>v0.1.3 建置產物直接實測數據</strong> 與 <strong>CI 強制 Gradle 體積門檻及架構 SLO</strong>，每項數字均可於本機一鍵重現驗證。",
    measuredHeading: "1. 實測產物大小（v0.1.3 工作區建置）",
    measuredCols: ["建置產物", "實測大小", "硬性上限", "餘量與依賴概況"],
    measuredRows: [
      [
        "<code>web-console/dist/index.html.gz</code>（AAR <code>assets/droidxray/index.html.gzip</code>）",
        "<strong>116,443 B</strong>（113.71 KiB）",
        "&le; 184,320 B（180 KiB）",
        '<span class="pill">餘量 67,877 B</span>（佔預算 63.2%，已驗證 gzip 魔數 <code>1f 8b</code>）',
      ],
      [
        "<code>web-console/dist/index.html</code>（未壓縮單檔 HTML）",
        "<strong>399,185 B</strong>（389.83 KiB）",
        "單檔零外部請求",
        "零外部 CDN 請求；內嵌 7 分頁、8 語言與明暗雙主題",
      ],
      [
        "<code>tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs</code>",
        "<strong>23,266 B</strong>（22.72 KiB）",
        "零執行階段 npm 依賴",
        '<span class="pill">0 執行依賴</span>（僅用 <code>node:*</code> 內建模組，Node &ge; 22.12.0）',
      ],
      [
        "<code>io.github.xuehua-s:droidxray:0.1.3</code> Debug AAR",
        "<strong>353,370 B</strong>（345.1 KiB）",
        "&le; 358,400 B（350 KiB）",
        "僅依賴 <code>kotlin-stdlib</code> 與 <code>startup-runtime</code>；選用 SDK 皆為 <code>compileOnly</code>",
      ],
      [
        "<code>io.github.xuehua-s:droidxray-noop:0.1.3</code> Release AAR",
        "<strong>8,345 B</strong>（8.1 KiB）",
        "零殘留驗證門檻",
        "R8 裁剪後 <code>:sample-app</code> 實測 <code>+392 B</code>，<code>:sample-barebone</code> 為 <code>0 B</code>",
      ],
    ],
    ciHeading: "2. CI 強制體積門檻與 Release 零殘留稽核",
    ciLead:
      "每次 PR 與發版均針對開啟 R8 的 <code>:sample-app</code> 與 <code>:sample-barebone</code> 執行 <code>VerifyReleaseZeroFootprintTask</code>、<code>VerifyWebConsoleSizeTask</code>、<code>VerifyNoopApiParityTask</code> 與 <code>VerifyMavenPomPurityTask</code>：",
    ciCols: ["不變條件", "CI 強制門檻", "執行稽核任務"],
    ciRows: [
      [
        "<strong>Release APK DEX 增量</strong>（整合版對比基準版）",
        "<strong>&lt; 2,048 B</strong>（實測 +392 B / 0 B）",
        "<code>VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES</code>",
      ],
      [
        "<strong>Release 內部類別外洩</strong>",
        "<strong>0 個類別</strong>（<code>io.droidxray.internal.*</code>）",
        "<code>dexdump</code> 與 R8 <code>mapping.txt</code> 稽核",
      ],
      [
        "<strong>Release 清單純淨度</strong>",
        "<strong>0 Provider · 0 新增 INTERNET 權限</strong>",
        "<code>aapt2</code> 檢查 <code>:sample-barebone</code> 合併清單",
      ],
      [
        "<strong>Debug 與 Release AAR 總體積</strong>",
        "<strong>&le; 358,400 B</strong>（&le; 350 KiB）",
        "<code>VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES</code>",
      ],
      [
        "<strong>內嵌 Web 除錯台 Gzip 體積</strong>",
        "<strong>&le; 184,320 B</strong>（&le; 180 KiB）",
        "<code>VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES</code>",
      ],
      [
        "<strong>雙套件二進位公共 API 一致性</strong>",
        "<strong>100% 位元組級一致</strong>",
        "<code>./gradlew verifyNoopApiParity</code>（Binary Compatibility Validator）",
      ],
    ],
    sloHeading: "3. 執行階段延遲、記憶體與上下文護欄 SLO",
    sloLead:
      "定義於 <code>docs/01-PRD-and-Scope.md</code>、<code>docs/04-Technical-Architecture.md</code> 與 <code>docs/07-Golden-Verification.md</code>：",
    sloCols: ["執行維度", "硬上限 / 目標 SLO", "架構保障機制"],
    sloRows: [
      [
        "<strong>冷啟動主執行緒耗時</strong>",
        "<strong>&lt; 3 ms</strong>",
        "<code>DroidXRayInitializer</code> 於首幀結束後非同步分派至背景執行緒池",
      ],
      [
        "<strong>UI 層級主執行緒快照耗時</strong>",
        "目標 <strong>&lt; 8 ms</strong> / 硬逾時 <strong>1,500 ms</strong>",
        "主執行緒僅擷取精簡 View + Compose 快照，JSON 序列化全程於背景執行",
      ],
      [
        "<strong>網路環狀緩衝記憶體上限</strong>",
        "<strong>200 筆記錄</strong> &amp; <strong>4 MB</strong> 上限",
        "單筆內文 <code>256 KB</code> 上限；二進位媒體與 SSE 零拷貝略過",
      ],
      [
        "<strong>壓力測試穩態堆積成長</strong>",
        "<strong>&le; 8 MB</strong>",
        "50 並發 200 KB HTTP 串流 + 25 QPS 探針持續 30 秒壓測約束",
      ],
      [
        "<strong>當機快照同步寫入耗時</strong>",
        "<strong>&lt; 5 ms</strong> 同步寫入",
        "寫入致命堆疊、最後 20 筆單 PID 日誌與 12 筆失敗請求後交回原處理器",
      ],
      [
        "<strong>單次 MCP 工具回應上限</strong>",
        "<strong>&le; 32,768 UTF-8 位元組</strong>（32 KB）",
        "<code>McpOutputGuard</code> 結構化截斷並附帶 <code>truncated: true</code> 與分頁游標",
      ],
    ],
    reproHeading: "4. 本機重現所有實測數據",
    reproLead:
      "環境需求：<code>JDK 21</code>、<code>Android SDK 35</code>、<code>Node.js &gt;= 22.12.0</code> 與 <code>pnpm 10+</code>：",
  },
};
