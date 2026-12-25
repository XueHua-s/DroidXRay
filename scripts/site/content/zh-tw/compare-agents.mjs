export const COMPARE_AGENTS = {
  alternatives: {
    title:
      "DroidXRay 比較 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 與 ADB MCP",
    description:
      "客觀比較 DroidXRay 與 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 及外部 ADB MCP，涵蓋 MCP 支援、OkHttp 即時 Mock、Room/MMKV/DataStore 與 Release DEX 體積。",
    ogImageAlt:
      "DroidXRay 與 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 及 ADB MCP 能力比較矩陣",
    breadcrumb: "工具比較與選型",
    aboutTopics: [
      "Android 除錯工具比較",
      "Android-Debug-Database 現代替代方案",
      "Flipper 與 Stetho 取代工具",
      "OkHttp 即時 API Mock",
      "Android 行程內 MCP 伺服器",
    ],
    h1: "DroidXRay 比較 Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor 與外部 ADB MCP",
    lead: "不同 Android 除錯工具各自專精於不同場景：手機端 QA 浮窗、桌面 IDE 檢查器、外部自動化點擊與行程內 AI/瀏覽器透視。以下提供客觀矩陣與選型建議。",
    matrixHeading: "核心能力橫向比較矩陣",
    matrixCols: [
      "能力項目",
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
        "<strong>AI MCP 伺服器</strong>",
        '<span class="pill">15 個行程內工具</span>（含 <code>ui_perform_action</code>）+ 自動 adb 轉發與當機重連',
        "僅限外部跨應用點擊、截圖與 Logcat",
        "無內建 MCP",
        "無",
        "無",
        "無",
        "無",
      ],
      [
        "<strong>網路攔截與即時 Mock</strong>",
        "完整 OkHttp 內容 + <strong>免編譯狀態/回應體/延遲 Mock</strong>",
        "無法檢視行程內 HTTP 呼叫",
        "手機端 OkHttp 攔截",
        "無",
        "手機端攔截（僅檢視）",
        "桌面外掛（僅檢視）",
        "Chrome DevTools（已封存）",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "自動偵測（<code>databases/</code>、<code>files/</code>、<code>app_flutter/</code>）+ SQLCipher + 內嵌編輯 + 一鍵匯出 <code>.db</code>",
        "需 Root 或脆弱 shell 管線",
        "手機端資料庫檢查",
        "僅未加密 SQLite（停更 6 年+）",
        "無",
        "桌面資料庫外掛",
        "DevTools 未加密 SQLite",
      ],
      [
        "<strong>鍵值儲存</strong>",
        "SharedPreferences + Jetpack DataStore + <strong>騰訊 MMKV</strong>",
        "無",
        "SP / DataStore",
        "僅 SharedPreferences",
        "無",
        "SharedPreferences 外掛",
        "僅 SharedPreferences",
      ],
      [
        "<strong>實機畫面、UI 樹與互動</strong>",
        "WebP 即時畫面 + 融合 View、<strong>Compose 與 Flutter</strong> 語意樹 + <code>ui_perform_action</code>",
        "慢速 uiautomator XML，缺少 Compose/Flutter 標籤",
        "手機端 Compose 浮窗",
        "無",
        "無",
        "版面外掛（RN 已停用）",
        "僅舊版 View 樹",
      ],
      [
        "<strong>當機後線索保存</strong>",
        "保存致命堆疊、20 筆單 PID 日誌與 12 筆失敗請求",
        "淹沒在全機 Logcat 雜訊中",
        "手機端當機檢視器",
        "無",
        "例外通知歷史",
        "行程當機即中斷",
        "行程當機即中斷",
      ],
      [
        "<strong>介面與桌面需求</strong>",
        "<strong>113.7 KiB 瀏覽器工作台</strong>（零安裝、8 種語言）",
        "僅 CLI / AI 宿主",
        "手機螢幕浮窗 UI",
        "過時瀏覽器介面",
        "手機通知 + 獨立 Activity",
        "龐大 Electron 桌面程式",
        "舊版 chrome://inspect",
      ],
      [
        "<strong>依賴與 Release 影響</strong>",
        "僅 kotlin-stdlib + startup-runtime；<strong>Release &lt; 2 KB</strong>",
        "零 App 依賴",
        "Debug 含 Compose UI 依賴；具 no-op",
        "僅 Debug AAR",
        "Debug 含 Room 與 UI 依賴；具 no-op",
        "SoLoader / C++ 原生依賴",
        "已於 2021 年封存",
      ],
    ],
    decisionHeading: "如何挑選適合的工具（誠實選型指南）",
    decisionCards: [
      {
        title: "選擇 DroidXRay，當你希望…",
        items: [
          "以免安裝的 113 KB 現代桌面瀏覽器工作台取代 Android-Debug-Database、Stetho 與 Flipper。",
          "讓 Claude Code、Cursor、Windsurf 或 Codex 直接檢視真實 401/500 內容、Room/SQLCipher 資料、MMKV/DataStore 與 Compose 語意。",
          "免重新編譯注入 OkHttp 即時 Mock，並享有零依賴衝突與 CI 驗證的 < 2 KB Release DEX。",
        ],
      },
      {
        title: "搭配外部 ADB MCP，當你需要…",
        items: [
          "操作宿主視窗之外的系統權限彈窗、系統設定、通知列或跨 App 安裝測試。",
          "最佳組合：App 內部使用 DroidXRay 行程內探針與 ui_perform_action，跨應用或系統層操作再搭配外部 ADB。",
        ],
      },
      {
        title: "選擇 Chucker 或 WormaCeptor，當你希望…",
        items: [
          "Chucker：QA 或 PM 在未連接電腦的情況下測試 Debug 版，透過手機通知快速分享 HTTP 記錄。",
          "WormaCeptor：你偏好直接在手機畫面內使用 Jetpack Compose 浮窗，而非桌面瀏覽器工作台或 MCP。",
        ],
      },
      {
        title: "為何團隊從 Android-Debug-Database、Stetho 與 Flipper 遷移",
        items: [
          "Android-Debug-Database 與 Stetho 多年未維護，缺乏 DataStore、MMKV、Compose 語意、SQLCipher、即時 Mock 與 MCP。",
          "Flipper 需維護獨立 Electron 桌面程式與 C++/SoLoader 原生庫，常與現代 Android 與 React Native 建置衝突。",
        ],
      },
    ],
    faqHeading: "工具比較常見問題",
    faq: [
      {
        q: "Android-Debug-Database 與 Stetho 最好的現代替代品是什麼？",
        a: "DroidXRay 是 Android-Debug-Database（停更 6 年以上）與 Stetho（已封存）的直接現代繼任者。它於 http://localhost:18080 提供 113 KB 桌面瀏覽器工作台，支援 Room/SQLite、SQLCipher、一鍵匯出 .db、SharedPreferences、Jetpack DataStore、騰訊 MMKV、OkHttp 即時 Mock、沙盒檔案、View/Compose/Flutter 語意樹與 15 個 MCP 工具，且 Release DEX 增量 < 2 KB。",
      },
      {
        q: "應該用 DroidXRay 取代 Flipper 或 Chucker 嗎？",
        a: "如果你重視 AI 程式代理 MCP 整合、免編譯 OkHttp 即時 Mock、統一 Room/DataStore/MMKV 檢查以及零 Electron/C++ 依賴的瀏覽器工作台，建議選擇 DroidXRay。若 QA 需要在無電腦環境下於手機通知檢視抓包，可保留 Chucker。",
      },
      {
        q: "DroidXRay 與 WormaCeptor、外部 ADB MCP 有何差異？",
        a: "WormaCeptor 專注於手機端 Jetpack Compose 除錯浮窗；DroidXRay 提供零 UI/SQLite 傳遞依賴的桌面瀏覽器工作台與 15 個 MCP 工具，內建即時 Mock、騰訊 MMKV、SQLCipher、Flutter 語意樹與行程內 ui_perform_action。外部 ADB MCP 適合系統權限視窗與跨 App 操作，與 DroidXRay 相輔相成。",
      },
    ],
    ctaCallout: "手邊沒接手機？立即體驗線上互動沙盒，或前往 AI 代理設定指南。",
  },
  aiAgents: {
    title: "用 Claude Code、Cursor、Windsurf、Codex 與 Claude Desktop 除錯 Android — DroidXRay",
    description:
      "透過 MCP 將 Claude Code、Cursor、Windsurf、OpenAI Codex 與 Claude Desktop 連接至 DroidXRay，包含 droidxray-mcp-bridge 設定、droidxray-debug Agent Skill 與實戰劇本。",
    ogImageAlt:
      "DroidXRay AI 代理指南：Claude Code、Cursor、Windsurf、Codex 與 Claude Desktop MCP 整合設定",
    breadcrumb: "AI 代理指南",
    aboutTopics: [
      "Claude Code Android MCP 設定",
      "Cursor Android 行程內除錯",
      "droidxray-mcp-bridge 橋接設定",
      "OkHttp 401 即時 Mock 劇本",
      "Android 當機現場取證回放",
    ],
    howToName:
      "使用 Claude Code、Cursor、Windsurf、Codex 與 Claude Desktop 除錯執行中的 Android App",
    howToSteps: [
      {
        name: "在 Android Debug 建置中加入 DroidXRay",
        text: '於 app/build.gradle.kts 加入 debugImplementation("io.github.xuehua-s:droidxray:0.1.3") 與 releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")，並於 OkHttpClient.Builder 掛載 DroidXRayOkHttp.interceptor()。',
        hash: "#client-setup",
      },
      {
        name: "於 AI 程式宿主註冊 droidxray-mcp-bridge",
        text: "在 Claude Code 執行 claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp，或於 Cursor/Windsurf/Claude Desktop 的 mcp.json 與 Codex 的 ~/.codex/config.toml 加入設定。",
        hash: "#client-setup",
      },
      {
        name: "安裝官方 droidxray-debug Agent Skill",
        text: "執行 npx skills add XueHua-s/DroidXRay 安裝官方技能，讓代理自動從 app_get_overview 開始並遵守 SQL 安全與 Mock 清理紀律。",
        hash: "#agent-skill",
      },
      {
        name: "透視即時狀態並免編譯注入 Mock 驗證修復",
        text: "搭配 network_list_recent(onlyErrors=true)、network_get_detail、kv_list_stores_and_keys、db_execute_query、network_upsert_mock_rule 與 logs_query_recent(includeLastCrash=true) 快速定位與驗證。",
        hash: "#playbooks",
      },
    ],
    h1: "用 Claude Code、Cursor、Windsurf、OpenAI Codex 與 Claude Desktop 除錯 Android",
    lead: "透過 <code>droidxray-mcp-bridge@0.1.3</code>（<code>Node.js &gt;= 22.12.0</code>，零執行階段 npm 依賴）將 AI 程式助手直連 DroidXRay 內建 MCP Streamable HTTP 伺服器（<code>http://127.0.0.1:18080/mcp</code>），自動處理 <code>adb forward</code> 並於 App 當機或重裝後自動重連。",
    setupHeading: "1. MCP 用戶端設定範例",
    setupBlocks: [
      {
        title: "Claude Code（CLI）",
        snippetKey: "claudeCode",
      },
      {
        title: "Cursor（.cursor/mcp.json）、Windsurf 與 Claude Desktop",
        snippetKey: "cursorJson",
      },
      {
        title: "OpenAI Codex CLI（~/.codex/config.toml）",
        snippetKey: "codexToml",
      },
      {
        title: "多裝置 USB（--serial）與 Wi-Fi / 區網驗證（--token）",
        snippetKey: "multiDevice",
      },
    ],
    skillHeading: "2. 安裝官方 droidxray-debug Agent Skill",
    skillLead:
      "安裝官方 Agent Skill（<code>skills/droidxray-debug/SKILL.md</code>），讓 Claude Code、Cursor、Codex 與 Antigravity 自動遵循工具呼叫順序、SQL 安全檢查與 Mock 清理規則：",
    skillCallout:
      "<strong>Skill 教會 AI 的除錯紀律：</strong>先執行 <code>app_get_overview</code> 掌握現況，先用 <code>network_list_recent(onlyErrors=true)</code> 篩錯再取詳情，SQL 查詢前先讀 <code>db_inspect_schema</code>，修改強制附帶 <code>WHERE</code>，完成後清理 <code>network_remove_mock_rules</code>。",
    playbooksHeading: "3. 實戰除錯劇本",
    playbooks: [
      {
        title: "劇本 A：OkHttp 401 排查與免編譯即時 Mock",
        meta: "提示詞：「剛點登入沒有反應，用 DroidXRay 幫我查明原因並修復。」",
        steps: [
          "<code>app_get_overview</code> 確認前景 Activity 與各探針狀態。",
          "<code>network_list_recent(onlyErrors=true)</code> 立即找出 <code>/api/v1/profile</code> 回傳 <code>401</code>。",
          "<code>network_get_detail(requestId)</code> 檢視遮罩標頭與 <code>TOKEN_EXPIRED</code> JSON。",
          '<code>kv_list_stores_and_keys(engine="MMKV")</code> 發現 <code>refresh_token</code> 為空。',
          "<code>network_upsert_mock_rule</code> 注入即時 <code>200 OK</code> 回應，不重編立即驗證 UI 恢復。",
          "修復後呼叫 <code>network_remove_mock_rules(clearAll=true)</code> 清除暫時規則。",
        ],
      },
      {
        title: "劇本 B：Room、SQLite 與 SQLCipher 檢視",
        meta: '設定：標準資料庫自動偵測；加密資料庫只需註冊 DroidXRaySqlite.register("cipher_db", db)。',
        steps: [
          "<code>db_inspect_schema()</code> 列出全部已偵測與註冊的資料庫。",
          '<code>db_inspect_schema(dbName="app.db")</code> 取得資料表、欄位、主鍵與索引。',
          "<code>db_execute_query</code> 執行參數化唯讀 <code>SELECT</code>（詞法層封鎖寫入與多語句）。",
          "<code>db_execute_mutation</code> 於交易內修復資料，並阻擋缺少 <code>WHERE</code> 的全表修改。",
        ],
      },
      {
        title: "劇本 C：SharedPreferences、DataStore 與 MMKV",
        meta: '設定：SP 與已初始化 MMKV 自動偵測；DataStore 註冊 DroidXRayDataStore.register("user_prefs", dataStore)。',
        steps: [
          "<code>kv_list_stores_and_keys()</code> 列出全部 SP、DATASTORE 與 MMKV 命名空間。",
          '<code>kv_list_stores_and_keys(engine="DATASTORE", storeName="user_prefs", keyContains="flag")</code> 定位功能旗標。',
          "<code>kv_mutate_entry</code> 寫入型別安全的值或移除舊鍵，即時觸發行內監聽更新。",
        ],
      },
      {
        title: "劇本 D：當機後自動重連與現場回放",
        meta: "當機瞬間 DroidXRay 於 < 5 ms 同步寫入 cacheDir/droidxray_last_crash.json 並交回原例外處理器。",
        steps: [
          "重開 App 後 <code>droidxray-mcp-bridge</code> 自動重建 <code>adb forward</code> 並重播 MCP 初始化。",
          "呼叫 <code>logs_query_recent(includeLastCrash=true)</code> 取得致命堆疊、最後 20 筆單 PID 日誌與 12 筆失敗請求。",
          "搭配 <code>ui_dump_hierarchy</code> 與 <code>ui_perform_action</code> 驗證並互動測試修復後的畫面結構。",
        ],
      },
    ],
    ctaCallout:
      "開發 React Native、Expo、Flutter、KMP 或 Capacitor？請參考跨平台指南，或在 llms-full.txt 檢視全部 15 個工具 Schema。",
  },
};
