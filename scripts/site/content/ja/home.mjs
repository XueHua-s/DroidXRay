export const HOME = {
  ui: {
    siteDesc:
      "Android Debugプロセス内に15個のMCPツールと113 KBのブラウザデバッグ画面を埋め込む軽量ランタイム。Release版はゼロフットプリント。",
    appAltName: "Androidプロセス内MCPサーバー＆ローカルWebインスペクター",
    appSubCategory: "Androidデバッグ・MCP開発ツール",
    browserReq: "モダンなデスクトップブラウザ（Chrome、Safari、Edge、Firefox）",
    llmsFullTitle: "AIエージェント向け完全プレーンテキスト仕様書",
    primaryNavLabel: "メインナビゲーション",
    breadcrumbLabel: "パンくずリスト",
    languageLabel: "言語を切り替え",
    languagesFooterLabel: "対応言語",
    nav: {
      overview: "概要",
      liveDemo: "ライブデモ",
      alternatives: "比較",
      aiAgents: "AIエージェント",
      crossPlatform: "クロスプラットフォーム",
      benchmarks: "ベンチマーク",
    },
    starCta: "GitHubでStarする",
    tryDemoCta: "ライブデモを試す",
    quickInstallCta: "30秒クイック導入",
    copyLabel: "コピー",
    copiedLabel: "コピー完了",
    closeLabel: "閉じる",
    modalTitle: "30秒クイックインストール",
    modalSub:
      "Gradleに2行追加するだけで、ブラウザまたはAIコーディングエージェントから実行中アプリを可視化できます。",
    modalSteps: [
      "1. Gradle依存関係を追加（app/build.gradle.kts）",
      "2. Claude Code・CursorまたはStreamable HTTPで接続",
      "3. 任意：公式 droidxray-debug Agent Skill を導入",
      "4. 内蔵デスクトップブラウザ画面を開く",
    ],
    footerMeta: "DroidXRay v0.1.3 · Apache-2.0ライセンス · MCP ID",
    datasetName: "DroidXRay ライブサンドボックス・シナリオカタログ",
    datasetDesc:
      "実機不要で試せる4つのAndroidデバッグシナリオ（401ライブMock、Room SQLite修復、Compose UI解析、クラッシュ証跡）とAIプロンプトの機械可読カタログ。",
    helpLabels: [
      "AI向け簡潔ドキュメント索引（llms.txt）",
      "完全プレーンテキスト仕様書（llms-full.txt）",
      "MCP Registryマニフェスト（server.json）",
    ],
  },
  scenarios: [
    {
      id: "login-401",
      label: "ログイン401ライブMock",
      hint: "OkHttp + MMKV",
    },
    {
      id: "room-dirty-data",
      label: "Room/SQLiteデータ修復",
      hint: "インライン編集",
    },
    {
      id: "compose-inspector",
      label: "Compose UIインスペクター",
      hint: "実機画面 + 境界線",
    },
    {
      id: "crash-forensics",
      label: "クラッシュ証跡解析",
      hint: "スタック + 失敗通信",
    },
  ],
  overview: {
    title: "DroidXRay — Androidプロセス内MCPサーバー＆ローカルWebインスペクター",
    description:
      "debugImplementation 1行で15個のMCPツールと113 KB単一ファイルWebデバッグ台をAndroid Debugアプリに内蔵。OkHttpライブMock、Room/SQLite/SQLCipher、DataStore/MMKV、View/Compose/Flutter UI検査・操作に対応しRelease増分は2 KB未満。",
    ogImageAlt:
      "DroidXRay概要：15個のAndroidプロセス内MCPツールと内蔵デスクトップブラウザデバッグ画面",
    keywords:
      "Android MCPサーバー, Androidブラウザデバッグ, OkHttpライブMock, Room SQLiteビューア, SQLCipherデバッグ, DataStore MMKV編集, Jetpack Compose Flutterセマンティクス検査, Claude Code Androidデバッグ, Cursor Android MCP",
    featureList: [
      "Claude Code、Cursor、Windsurf、Codex、Claude Desktop直結の15個の内蔵MCP Streamable HTTPツール（プロセス内 ui_perform_action 含む）",
      "Android-Debug-Database、Stetho、Chucker、Flipperを置き換える113.7 KiB単一ファイルブラウザデバッグ台",
      "再ビルド不要でOkHttpの401/500本文確認とステータス・ボディ・遅延のライブMock注入に対応",
      "Room、SQLite（databases/・files/・app_flutter/自動検出）、SQLCipherのSQL実行、インライン編集、ワンクリック.dbエクスポート",
      "SharedPreferences、Jetpack DataStore、Tencent MMKVの統合検索とリアルタイム編集",
      "PixelCopy実機ミラーリングにView・Jetpack Compose・Flutterセマンティクスを重ね、プロセス内UI操作とクラッシュ直前スナップショット保存に対応",
    ],
    eyebrow: "MCP Streamable HTTP · 内蔵ブラウザインスペクター · Apache-2.0",
    h1: "Androidプロセス内MCPサーバー＆ローカルWebインスペクター",
    lead: "<strong>デスクトップブラウザ</strong>単体でも、<strong>Claude Code・Cursor・Windsurf・Codex</strong>などのAIエージェントからでも、実行中Android Debugアプリの内部をRoot不要で透視。OkHttp <code>401/500</code>通信確認と再ビルド不要のライブMock、Room/SQLite/SQLCipherや<code>SharedPreferences</code>/DataStore/MMKVの編集、実機画面とView・Compose・Flutter UI検査・操作を1ポートで完結し、Release増分は<code>&lt; 2 KB</code>です。",
    bookmarkMicro:
      "手元にAndroid実機がなくても大丈夫。上のボタンから3秒でライブデモを体験するか、GitHubでStarして次回デバッグに備えましょう。",
    stats: [
      {
        value: "15ツール · 7タブ",
        label: "単一ポートで /mcp とブラウザ可視化UIを同時提供",
      },
      {
        value: "113.7 KiB",
        label: "実測Gzip圧縮済み単一ファイルWeb UI（上限 <= 180 KiB）",
      },
      {
        value: "< 2 KB DEX",
        label: "CI検証済みRelease差分（+392 B / 0 B、内部クラス残存ゼロ）",
      },
      {
        value: "API 23+ · Kotlin 2.0+",
        label: "HTTP・JSON・C++/NDKの外部推移依存ゼロ",
      },
    ],
    demoAlt:
      "DroidXRayライブデモ画面：OkHttp 401ライブMock、Room SQLite編集、MMKV編集、Composeレイアウト検査を表示",
    demoCaption:
      "画像または下のシナリオチップをクリックすると、実機不要のライブサンドボックスを即起動できます。",
    goalsHeading: "目的に合わせたスタートガイド",
    goalsLead:
      "MCPを使わない従来のAndroid開発者にも、AIコーディングエージェントを活用する開発者にも最短手順を用意しています。",
    goalsCols: ["あなたの目的", "おすすめスタート"],
    goalsRows: [
      [
        "<strong>AI/MCP不要 — ブラウザだけで Android-Debug-Database・Stetho・Chucker・Flipper を置き換えたい</strong>",
        "Gradleに2行追加し <code>adb forward tcp:18080 tcp:18080</code> を実行して <code>http://localhost:18080</code> を開くだけで、DB・MMKV・通信Mock・ファイル・画面・ログをすべて操作できます。",
      ],
      [
        "<strong>Claude Code、Cursor、Windsurf、Codexに実機状態を直接読ませてバグを直したい</strong>",
        "<code>droidxray-mcp-bridge</code>（自動adb転送＋クラッシュ再接続）を登録し、<code>npx skills add XueHua-s/DroidXRay</code> を導入してください。",
      ],
      [
        "<strong>React Native、Expo、Flutter、KMP、CapacitorのAndroid版をデバッグしたい</strong>",
        "<code>android/</code> に導入するだけで AsyncStorage/<code>expo-sqlite</code>/<code>sqflite</code>/<code>drift</code>/SQLDelight の自動検出、Flutterセマンティクス＆<code>ui_perform_action</code>、MMKV、RNの <code>OkHttpClientProvider</code> 通信を即時可視化できます。",
      ],
      [
        "<strong>今すぐ実機なしで全7タブとMCPツールを体験したい</strong>",
        "実機不要の<strong>ライブデモ</strong>を開き、401 Mock・Room修復・Compose検査・クラッシュ解析の4シナリオをブラウザ上で操作してください。",
      ],
      [
        "<strong>本番導入前にReleaseゼロフットプリントとR8結果を検証したい</strong>",
        "ベンチマークページでv0.1.3の実測サイズ（<code>+392 B</code> / <code>0 B</code> Release DEX、<code>345 KB</code> Debug AAR）と再現コマンドを確認できます。",
      ],
    ],
    quickHeading: "30秒クイックスタート",
    quickLead:
      "Android 6.0+（<code>API 23+</code>）および Kotlin <code>2.0+</code> に対応。AndroidX <code>App Startup</code> により初回フレーム後に <code>127.0.0.1:18080</code> へ非同期起動します（使用中なら <code>18081..18099</code> へ自動切替）。",
    quickSteps: [
      {
        title: "1. Gradle依存2行と任意のOkHttpインターセプターを追加",
        body: "Debugに <code>droidxray</code>、Releaseにバイナリ完全互換の <code>droidxray-noop</code> を指定することで本番オーバーヘッドを排除します。",
        snippetKey: "gradle",
      },
      {
        title: "2. Claude Code・Cursor・Windsurf・Codexへ接続（任意）",
        body: "<code>droidxray-mcp-bridge@0.1.3</code>（依存ゼロ、Node &gt;= 22.12.0）が <code>adb forward</code> とクラッシュ後のMCP再接続を自動化します。",
        snippetKey: "mcpQuick",
      },
      {
        title: "3. デスクトップブラウザで内蔵ワークベンチを開く",
        body: "AIツールなしでも単独で動作。Chrome、Safari、Edge、Firefoxから通信・DB・KV・ファイル・UI・ログを操作できます。",
        snippetKey: "browser",
      },
    ],
    capHeading: "15個の内蔵MCPツール＆7つのブラウザタブ",
    capLead:
      "ブラウザUIとAIエージェントは同一のリアルタイムプロセス状態を参照し、<code>DroidXRay.registerCustomTool(...)</code> で独自コマンドも追加できます。",
    capCols: ["領域", "ブラウザタブ（localhost:18080）", "内蔵MCPツール（POST /mcp）"],
    capRows: [
      [
        "<strong>概要＆カスタムツール</strong>",
        "PID、前面Activity、ヒープ表示、プローブ状態、カスタム実行",
        "<code>app_get_overview</code> + <code>registerCustomTool</code>",
      ],
      [
        "<strong>ネットワーク＆ライブMock</strong>",
        "SSEリアルタイム一覧、JSONビューア、ステータス/本文/遅延の即時上書き",
        "<code>network_list_recent</code>, <code>network_get_detail</code>, <code>network_upsert_mock_rule</code>, <code>network_remove_mock_rules</code>",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "自動検出（<code>databases/</code>・<code>files/</code>・<code>app_flutter/</code>）、DDL表示、SQL実行、セル直接編集、ワンクリック <code>.db</code> 出力",
        "<code>db_inspect_schema</code>, <code>db_execute_query</code>, <code>db_execute_mutation</code>",
      ],
      [
        "<strong>Key-Valueストレージ</strong>",
        "SharedPreferences、Jetpack DataStore、Tencent MMKVの横断検索と即時編集",
        "<code>kv_list_stores_and_keys</code>, <code>kv_mutate_entry</code>",
      ],
      [
        "<strong>サンドボックスファイル</strong>",
        "<code>filesDir</code>/<code>cacheDir</code> の閲覧、プレビュー、DL、32 MBドラッグ＆ドロップ",
        "<code>fs_list_or_read</code>, <code>fs_write_or_delete</code>",
      ],
      [
        "<strong>ライブ画面・UI階層＆操作</strong>",
        "PixelCopy WebPライブ映像＋View・Compose・Flutterセマンティクス＆プロセス内操作",
        "<code>ui_dump_hierarchy</code>, <code>ui_perform_action</code>",
      ],
      [
        "<strong>アプリログ＆クラッシュ証跡</strong>",
        "単一PIDログに加え永続保存された致命的スタックと直近12件の失敗通信",
        "<code>logs_query_recent</code>（<code>includeLastCrash = true</code>）",
      ],
    ],
    cmpHeading: "主要ツールとの比較サマリー",
    cmpLead:
      "Android-Debug-DatabaseやStethoのモダンな後継であり、AIエージェント向けプロセス内MCPサーバーも統合しています。",
    cmpCols: ["項目", "DroidXRay v0.1.3", "Android-Debug-DB / Stetho / Flipper", "外部ADB MCP"],
    cmpRows: [
      [
        "<strong>ブラウザUI</strong>",
        "113.7 KiB内蔵UI（デスクトップ導入不要・8言語対応）",
        "保守終了、または重いElectron＋C++依存が必要",
        "CLI/AI対話のみでGUIワークベンチなし",
      ],
      [
        "<strong>AI MCP＆ライブMock</strong>",
        "15個のプロセス内ツール（UI操作含む）＋再ビルド不要のOkHttp Mock",
        "MCP非対応・通信は閲覧のみ",
        "アプリ外の外部操作と画面撮影のみ、HTTP本文やMock不可",
      ],
      [
        "<strong>Room・SQLCipher・MMKV</strong>",
        "Room/SQLite＋SQLCipher＋DataStore＋MMKVを一括対応",
        "非暗号化SQLiteとSharedPreferencesのみ",
        "Root権限や不安定なshell操作が必要",
      ],
      [
        "<strong>Release APKへの影響</strong>",
        "R8後実測 +392 B / 0 B DEX（droidxray-noop）",
        "SoLoader/C++ネイティブ依存や旧世代ライブラリ",
        "APK影響ゼロ（DroidXRayとの併用が有効）",
      ],
    ],
    cmpLinkText: "全7ツールの詳細比較と選定ガイドを読む →",
    safetyHeading: "安全性・依存隔離・フットプリント保証",
    safetyCards: [
      {
        title: "本番環境ゼロフットプリント",
        body: "<code>droidxray-noop:0.1.3</code> はソケット・スレッド・リフレクション・権限ゼロでバイナリAPI完全一致。CIでR8後のRelease DEX増分 <code>&lt; 2 KB</code> を保証します。",
      },
      {
        title: "依存競合ゼロ設計",
        body: "実行時依存は <code>kotlin-stdlib</code> と <code>startup-runtime</code> のみ。HTTP/SSEは標準 <code>ServerSocket</code> と <code>org.json</code> で実装し、任意プローブは <code>compileOnly</code> 隔離です。",
      },
      {
        title: "ループバック保護と機密マスク",
        body: "既定で <code>127.0.0.1</code> のみ待ち受け、<code>Host</code>/<code>Origin</code> 検証でDNSリバインディングを遮断（<code>403</code>）。LAN公開時は128bit Bearer認証を必須化し、認証ヘッダーは保存前にマスクします。",
      },
      {
        title: "LLMコンテキスト＆メインスレッド保護",
        body: "初回描画後の遅延起動（<code>&lt; 3 ms</code> SLO）、<code>4 MB</code> 通信リングバッファ上限、<code>&lt;= 32 KB</code> MCP自動ページング切詰めによりアプリもAIも高速に保ちます。",
      },
    ],
    guidesHeading: "ドキュメント＆ガイド",
    guidesCards: [
      {
        kind: "alternatives",
        title: "ツール比較＆代替ガイド →",
        body: "Android-Debug-Database、Flipper、Chucker、Stetho、WormaCeptor、外部ADB MCPとの客観比較。",
      },
      {
        kind: "ai-agents",
        title: "AIエージェント導入＆プレイブック →",
        body: "Claude Code、Cursor、Windsurf、Codex、Claude Desktop向け設定例と401/DB/クラッシュ実践手順。",
      },
      {
        kind: "cross-platform",
        title: "クロスプラットフォームAndroidガイド →",
        body: "React Native、Expo、Flutter、Kotlin Multiplatform（KMP/CMP）、Capacitorの対応表と導入手順。",
      },
      {
        kind: "benchmarks",
        title: "実測ベンチマーク＆CI予算 →",
        body: "v0.1.3の実測バイト数、Releaseゼロ影響CI検証、実行時SLO、ローカル再現コマンドを公開。",
      },
    ],
    machineCallout:
      '<strong>AIエージェント・RAG向け機械可読ドキュメント：</strong><a href="/llms.txt"><code>llms.txt</code></a> · <a href="/llms-full.txt"><code>llms-full.txt</code></a> · <a href="/server.json"><code>server.json</code></a> · <a href="/demo/catalog.json"><code>/demo/catalog.json</code></a>。',
    faqHeading: "よくある質問",
    faq: [
      {
        q: "Claude CodeやMCPを使わず、純粋なブラウザデバッガとして使えますか？",
        a: "はい。デスクトップアプリのインストール不要で、Android-Debug-Database・Stetho・Chucker・Flipperのモダンな代替ツールとして単体利用できます。Gradleに2行追加して adb forward tcp:18080 tcp:18080 を実行し、http://localhost:18080 を開くだけで全7タブが使えます。",
      },
      {
        q: "外部adb MCPサーバーとDroidXRayの違いは何ですか？",
        a: "外部adb MCPはアプリ外からスクリーンショットやuiautomator XML、端末全体のLogcatで推測します。DroidXRayはAndroid Debugプロセス内で動作し、OkHttp 401/500 JSON本文の確認、再ビルド不要のライブMock、databases/・files/・app_flutter/ を含むRoom/SQLite/SQLCipherやDataStore/MMKVの操作、View・Compose・Flutterセマンティクス、プロセス内 ui_perform_action、クラッシュ後スナップショット取得を直接行えます。",
      },
      {
        q: "Release APKのサイズ増大や依存関係の衝突は起きませんか？",
        a: "起きません。Releaseには io.github.xuehua-s:droidxray-noop:0.1.3 を使用し、ソケット・スレッド・リフレクション・権限ゼロのままAPIを完全一致させており、R8後の増分はsample-appで+392 B、sample-bareboneで0 Bです。Debug側もkotlin-stdlibとstartup-runtimeのみに依存します。",
      },
      {
        q: "React Native、Expo、Flutter、KMP、Capacitorでも使えますか？",
        a: "はい。どのクロスプラットフォームアプリもAndroid上では標準プロセスとして動くため、AsyncStorage(RKStorage)・files/SQLite/のexpo-sqlite・sqflite・app_flutter/のdrift・SQLDelight・MMKV・ファイル・ログ・Flutterセマンティクス(ui_dump_hierarchy)・プロセス内 ui_perform_action がそのまま利用できます。React Nativeは4行のOkHttpClientProviderでJS通信もMock可能です。",
      },
      {
        q: "ローカル接続およびLANデバッグのセキュリティはどう守られますか？",
        a: "既定では127.0.0.1のみにバインドし、HostとOriginを検証してDNSリバインディング攻撃をHTTP 403で遮断します。LAN利用時は明示的なallowLanAccess = trueと128bitランダムBearerトークン検証を必須とし、機密ヘッダーは保存前にマスクされます。",
      },
    ],
  },
};
