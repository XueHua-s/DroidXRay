export const PLATFORM_BENCH = {
  crossPlatform: {
    title: "React Native・Expo・Flutter・KMP・CapacitorのAndroidデバッグ — DroidXRay",
    description:
      "React Native、Expo、Flutter、Kotlin Multiplatform（KMP）、CapacitorのAndroidアプリをDroidXRayのMCPとブラウザUIでデバッグする対応表と導入レシピ。",
    ogImageAlt:
      "DroidXRayクロスプラットフォームAndroidガイド：React Native・Expo・Flutter・KMP・Capacitor対応表",
    breadcrumb: "クロスプラットフォームガイド",
    aboutTopics: [
      "React Native Androidデバッグ",
      "Expo OkHttpClientProviderモック",
      "Flutter Android sqfliteデバッグ",
      "Kotlin Multiplatform Compose検査",
      "Capacitor Androidストレージ検査",
    ],
    howToName:
      "React Native・Expo・Flutter・KMP・CapacitorのAndroidアプリへDroidXRayを導入する手順",
    howToSteps: [
      {
        name: "AndroidモジュールにGradle依存を追加する",
        text: 'debugImplementation("io.github.xuehua-s:droidxray:0.1.3") と releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3") を追加し、Flutterでは profileImplementation も droidxray-noop にします。',
        hash: "#react-native",
      },
      {
        name: "React NativeのOkHttpまたはKMP Ktorへフックを追加する",
        text: "React Native/Expoでは OkHttpClientProvider に DroidXRayOkHttp.interceptor() を追加してJS fetch/axiosをライブMockし、KMPではKtorのOkHttpエンジンへ1行追加します。",
        hash: "#react-native",
      },
      {
        name: "任意：FlutterのDart状態をMethodChannelで連携する",
        text: "MainActivity.kt の DroidXRay.registerCustomTool でRiverpod・Bloc・Dioの内部状態をMCPおよびブラウザへ公開します。",
        hash: "#flutter",
      },
      {
        name: "ブラウザまたはAIコーディングツールへ接続する",
        text: "adb forward tcp:18080 tcp:18080 で http://localhost:18080 を開くか、droidxray-mcp-bridge を接続します（Metro 8081と競合ゼロ）。",
        hash: "#connect",
      },
    ],
    h1: "React Native・Expo・Flutter・KMP・CapacitorのAndroidデバッグ",
    lead: "クロスプラットフォームのAndroidアプリも標準Androidプロセス上で動作し、SQLite・<code>SharedPreferences</code>・MMKV・サンドボックスファイル・<code>OkHttp</code> を利用します。<code>android/</code> に導入するだけで <strong>Release DEX &lt; 2 KB</strong> のままブラウザとMCP可視化が使えます。",
    matrixHeading: "フレームワーク別対応マトリクス",
    matrixCols: [
      "機能",
      "React Native (0.73+) & Expo",
      "Flutter (3.22+)",
      "Kotlin Multiplatform (KMP / CMP)",
      "Capacitor / Hybrid WebView",
    ],
    matrixRows: [
      [
        "<strong>SQLite＆<code>.db</code>出力</strong>",
        "自動：AsyncStorage（<code>RKStorage</code>）、<code>expo-sqlite</code>（<code>files/SQLite/</code>）、WatermelonDB、quick-sqlite、op-sqlite",
        "自動：<code>sqflite</code>（<code>databases/</code>）＆<code>drift</code>（<code>app_flutter/</code>）",
        "自動：Room KMP、SQLDelight（<code>AndroidSqliteDriver</code>）",
        "自動：<code>@capacitor-community/sqlite</code>",
      ],
      [
        "<strong>Key-Value（SP/DataStore/MMKV）</strong>",
        "自動SP；<code>react-native-mmkv</code> v4は1行初期化で編集可能",
        "自動 <code>FlutterSharedPreferences</code>・<code>mmkv</code>プラグイン",
        "自動 <code>multiplatform-settings</code>・MMKV；DataStoreは1行登録",
        "自動 <code>@capacitor/preferences</code>（<code>CapacitorStorage</code>）",
      ],
      [
        "<strong>サンドボックスファイル</strong>",
        "自動（<code>expo-file-system</code>、<code>react-native-fs</code>）",
        "自動（<code>path_provider</code>各領域）",
        "自動",
        "自動（<code>@capacitor/filesystem</code>）",
      ],
      [
        "<strong>通信解析＆ライブMock</strong>",
        "<strong>4行の<code>OkHttpClientProvider</code></strong>で全JS fetch/axios/XHRをMock可能",
        "Dart VM通信は <code>MethodChannel</code> カスタムツールでDioログを公開",
        "<strong>1行のKtor <code>OkHttp</code> インターセプター</strong>で全通信をMock可能",
        "WebViewはChromiumスタック；ネイティブOkHttpプラグインに対応",
      ],
      [
        "<strong>ライブ画面・UI階層＆操作</strong>",
        "ライブ画面 + Paper/Fabric View階層（<code>testID</code> → <code>testTag</code>）+ <code>ui_perform_action</code>",
        "ライブ <code>FlutterSurfaceView</code> 画面 + <strong>Flutterセマンティクス（<code>ui_dump_hierarchy</code>）</strong> + <code>ui_perform_action</code>",
        "ライブ画面 + <strong>100%ネイティブCompose Multiplatform</strong>階層 + <code>ui_perform_action</code>",
        "ライブWebView画面 + <code>ui_perform_action</code>；DOMは <code>chrome://inspect</code> と併用",
      ],
      [
        "<strong>ログ＆カスタムAIツール</strong>",
        "自動（<code>ReactNativeJS</code>＋ネイティブクラッシュ）＋カスタムツール",
        "自動（<code>flutter</code>ログ＋JNIクラッシュ）＋MethodChannelツール",
        "自動＋<code>registerCustomTool</code>",
        "自動（Chromiumコンソール）＋カスタムツール",
      ],
    ],
    rnHeading: "1. React Native（0.73+ / 新アーキテクチャ）＆Expo",
    rnLead:
      'React Native <code>0.77+</code>・Expo SDK <code>53+</code> は標準で Kotlin <code>2.0.21+</code> を搭載。RN <code>0.73–0.76</code> では <code>kotlinVersion = "2.0.21"</code> を指定してください。',
    rnHookLead:
      "<code>MainApplication.kt</code> に4行の <code>OkHttpClientProvider</code> を追加すると、CookieJarと10 MBキャッシュを維持したまま全JS <code>fetch()</code> / <code>axios</code> 通信をライブMockできます。",
    rnNotes: [
      "<code>AsyncStorage</code> はSQLite DB <code>RKStorage</code>（<code>catalystLocalStorage</code>テーブル）として自動検出されます。",
      "<code>react-native-mmkv</code> v4は <code>if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)</code> を1行足すとライブ編集できます。",
      "Metro（<code>8081</code>）とDroidXRay（<code>18080</code>）はポートが分離されており競合しません。",
    ],
    flutterHeading: "2. Flutter（3.22+）",
    flutterLead:
      "Kotlin <code>2.0.21+</code> を確認し、<code>profile</code> と <code>release</code> の両方に <code>droidxray-noop</code> を割り当てて <code>flutter run --profile</code> への影響を防ぎます。",
    flutterBridgeLead:
      "<code>sqflite</code>・<code>drift</code>（<code>app_flutter/</code>）・<code>FlutterSharedPreferences</code>・<code>mmkv</code>・<code>path_provider</code>・ライブ画面・<strong>Flutterセマンティクス（<code>ui_dump_hierarchy</code>）</strong>・プロセス内 <code>ui_perform_action</code>・Dartログが即利用可能。任意で <code>MethodChannel</code> 経由のカスタムMCPツールを追加できます。",
    kmpHeading: "3. Kotlin Multiplatform（KMP＆Compose Multiplatform）",
    kmpLead:
      "KMP・Compose MultiplatformではKotlin 2.0+、<code>AndroidComposeView</code>、Room KMP、SQLDelight、Ktor <code>OkHttp</code> がそのままネイティブ動作します。",
    capHeading: "4. Capacitor＆ハイブリッドWebView",
    capLead:
      "Capacitor AndroidプロジェクトではKotlinプラグイン追加すら不要で、<code>android/app/build.gradle</code> に2行追加するだけで <code>@capacitor/preferences</code>、<code>@capacitor-community/sqlite</code>、<code>@capacitor/filesystem</code>、ライブ画面、Chromiumコンソールを検査できます。",
    connectHeading: "5. ブラウザ＆AIコーディングツールへ接続",
  },
  benchmarks: {
    title: "実測フットプリント・遅延・Releaseゼロ影響ベンチマーク — DroidXRay",
    description:
      "DroidXRay v0.1.3の実測アーティファクトサイズ（116,443 B Web UI、+392 B / 0 B Release DEX）、CI強制予算、実行時SLO、ローカル再現コマンド。",
    ogImageAlt:
      "DroidXRay v0.1.3実測ベンチマーク：113.7 KiB Web UI、+392 B / 0 B Release DEX、CI強制SLO",
    breadcrumb: "ベンチマーク＆予算",
    aboutTopics: [
      "DroidXRay v0.1.3実測サイズ",
      "Android R8 Releaseゼロフットプリント検証",
      "内蔵WebコンソールGzip予算",
      "Androidメインスレッド起動SLO",
      "MCP 32 KB応答トランケーション保護",
    ],
    h1: "実測フットプリント・遅延・Releaseゼロ影響ベンチマーク",
    lead: "本ページでは <strong>v0.1.3ビルド出力から直接測定した実測バイト数</strong> と <strong>CI強制Gradle予算・アーキテクチャSLO</strong> を明確に分離して公開しています。すべてローカルで再現可能です。",
    measuredHeading: "1. 実測アーティファクトサイズ（v0.1.3ビルド）",
    measuredCols: ["成果物", "実測サイズ", "ハード予算", "余裕度・依存プロファイル"],
    measuredRows: [
      [
        "<code>web-console/dist/index.html.gz</code>（AAR内 <code>assets/droidxray/index.html.gzip</code>）",
        "<strong>116,443 B</strong>（113.71 KiB）",
        "&le; 184,320 B（180 KiB）",
        '<span class="pill">余裕 67,877 B</span>（予算の63.2%、gzipマジック <code>1f 8b</code> 検証済み）',
      ],
      [
        "<code>web-console/dist/index.html</code>（非圧縮単一HTML）",
        "<strong>399,185 B</strong>（389.83 KiB）",
        "単一ファイル完結",
        "外部CDNリクエストゼロ；7タブ・8言語・ライト＆ダーク内蔵",
      ],
      [
        "<code>tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs</code>",
        "<strong>23,266 B</strong>（22.72 KiB）",
        "npm実行依存ゼロ",
        '<span class="pill">依存0件</span>（<code>node:*</code> 標準モジュールのみ、Node &ge; 22.12.0）',
      ],
      [
        "<code>io.github.xuehua-s:droidxray:0.1.3</code> Debug AAR",
        "<strong>353,370 B</strong>（345.1 KiB）",
        "&le; 358,400 B（350 KiB）",
        "<code>kotlin-stdlib</code> と <code>startup-runtime</code> のみ；任意SDKは <code>compileOnly</code>",
      ],
      [
        "<code>io.github.xuehua-s:droidxray-noop:0.1.3</code> Release AAR",
        "<strong>8,345 B</strong>（8.1 KiB）",
        "ゼロ影響ゲート",
        "R8後の増分は <code>:sample-app</code> で <code>+392 B</code>、<code>:sample-barebone</code> で <code>0 B</code>",
      ],
    ],
    ciHeading: "2. CI強制予算＆Releaseゼロフットプリント検証",
    ciLead:
      "すべてのPR・リリースでR8有効の <code>:sample-app</code> と <code>:sample-barebone</code> に対し <code>VerifyReleaseZeroFootprintTask</code>、<code>VerifyWebConsoleSizeTask</code>、<code>VerifyNoopApiParityTask</code>、<code>VerifyMavenPomPurityTask</code> を実行します。",
    ciCols: ["不変条件", "CI強制閾値", "検証ゲート"],
    ciRows: [
      [
        "<strong>Release APK DEX増分</strong>（導入版 vs ベースライン）",
        "<strong>&lt; 2,048 B</strong>（実測 +392 B / 0 B）",
        "<code>VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES</code>",
      ],
      [
        "<strong>Release内部クラス漏洩</strong>",
        "<strong>0クラス</strong>（<code>io.droidxray.internal.*</code>）",
        "<code>dexdump</code>＋R8 <code>mapping.txt</code> 監査",
      ],
      [
        "<strong>Releaseマニフェスト純度</strong>",
        "<strong>Provider 0 · 追加INTERNET権限 0</strong>",
        "<code>aapt2</code> による <code>:sample-barebone</code> 統合マニフェスト検証",
      ],
      [
        "<strong>Debug＆Release AAR総サイズ</strong>",
        "<strong>&le; 358,400 B</strong>（&le; 350 KiB）",
        "<code>VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES</code>",
      ],
      [
        "<strong>内蔵WebコンソールGzipサイズ</strong>",
        "<strong>&le; 184,320 B</strong>（&le; 180 KiB）",
        "<code>VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES</code>",
      ],
      [
        "<strong>バイナリ公開API完全一致</strong>",
        "<strong>100%バイト一致</strong>",
        "<code>./gradlew verifyNoopApiParity</code>（Binary Compatibility Validator）",
      ],
    ],
    sloHeading: "3. 実行時遅延・メモリ・コンテキスト保護SLO",
    sloLead:
      "<code>docs/01-PRD-and-Scope.md</code>、<code>docs/04-Technical-Architecture.md</code>、<code>docs/07-Golden-Verification.md</code> にて定義されています。",
    sloCols: ["実行時指標", "上限 / 目標SLO", "アーキテクチャ機構"],
    sloRows: [
      [
        "<strong>コールド起動メインスレッド負荷</strong>",
        "<strong>&lt; 3 ms</strong>",
        "<code>DroidXRayInitializer</code> が初回フレーム後にバックグラウンドプールへ非同期起動",
      ],
      [
        "<strong>UI階層取得メインスレッド占有</strong>",
        "目標 <strong>&lt; 8 ms</strong> / 上限 <strong>1,500 ms</strong>",
        "メインスレッドは軽量スナップショットのみ、JSON変換は別スレッド実行",
      ],
      [
        "<strong>通信リングバッファメモリ上限</strong>",
        "<strong>200件</strong>＆<strong>4 MB</strong>上限",
        "本文1件あたり <code>256 KB</code> 上限、バイナリ媒体やSSEはゼロコピー除外",
      ],
      [
        "<strong>負荷テスト定常ヒープ増加</strong>",
        "<strong>&le; 8 MB</strong>",
        "200 KB通信×50並列＋25 QPSプローブを30秒間実行する負荷基準",
      ],
      [
        "<strong>クラッシュ証跡同期保存時間</strong>",
        "<strong>&lt; 5 ms</strong> 同期書込",
        "致命スタック・直近20ログ・失敗通信12件を保存後に既存ハンドラへ委譲",
      ],
      [
        "<strong>MCP単一応答サイズ上限</strong>",
        "<strong>&le; 32,768 UTF-8 B</strong>（32 KB）",
        "<code>McpOutputGuard</code> が <code>truncated: true</code> とカーソル付きで安全に分割",
      ],
    ],
    reproHeading: "4. 全計測をローカルで再現する",
    reproLead:
      "必要環境：<code>JDK 21</code>、<code>Android SDK 35</code>、<code>Node.js &gt;= 22.12.0</code>、<code>pnpm 10+</code>。",
  },
};
