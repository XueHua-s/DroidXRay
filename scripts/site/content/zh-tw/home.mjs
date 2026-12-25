export const HOME = {
  ui: {
    siteDesc:
      "一行依賴嵌入 Android Debug 行程的開源執行階段，內建 15 個 MCP 工具與 113 KB 單檔瀏覽器除錯台，Release 正式版零殘留。",
    appAltName: "Android 行程內 MCP 伺服器與本機瀏覽器除錯台",
    appSubCategory: "Android 除錯與 MCP 開發工具",
    browserReq: "現代桌面瀏覽器（Chrome、Safari、Edge 或 Firefox）",
    llmsFullTitle: "供 AI 代理讀取的完整純文字技術文件",
    primaryNavLabel: "主導覽",
    breadcrumbLabel: "麵包屑導覽",
    languageLabel: "切換語言",
    languagesFooterLabel: "多語言版本",
    nav: {
      overview: "總覽",
      liveDemo: "線上沙盒",
      alternatives: "工具比較",
      aiAgents: "AI 代理",
      crossPlatform: "跨平台指南",
      benchmarks: "效能與體積",
    },
    starCta: "前往 GitHub 給星",
    tryDemoCta: "免接實機線上體驗",
    quickInstallCta: "30 秒快速整合",
    copyLabel: "複製",
    copiedLabel: "已複製",
    closeLabel: "關閉",
    modalTitle: "30 秒快速整合 DroidXRay",
    modalSub: "在 Android 專案加入 2 行 Gradle 依賴，即可用瀏覽器或 AI 程式助手透視執行中的 App。",
    modalSteps: [
      "1. 加入 Gradle 依賴（app/build.gradle.kts）",
      "2. 連線 Claude Code、Cursor 或直連 MCP Streamable HTTP",
      "3. 選用：安裝官方 droidxray-debug Agent Skill",
      "4. 開啟內建桌面瀏覽器除錯台",
    ],
    footerMeta: "DroidXRay v0.1.3 · Apache-2.0 授權 · MCP 識別碼",
    datasetName: "DroidXRay 線上互動沙盒情境目錄",
    datasetDesc:
      "包含 4 個高頻 Android 除錯情境（登入 401 即時 Mock、Room 資料庫修復、Compose 版面透視、當機現場還原）與 AI 提示詞的機器可讀目錄。",
    helpLabels: [
      "精簡 AI 文件索引（llms.txt）",
      "完整純文字技術參考（llms-full.txt）",
      "MCP Registry 清單（server.json）",
    ],
  },
  scenarios: [
    {
      id: "login-401",
      label: "登入 401 即時 Mock",
      hint: "OkHttp + MMKV",
    },
    {
      id: "room-dirty-data",
      label: "Room/SQLite 異常資料修復",
      hint: "表格內嵌編輯",
    },
    {
      id: "compose-inspector",
      label: "Compose UI 透視",
      hint: "實機畫面 + 節點邊框",
    },
    {
      id: "crash-forensics",
      label: "當機現場取證",
      hint: "堆疊 + 失敗請求回溯",
    },
  ],
  overview: {
    title: "DroidXRay — Android 行程內 MCP 伺服器與本機瀏覽器除錯台",
    description:
      "一行 debugImplementation 嵌入 Android 執行階段的開源除錯工具：內建 15 個 MCP 工具與 113 KB 瀏覽器除錯台，支援 OkHttp 即時 Mock、Room/SQLite/SQLCipher、DataStore/MMKV 與 View/Compose/Flutter 語意透視及互動，Release 增量 < 2 KB。",
    ogImageAlt: "DroidXRay 總覽：15 個 Android 行程內 MCP 工具與內建桌面瀏覽器除錯工作台",
    keywords:
      "Android MCP 伺服器, Android 瀏覽器除錯台, OkHttp 即時 Mock, Room SQLite 檢視器, SQLCipher 資料庫除錯, DataStore MMKV 編輯器, Jetpack Compose Flutter 語意檢查器, Claude Code Android 除錯, Cursor Android 除錯",
    featureList: [
      "內建 15 個 MCP Streamable HTTP 工具（含行程內 ui_perform_action），直連 Claude Code、Cursor、Windsurf、Codex 與 Claude Desktop",
      "113.7 KiB 單檔桌面瀏覽器除錯台，免安裝桌面軟體，全面取代 Android-Debug-Database、Stetho、Chucker 與 Flipper",
      "攔截 OkHttp 完整請求/回應內容並注入狀態碼、回應體與延遲即時 Mock，免重新編譯",
      "自動偵測（涵蓋 databases/、files/ 與 app_flutter/）並線上編輯 Room、SQLite 與 SQLCipher 資料庫，支援一鍵匯出 .db 檔案",
      "統一搜尋並即時修改 SharedPreferences、Jetpack DataStore 與騰訊 MMKV 鍵值儲存",
      "PixelCopy 即時實機畫面疊加 View、Jetpack Compose 與 Flutter 語意樹，支援行程內互動並持久化保存當機前快照",
    ],
    eyebrow: "MCP Streamable HTTP · 內建桌面瀏覽器除錯台 · Apache-2.0",
    h1: "Android 行程內 MCP 伺服器與本機瀏覽器除錯台",
    lead: "不論是直接用<strong>桌面瀏覽器</strong>取代傳統資料庫與抓包工具，或是讓 <strong>Claude Code、Cursor、Windsurf、Codex</strong> 透過 MCP 透視執行中的 Android Debug 行程：DroidXRay 皆可免 Root 檢視 OkHttp <code>401/500</code> 內容並免編譯注入 Mock、編輯 Room/SQLite/SQLCipher 與 <code>SharedPreferences</code>/DataStore/MMKV、檢視並操作 <code>View</code> + Compose + Flutter 語意樹，且 Release 增量 <code>&lt; 2 KB</code>。",
    bookmarkMicro:
      "手邊沒接 Android 手機？點上方按鈕 3 秒免實機體驗線上沙盒，或先到 GitHub 點 Star 收藏備用。",
    stats: [
      {
        value: "15 個工具 · 7 大分頁",
        label: "單一連接埠同時提供 /mcp 與瀏覽器視覺化工作台",
      },
      {
        value: "113.7 KiB",
        label: "實測單檔 Gzip 前端體積（預算上限 <= 180 KiB）",
      },
      {
        value: "< 2 KB DEX",
        label: "CI 驗證 Release 增量（+392 B / 0 B，零內部類別殘留）",
      },
      {
        value: "API 23+ · Kotlin 2.0+",
        label: "零第三方 HTTP、JSON 或 C++/NDK 傳遞依賴",
      },
    ],
    demoAlt:
      "DroidXRay 互動式瀏覽器除錯台預覽：展示 OkHttp 401 即時 Mock、Room SQLite 編輯、MMKV 鍵值修改與 Compose 版面透視",
    demoCaption: "點擊預覽圖或下方情境標籤，免設定立即開啟免實機線上互動沙盒。",
    goalsHeading: "你的目標 → 從哪開始",
    goalsLead:
      "無論你是完全不用 MCP 的傳統 Android 開發者，或是深度結合 AI 程式代理的團隊，都能立即上手。",
    goalsCols: ["你的目標", "建議起點"],
    goalsRows: [
      [
        "<strong>不用 AI / MCP，只想在瀏覽器取代 Android-Debug-Database、Stetho、Chucker 與 Flipper</strong>",
        "加入 2 行 Gradle 依賴，執行 <code>adb forward tcp:18080 tcp:18080</code>，開啟 <code>http://localhost:18080</code> 即可檢視資料庫、MMKV/DataStore、網路 Mock、檔案、畫面與日誌。",
      ],
      [
        "<strong>讓 Claude Code、Cursor、Windsurf 或 Codex 直接讀取實機狀態並定位修復 Bug</strong>",
        "設定 <code>droidxray-mcp-bridge</code>（自動埠號轉發 + 當機自動重連）並安裝 <code>npx skills add XueHua-s/DroidXRay</code>，詳見 AI 代理指南。",
      ],
      [
        "<strong>除錯 React Native、Expo、Flutter、KMP 或 Capacitor 的 Android 版本</strong>",
        "在 <code>android/</code> 模組加入 DroidXRay，自動探索 AsyncStorage/<code>expo-sqlite</code>/<code>sqflite</code>/<code>drift</code>/SQLDelight，檢視 Flutter 語意樹並執行 <code>ui_perform_action</code>，同時編輯 MMKV 與 RN <code>OkHttpClientProvider</code> 請求。",
      ],
      [
        "<strong>手邊沒有測試機，想在 3 秒內體驗全部 7 個面板與 MCP 工具</strong>",
        "開啟免實機<strong>線上沙盒</strong>，直接操作登入 401 Mock、Room 髒資料修復、Compose 檢查與當機取證 4 大情境。",
      ],
      [
        "<strong>導入正式倉庫前驗證 Release 零外洩與 R8 裁剪數據</strong>",
        "檢視效能與體積基準頁中的 v0.1.3 實測位元組數（<code>+392 B</code> / <code>0 B</code> Release DEX、<code>345 KB</code> Debug AAR）與本機重現指令。",
      ],
    ],
    quickHeading: "30 秒快速上手",
    quickLead:
      "支援 Android 6.0+（<code>API 23+</code>）與 Kotlin <code>2.0+</code>。透過 AndroidX <code>App Startup</code> 於首幀後非同步自動啟動於 <code>127.0.0.1:18080</code>（衝突時自動順延 <code>18081..18099</code>）。",
    quickSteps: [
      {
        title: "1. 加入 2 行 Gradle 依賴與選用 OkHttp 攔截器",
        body: "Debug 使用 <code>droidxray</code>，Release 使用二進位 API 100% 一致的空殼 <code>droidxray-noop</code>，正式環境零負擔。",
        snippetKey: "gradle",
      },
      {
        title: "2. 連線 Claude Code、Cursor、Windsurf 或 Codex（選用）",
        body: "<code>droidxray-mcp-bridge@0.1.3</code>（零 npm 依賴，Node &gt;= 22.12.0）自動維護 <code>adb forward</code>，並在 App 當機重啟後自動恢復 MCP 工作階段。",
        snippetKey: "mcpQuick",
      },
      {
        title: "3. 在任意桌面瀏覽器開啟內建除錯台",
        body: "不需任何 AI 工具也能獨立使用，在 Chrome、Safari、Edge 或 Firefox 中直覺排查網路、資料庫、鍵值、檔案與 UI。",
        snippetKey: "browser",
      },
    ],
    capHeading: "15 個內建 MCP 工具與 7 大瀏覽器分頁",
    capLead:
      "瀏覽器除錯台與 AI 程式助手共用同一套行程內探針狀態，亦可透過 <code>DroidXRay.registerCustomTool(...)</code> 註冊專案專屬工具。",
    capCols: ["領域", "瀏覽器工作台分頁（localhost:18080）", "內建 MCP 工具（POST /mcp）"],
    capRows: [
      [
        "<strong>總覽與自訂工具</strong>",
        "PID、前景 Activity、記憶體量表、探針狀態與自訂工具執行器",
        "<code>app_get_overview</code> + <code>registerCustomTool</code>",
      ],
      [
        "<strong>網路攔截與即時 Mock</strong>",
        "SSE 即時瀑布流、JSON 樹檢視、狀態碼/回應體/延遲即時覆寫規則",
        "<code>network_list_recent</code>, <code>network_get_detail</code>, <code>network_upsert_mock_rule</code>, <code>network_remove_mock_rules</code>",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "自動探索（<code>databases/</code>、<code>files/</code>、<code>app_flutter/</code>）、DDL 結構檢視、SQL 主控台、表格內嵌編輯與一鍵匯出 <code>.db</code>",
        "<code>db_inspect_schema</code>, <code>db_execute_query</code>, <code>db_execute_mutation</code>",
      ],
      [
        "<strong>鍵值儲存</strong>",
        "統一搜尋與即時編輯 SharedPreferences、Jetpack DataStore 與騰訊 MMKV",
        "<code>kv_list_stores_and_keys</code>, <code>kv_mutate_entry</code>",
      ],
      [
        "<strong>沙盒檔案</strong>",
        "瀏覽 <code>filesDir</code>/<code>cacheDir</code>、預覽、下載與 32 MB 拖放上傳",
        "<code>fs_list_or_read</code>, <code>fs_write_or_delete</code>",
      ],
      [
        "<strong>實機畫面、UI 層級與互動</strong>",
        "PixelCopy 即時 WebP 畫面疊加 View、Compose 與 Flutter 語意樹，支援行程內互動",
        "<code>ui_dump_hierarchy</code>, <code>ui_perform_action</code>",
      ],
      [
        "<strong>應用日誌與當機取證</strong>",
        "單一 PID 日誌加上持久化致命堆疊與最後 12 筆失敗請求",
        "<code>logs_query_recent</code>（<code>includeLastCrash = true</code>）",
      ],
    ],
    cmpHeading: "核心能力比較總覽",
    cmpLead:
      "既是 Android-Debug-Database 與 Stetho 的零安裝現代接班人，也是專為 AI 代理設計的行程內 MCP 伺服器。",
    cmpCols: [
      "比較項目",
      "DroidXRay v0.1.3",
      "Android-Debug-DB / Stetho / Flipper",
      "外部 ADB MCP",
    ],
    cmpRows: [
      [
        "<strong>瀏覽器除錯台</strong>",
        "內建 113.7 KiB 單檔介面（零桌面安裝、8 種語言）",
        "多年停更封存，或需龐大 Electron 軟體與 C++ 依賴",
        "僅 CLI / AI 對話，無視覺化資料庫與網路面板",
      ],
      [
        "<strong>AI MCP 與免編譯 Mock</strong>",
        "15 個行程內工具（含 UI 互動）+ OkHttp 即時 Mock",
        "無 MCP 支援；網路僅能檢視無法即時覆寫",
        "僅能外部跨應用截圖與點擊，看不到 HTTP 內容也無法 Mock",
      ],
      [
        "<strong>Room、SQLCipher 與 MMKV</strong>",
        "自動支援 Room/SQLite + SQLCipher + DataStore + MMKV",
        "僅支援未加密 SQLite 與 SharedPreferences",
        "需 Root 或脆弱的外部 shell 指令",
      ],
      [
        "<strong>Release APK 影響</strong>",
        "R8 後實測 +392 B / 0 B DEX（droidxray-noop）",
        "附帶 SoLoader/C++ 原生庫或舊版依賴",
        "零 APK 位元組（可與 DroidXRay 互補並用）",
      ],
    ],
    cmpLinkText: "閱讀完整 7 款工具橫向比較與客觀選型指南 →",
    safetyHeading: "正式環境安全、隔離與體積保證",
    safetyCards: [
      {
        title: "正式環境絕對零殘留",
        body: "<code>droidxray-noop:0.1.3</code> 與正式版公共 Kotlin API 100% 位元組級一致，零 Socket、零執行緒、零反射、零清單權限；CI 強制驗證 R8 後 Release DEX 增量 <code>&lt; 2 KB</code>。",
      },
      {
        title: "零第三方傳遞依賴衝突",
        body: "執行階段僅依賴 <code>kotlin-stdlib</code> 與 <code>androidx.startup:startup-runtime</code>；內建 HTTP/SSE 採用原生 <code>ServerSocket</code> 與 <code>org.json</code>，選用探針皆採 <code>compileOnly</code> 隔離。",
      },
      {
        title: "本機迴路安全與敏感遮罩",
        body: "預設僅綁定 <code>127.0.0.1</code> 並強制驗證 <code>Host</code>/<code>Origin</code> 阻擋 DNS Rebinding（<code>403</code>）；區網模式須顯式啟用並核對 128 位元隨機 Bearer Token，憑證寫入前自動遮罩。",
      },
      {
        title: "AI 上下文與主執行緒護欄",
        body: "首幀後非同步啟動（<code>&lt; 3 ms</code> SLO）、網路環狀緩衝 <code>4 MB</code> 上限、單次 MCP 回應 <code>&lt;= 32 KB</code> 結構化截斷並附分頁游標，兼顧效能與上下文配額。",
      },
    ],
    guidesHeading: "專題文件與實戰指南",
    guidesCards: [
      {
        kind: "alternatives",
        title: "工具橫向比較與選型指南 →",
        body: "客觀比較 DroidXRay 與 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 及外部 ADB MCP。",
      },
      {
        kind: "ai-agents",
        title: "AI 程式代理設定與除錯劇本 →",
        body: "Claude Code、Cursor、Windsurf、Codex 與 Claude Desktop 設定範例、Agent Skill 與實戰劇本。",
      },
      {
        kind: "cross-platform",
        title: "跨平台 Android 除錯指南 →",
        body: "React Native、Expo、Flutter、Kotlin Multiplatform（KMP/CMP）與 Capacitor 能力矩陣與整合配方。",
      },
      {
        kind: "benchmarks",
        title: "實測體積、延遲與 CI 基準 →",
        body: "公開 v0.1.3 實測位元組數、Release 零殘留自動化斷言、執行階段 SLO 與本機重現指令。",
      },
    ],
    machineCallout:
      '<strong>供 AI 代理與 RAG 管線使用的機器可讀文件：</strong><a href="/llms.txt"><code>llms.txt</code></a> · <a href="/llms-full.txt"><code>llms-full.txt</code></a> · <a href="/server.json"><code>server.json</code></a> · <a href="/demo/catalog.json"><code>/demo/catalog.json</code></a>。',
    faqHeading: "常見問題解答",
    faq: [
      {
        q: "不使用 Claude Code 或 MCP，可以單純當成瀏覽器除錯工具嗎？",
        a: "完全可以。DroidXRay 免安裝桌面軟體，是 Android-Debug-Database、Stetho、Chucker 與 Flipper 的現代瀏覽器替代方案。加入兩行 Gradle 依賴並執行 adb forward tcp:18080 tcp:18080，開啟 http://localhost:18080 即可檢視 OkHttp 與 Mock、Room/SQLite/SQLCipher、SP/DataStore/MMKV、沙盒檔案、實機畫面與日誌。",
      },
      {
        q: "DroidXRay 與外部 adb MCP 伺服器有何不同？",
        a: "外部 adb MCP 是在 App 外部依賴截圖、uiautomator XML 與混雜的全機 Logcat 推測問題；DroidXRay 執行於 Android Debug 行程內，讓 AI 直接讀取 OkHttp 401/500 JSON 內容、免編譯注入即時 Mock、查詢修改 Room/SQLite/SQLCipher（自動涵蓋 databases/、files/ 與 app_flutter/）與 DataStore/MMKV、讀取 View + Compose + Flutter 語意樹、在行程內執行點擊/滑動/輸入（ui_perform_action）並還原當機快照。",
      },
      {
        q: "加入 DroidXRay 會增加 Release APK 體積或造成依賴衝突嗎？",
        a: "不會。Release 建置引入 io.github.xuehua-s:droidxray-noop:0.1.3，API 與 Debug 版完全一致但零網路、零執行緒、零反射與零權限，經 R8 裁剪後在 sample-app 僅增加 +392 B、sample-barebone 為 0 B。Debug AAR 僅依賴 kotlin-stdlib 與 startup-runtime，可選整合全部採 compileOnly 隔離。",
      },
      {
        q: "DroidXRay 支援 React Native、Expo、Flutter、KMP 與 Capacitor 嗎？",
        a: "支援。跨平台 Android App 皆執行於標準 Android 行程，因此 AsyncStorage（RKStorage）、files/SQLite/ 的 expo-sqlite、sqflite、app_flutter/ 的 drift、SQLDelight、SharedPreferences/MMKV、沙盒檔案、日誌、Flutter 語意樹（ui_dump_hierarchy）與行程內 ui_perform_action 皆開箱即用；React Native 加 4 行 OkHttpClientProvider 即可攔截與 Mock JS fetch/axios 請求，KMP 只需 1 行 Ktor OkHttp 攔截器。",
      },
      {
        q: "DroidXRay 如何確保本機與區網除錯安全？",
        a: "預設嚴格僅綁定 127.0.0.1 並驗證 Host 與 Origin 阻擋瀏覽器 DNS Rebinding 攻擊（回傳 403）。區網模式須顯式設定 allowLanAccess = true 並驗證 128 位元隨機 Bearer Token，敏感 Authorization 與 Cookie 標頭在寫入儲存前即自動遮罩。",
      },
    ],
  },
};
