export const COMPARE_AGENTS = {
  alternatives: {
    title: "DroidXRay vs Android-Debug-Database・Flipper・Chucker・Stetho・WormaCeptor・ADB MCP",
    description:
      "DroidXRayとAndroid-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor、外部ADB MCPをMCP対応・OkHttpライブMock・Room/MMKV/DataStore・Release DEXで客観比較。",
    ogImageAlt:
      "DroidXRayとAndroid-Debug-Database・Flipper・Chucker・Stetho・WormaCeptor・ADB MCPの機能比較表",
    breadcrumb: "比較・代替ガイド",
    aboutTopics: [
      "Androidデバッグツール比較",
      "Android-Debug-Database代替",
      "FlipperとStethoからの移行",
      "OkHttpライブAPIモック",
      "Androidプロセス内MCPサーバー",
    ],
    h1: "DroidXRay vs Android-Debug-Database・Flipper・Chucker・Stetho・WormaCeptor・外部ADB MCP",
    lead: "Androidデバッグツールは端末内QAオーバーレイ、IDEインスペクター、外部UI自動操作、プロセス内AI/ブラウザ検査など役割が異なります。客観的な比較表と選定基準をまとめました。",
    matrixHeading: "機能比較マトリクス",
    matrixCols: [
      "機能",
      "DroidXRay (v0.1.3)",
      "外部ADB MCP",
      "WormaCeptor",
      "Android-Debug-DB",
      "Chucker",
      "Flipper",
      "Stetho",
    ],
    matrixRows: [
      [
        "<strong>AI MCPサーバー</strong>",
        '<span class="pill">15プロセス内ツール</span>（<code>ui_perform_action</code> 含む）+ 自動adb転送・再接続',
        "アプリ外タップ・スクショ・Logcatのみ",
        "MCPなし",
        "なし",
        "なし",
        "なし",
        "なし",
      ],
      [
        "<strong>通信解析＆ライブMock</strong>",
        "OkHttp全本文 + <strong>再ビルド不要ライブMock</strong>",
        "プロセス内HTTPを参照不可",
        "端末内OkHttp閲覧",
        "なし",
        "端末内OkHttp閲覧のみ",
        "デスクトップ閲覧のみ",
        "Chrome DevTools（終了）",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "自動検出（<code>databases/</code>・<code>files/</code>・<code>app_flutter/</code>）+ SQLCipher + 直接編集 + <code>.db</code> 出力",
        "Rootや不安定なshellが必要",
        "端末内DBビューア",
        "非暗号化SQLiteのみ（保守停止）",
        "なし",
        "デスクトップDBプラグイン",
        "DevTools非暗号化SQLite",
      ],
      [
        "<strong>Key-Valueストレージ</strong>",
        "SharedPreferences + DataStore + <strong>Tencent MMKV</strong>",
        "なし",
        "SP / DataStore",
        "SharedPreferencesのみ",
        "なし",
        "SharedPreferencesプラグイン",
        "SharedPreferencesのみ",
      ],
      [
        "<strong>ライブ画面・UI階層＆操作</strong>",
        "WebPライブ画面 + View・<strong>Compose・Flutter</strong>セマンティクス + <code>ui_perform_action</code>",
        "低速uiautomator XML・Compose/Flutter欠落",
        "端末内Composeオーバーレイ",
        "なし",
        "なし",
        "レイアウト機能（RN廃止）",
        "旧View階層のみ",
      ],
      [
        "<strong>クラッシュ後証跡</strong>",
        "致命スタック・単一PIDログ20件・失敗通信12件を保存",
        "端末全体のLogcatに埋もれる",
        "端末内クラッシュ表示",
        "なし",
        "例外通知履歴",
        "クラッシュ時に切断",
        "クラッシュ時に切断",
      ],
      [
        "<strong>UI・デスクトップ要件</strong>",
        "<strong>113.7 KiBブラウザUI</strong>（導入不要・8言語）",
        "CLI / AIホストのみ",
        "スマホ画面内UI",
        "旧式ブラウザUI",
        "端末通知＋専用画面",
        "重いElectronアプリ",
        "旧 chrome://inspect",
      ],
      [
        "<strong>依存とRelease影響</strong>",
        "kotlin-stdlib + startupのみ・<strong>Release &lt; 2 KB</strong>",
        "アプリ依存ゼロ",
        "DebugにCompose依存（no-op有）",
        "Debug専用AAR",
        "DebugにRoom/UI依存（no-op有）",
        "SoLoader / C++依存",
        "2021年アーカイブ済み",
      ],
    ],
    decisionHeading: "どのツールを選ぶべきか（正直な選定ガイド）",
    decisionCards: [
      {
        title: "DroidXRayを選ぶべきケース",
        items: [
          "Android-Debug-Database、Stetho、Flipperをデスクトップ導入不要の113 KBブラウザUIへ刷新したい。",
          "Claude Code、Cursor、Windsurf、Codexに401/500通信、Room/SQLCipher、MMKV/DataStore、Composeタグを直接見せたい。",
          "再ビルド不要のOkHttpライブMockと、依存競合ゼロ・Release DEX 2 KB未満の安全性を両立したい。",
        ],
      },
      {
        title: "外部ADB MCPと併用すべきケース",
        items: [
          "OS権限ダイアログ、システム設定、通知領域、複数アプリ横断のAPKインストールなどアプリ外のシステム操作が必要な場合。",
          "最適構成：アプリ内部はDroidXRayのプローブと ui_perform_action を使い、OSダイアログや複数アプリ横断だけ外部ADBと併用する。",
        ],
      },
      {
        title: "ChuckerやWormaCeptorが向くケース",
        items: [
          "Chucker：PCを繋がずにQA担当者が実機単体で通信ログを通知から共有したい場合。",
          "WormaCeptor：デスクトップブラウザやMCPではなく、スマホ画面上のComposeオーバーレイを好む場合。",
        ],
      },
      {
        title: "旧ツールから移行される理由",
        items: [
          "Android-Debug-DatabaseとStethoは長年更新停止しており、DataStore、MMKV、Compose、SQLCipher、Mock、MCPに非対応。",
          "FlipperはElectronアプリとC++/SoLoader依存の保守負担が大きく、最新Android/RNビルドと衝突しやすい。",
        ],
      },
    ],
    faqHeading: "比較に関するよくある質問",
    faq: [
      {
        q: "Android-Debug-DatabaseとStethoの最適な現代版後継は何ですか？",
        a: "DroidXRayです。http://localhost:18080 に113 KBのブラウザワークベンチを内蔵し、Room/SQLite・SQLCipher・.db出力・SharedPreferences・DataStore・MMKV・OkHttpライブMock・View/Compose/Flutter UI・15 MCPツールをRelease DEX 2 KB未満で提供します。",
      },
      {
        q: "FlipperやChuckerの代わりにDroidXRayを使うべきですか？",
        a: "AIエージェントMCP連携、再ビルド不要のOkHttp Mock、Room/DataStore/MMKV統合検査、ElectronやC++不要のブラウザUIを求めるならDroidXRayが最適です。PCなしで端末通知から通信共有したいQA用途ではChuckerの併用も有効です。",
      },
      {
        q: "WormaCeptorや外部ADB MCPとの違いは何ですか？",
        a: "WormaCeptorはスマホ内のComposeオーバーレイに特化していますが、DroidXRayはUI/SQLite依存ゼロのブラウザワークベンチと15 MCPツール（ライブMock・MMKV・SQLCipher・Flutterセマンティクス・プロセス内 ui_perform_action）を備えます。外部ADB MCPはOS権限ダイアログや他アプリ操作で好相性です。",
      },
    ],
    ctaCallout:
      "実機なしですぐ確認したい方はライブデモへ。AI連携はAIエージェントガイドをご覧ください。",
  },
  aiAgents: {
    title: "Claude Code・Cursor・Windsurf・Codex・Claude DesktopでAndroidデバッグ — DroidXRay",
    description:
      "Claude Code、Cursor、Windsurf、OpenAI Codex、Claude DesktopをDroidXRay MCPへ接続する手順、droidxray-mcp-bridge設定、Agent Skill、401/Room/MMKV/クラッシュ実践手順。",
    ogImageAlt:
      "DroidXRay AIエージェントガイド：Claude Code・Cursor・Windsurf・Codex向けMCP導入と実践手順",
    breadcrumb: "AIエージェントガイド",
    aboutTopics: [
      "Claude Code Android MCP導入",
      "Cursor Androidプロセス内デバッグ",
      "droidxray-mcp-bridge設定",
      "OkHttp 401ライブMock実践手順",
      "クラッシュ後フォレンジック解析",
    ],
    howToName:
      "Claude Code・Cursor・Windsurf・Codex・Claude Desktopで実行中Androidアプリをデバッグする手順",
    howToSteps: [
      {
        name: "Android DebugビルドにDroidXRayを導入する",
        text: 'app/build.gradle.kts に debugImplementation("io.github.xuehua-s:droidxray:0.1.3") と releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3") を追加し、OkHttpClient.Builder へ DroidXRayOkHttp.interceptor() を登録します。',
        hash: "#client-setup",
      },
      {
        name: "AIホストにdroidxray-mcp-bridgeを登録する",
        text: "Claude Codeでは claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp を実行し、Cursor/Windsurf/Claude Desktopは mcp.json、Codexは ~/.codex/config.toml に設定します。",
        hash: "#client-setup",
      },
      {
        name: "公式droidxray-debug Agent Skillを導入する",
        text: "npx skills add XueHua-s/DroidXRay を実行し、app_get_overview起点・WHERE句付きSQL安全ルール・Mock後片付け手順をAIへ学習させます。",
        hash: "#agent-skill",
      },
      {
        name: "実行中状態を検査しライブMockで修正検証する",
        text: "network_list_recent(onlyErrors=true)、network_get_detail、kv_list_stores_and_keys、db_execute_query、network_upsert_mock_rule、logs_query_recent(includeLastCrash=true) を順に活用します。",
        hash: "#playbooks",
      },
    ],
    h1: "Claude Code・Cursor・Windsurf・OpenAI Codex・Claude DesktopによるAndroidデバッグ",
    lead: "<code>droidxray-mcp-bridge@0.1.3</code>（<code>Node.js &gt;= 22.12.0</code>、ランタイム依存ゼロ）を使い、AIコーディングツールをDroidXRayのMCP Streamable HTTPサーバー（<code>http://127.0.0.1:18080/mcp</code>）へ接続します。<code>adb forward</code> とクラッシュ後の再初期化を自動で行います。",
    setupHeading: "1. MCPクライアント別設定スニペット",
    setupBlocks: [
      {
        title: "Claude Code（CLI）",
        snippetKey: "claudeCode",
      },
      {
        title: "Cursor（.cursor/mcp.json）・Windsurf・Claude Desktop",
        snippetKey: "cursorJson",
      },
      {
        title: "OpenAI Codex CLI（~/.codex/config.toml）",
        snippetKey: "codexToml",
      },
      {
        title: "複数端末USB（--serial）＆Wi-Fi / LAN認証（--token）",
        snippetKey: "multiDevice",
      },
    ],
    skillHeading: "2. 公式 droidxray-debug Agent Skill を導入",
    skillLead:
      "公式Agent Skill（<code>skills/droidxray-debug/SKILL.md</code>）を導入すると、Claude Code、Cursor、Codex、Antigravityが最適なツール順序・SQL安全ルール・Mock解除手順を自動適用します。",
    skillCallout:
      "<strong>SkillがAIに徹底するルール：</strong>まず <code>app_get_overview</code> で現状把握し、<code>network_list_recent(onlyErrors=true)</code> でエラーを絞ってから詳細取得、SQL実行前のスキーマ確認、<code>WHERE</code> 必須更新、検証後の <code>network_remove_mock_rules</code> 実行を徹底します。",
    playbooksHeading: "3. 実践デバッグ・プレイブック",
    playbooks: [
      {
        title: "プレイブックA：OkHttp 401原因特定＆ライブMock",
        meta: "プロンプト例：「ログインを押しても反応しない。DroidXRayで原因を調べて修正して。」",
        steps: [
          "<code>app_get_overview</code> で前面Activityとプローブ稼働状態を確認。",
          "<code>network_list_recent(onlyErrors=true)</code> で <code>/api/v1/profile</code> の <code>401</code> を検出。",
          "<code>network_get_detail(requestId)</code> でマスク済みヘッダーと <code>TOKEN_EXPIRED</code> JSONを確認。",
          '<code>kv_list_stores_and_keys(engine="MMKV")</code> で空の <code>refresh_token</code> を発見。',
          "<code>network_upsert_mock_rule</code> で即時 <code>200 OK</code> を返し再ビルドせずUI挙動を検証。",
          "Kotlin修正後に <code>network_remove_mock_rules(clearAll=true)</code> でルールを削除。",
        ],
      },
      {
        title: "プレイブックB：Room・SQLite・SQLCipher調査",
        meta: '補足：通常DBは自動検出、暗号化DBは DroidXRaySqlite.register("cipher_db", db) を1行登録。',
        steps: [
          "<code>db_inspect_schema()</code> で検出済み・登録済みDB一覧を取得。",
          '<code>db_inspect_schema(dbName="app.db")</code> でテーブル・カラム・主キー・索引を取得。',
          "<code>db_execute_query</code> で読み取り専用 <code>SELECT</code> を安全実行（書き込み構文を字句遮断）。",
          "<code>db_execute_mutation</code> でトランザクション修復（<code>WHERE</code> なしの全件変更は自動拒否）。",
        ],
      },
      {
        title: "プレイブックC：SharedPreferences・DataStore・MMKV",
        meta: '補足：SPと初期化済みMMKVは自動検出、DataStoreは DroidXRayDataStore.register("user_prefs", dataStore) で登録。',
        steps: [
          "<code>kv_list_stores_and_keys()</code> で全SP・DATASTORE・MMKVストアを列挙。",
          '<code>kv_list_stores_and_keys(engine="DATASTORE", storeName="user_prefs", keyContains="flag")</code> でフラグ検索。',
          "<code>kv_mutate_entry</code> で型安全に更新・削除し、アプリ内Flow/リスナーへ即時反映。",
        ],
      },
      {
        title: "プレイブックD：クラッシュ後の自動復帰と証跡再生",
        meta: "クラッシュ発生時5 ms未満で cacheDir/droidxray_last_crash.json を同期保存し既存ハンドラへ委譲。",
        steps: [
          "アプリ再起動後、<code>droidxray-mcp-bridge</code> が <code>adb forward</code> とMCP初期化を自動復旧。",
          "<code>logs_query_recent(includeLastCrash=true)</code> で致命スタック・直近20ログ・失敗通信12件を取得。",
          "修正後に <code>ui_dump_hierarchy</code> と <code>ui_perform_action</code> で画面復帰と操作を検証。",
        ],
      },
    ],
    ctaCallout:
      "React Native・Expo・Flutter・KMP・Capacitorをお使いの方はクロスプラットフォームガイドへ。全15ツールのスキーマは llms-full.txt に記載しています。",
  },
};
