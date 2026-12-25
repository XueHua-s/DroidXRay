export const PLATFORM_BENCH = {
  crossPlatform: {
    title: "React Native, Expo, Flutter, KMP & Capacitor Android Debugging — DroidXRay",
    description:
      "Debug React Native, Expo, Flutter, Kotlin Multiplatform (KMP), and Capacitor Android apps with DroidXRay MCP and browser workbench. Verified capability matrix and copy-paste Gradle & OkHttp recipes.",
    ogImageAlt:
      "DroidXRay cross-platform Android debugging guide for React Native, Expo, Flutter, Kotlin Multiplatform, and Capacitor",
    breadcrumb: "Cross-Platform Guide",
    aboutTopics: [
      "React Native Android debugging",
      "Expo OkHttpClientProvider mocking",
      "Flutter Android SQLite inspector",
      "Kotlin Multiplatform Compose debugging",
      "Capacitor Android storage inspector",
    ],
    howToName:
      "Debug React Native, Expo, Flutter, KMP, and Capacitor Apps on Android with DroidXRay",
    howToSteps: [
      {
        name: "Add DroidXRay Gradle dependencies to your Android module",
        text: 'Add debugImplementation("io.github.xuehua-s:droidxray:0.1.3") and releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3"), plus profileImplementation to droidxray-noop in Flutter.',
        hash: "#react-native",
      },
      {
        name: "Hook React Native OkHttpClientProvider or KMP Ktor OkHttp",
        text: "Wrap OkHttpClientProvider.createClientBuilder(this) with DroidXRayOkHttp.interceptor() in React Native/Expo to capture and live-mock JS fetch/axios calls, or attach it to Ktor's OkHttp engine in KMP.",
        hash: "#react-native",
      },
      {
        name: "Optional: bridge Flutter Dart state via MethodChannel",
        text: "Register DroidXRay.registerCustomTool in MainActivity.kt to expose live Riverpod, Bloc, or Dio state to both MCP and the browser dashboard.",
        hash: "#flutter",
      },
      {
        name: "Connect your desktop browser or MCP coding agent",
        text: "Run adb forward tcp:18080 tcp:18080 to open http://localhost:18080, or connect Claude Code / Cursor via droidxray-mcp-bridge alongside Metro with zero port conflicts.",
        hash: "#connect",
      },
    ],
    h1: "React Native, Expo, Flutter, KMP & Capacitor Android Debugging",
    lead: "Cross-platform Android apps run inside standard Android processes using Android SQLite files, <code>SharedPreferences</code>, MMKV, sandbox directories, <code>OkHttp</code>, and a live rendering surface. Add DroidXRay to <code>android/</code> for instant browser and MCP visibility with <strong>&lt; 2 KB Release DEX</strong>.",
    matrixHeading: "At-a-Glance Capability Matrix",
    matrixCols: [
      "Capability",
      "React Native (0.73+) & Expo",
      "Flutter (3.22+)",
      "Kotlin Multiplatform (KMP / CMP)",
      "Capacitor / Hybrid WebView",
    ],
    matrixRows: [
      [
        "<strong>SQLite &amp; 1-Click <code>.db</code> Export</strong>",
        "Auto: AsyncStorage (<code>RKStorage</code>), <code>expo-sqlite</code> (<code>files/SQLite/</code>), WatermelonDB, quick-sqlite, op-sqlite",
        "Auto: <code>sqflite</code> (<code>databases/</code>) &amp; <code>drift</code> (<code>app_flutter/</code>)",
        "Auto: Room KMP, SQLDelight (<code>AndroidSqliteDriver</code>)",
        "Auto: <code>@capacitor-community/sqlite</code>",
      ],
      [
        "<strong>Key-Value (SP / DataStore / MMKV)</strong>",
        "Auto SP; 1-line debug init for <code>react-native-mmkv</code> v4",
        "Auto <code>FlutterSharedPreferences</code> &amp; <code>mmkv</code> plugin",
        "Auto <code>multiplatform-settings</code> &amp; MMKV; 1-line DataStore",
        "Auto <code>@capacitor/preferences</code> (<code>CapacitorStorage</code>)",
      ],
      [
        "<strong>Sandbox Files</strong>",
        "Auto (<code>expo-file-system</code>, <code>react-native-fs</code>)",
        "Auto (<code>path_provider</code> Support / Temp / External)",
        "Auto",
        "Auto (<code>@capacitor/filesystem</code>)",
      ],
      [
        "<strong>Network &amp; Live Mock</strong>",
        "<strong>4-line <code>OkHttpClientProvider</code> hook</strong> captures &amp; mocks all JS fetch/axios/XHR",
        "Dart VM sockets; expose Dio logs via <code>MethodChannel</code> custom tool",
        "<strong>1-line Ktor <code>OkHttp</code> interceptor</strong> captures &amp; mocks all Ktor calls",
        "WebView uses Chromium stack; native OkHttp plugins work",
      ],
      [
        "<strong>Live Screen, UI Tree &amp; Actions</strong>",
        "Live screen + Paper/Fabric View tree (<code>testID</code> → <code>testTag</code>) + <code>ui_perform_action</code>",
        "Live <code>FlutterSurfaceView</code> screen + <strong>Flutter Semantics (<code>ui_dump_hierarchy</code>)</strong> + <code>ui_perform_action</code>",
        "Live screen + <strong>100% native Compose Multiplatform</strong> tree + <code>ui_perform_action</code>",
        "Live WebView screen + <code>ui_perform_action</code>; pair with <code>chrome://inspect</code> for DOM",
      ],
      [
        "<strong>Logs &amp; Custom AI Tools</strong>",
        "Auto (<code>ReactNativeJS</code> + native crashes) + custom tools",
        "Auto (<code>flutter</code> print logs + JNI crashes) + MethodChannel tool",
        "Auto + <code>registerCustomTool</code>",
        "Auto (Chromium console logs) + custom tools",
      ],
    ],
    rnHeading: "1. React Native (0.73+ / New Arch) & Expo",
    rnLead:
      'React Native <code>0.77+</code> and Expo SDK <code>53+</code> already ship Kotlin <code>2.0.21+</code>. On RN <code>0.73–0.76</code> set <code>kotlinVersion = "2.0.21"</code> in <code>android/build.gradle</code>; on Expo SDK <code>52</code> set <code>android.kotlinVersion=2.0.21</code>.',
    rnHookLead:
      "Capture and live-mock every JS <code>fetch()</code>, <code>axios</code>, and <code>XMLHttpRequest</code> call in <code>MainApplication.kt</code> while preserving React Native's cookie jar and 10 MB cache:",
    rnNotes: [
      "<code>AsyncStorage</code> auto-appears as SQLite DB <code>RKStorage</code> (<code>catalystLocalStorage</code> table).",
      "For <code>react-native-mmkv</code> v4, call <code>if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)</code> in <code>MainApplication.onCreate()</code> to edit keys live.",
      "Metro (<code>adb reverse tcp:8081 tcp:8081</code>) and DroidXRay (<code>adb forward tcp:18080 tcp:18080</code>) run side by side with zero port conflicts.",
    ],
    flutterHeading: "2. Flutter (3.22+)",
    flutterLead:
      "Ensure Kotlin is <code>2.0.21+</code> and map both <code>profile</code> and <code>release</code> build types to <code>droidxray-noop</code> so <code>flutter run --profile</code> stays uninstrumented:",
    flutterBridgeLead:
      "<code>sqflite</code>, <code>drift</code> (<code>app_flutter/</code>), <code>FlutterSharedPreferences</code>, <code>mmkv</code>, <code>path_provider</code>, live frames, <strong>Flutter Semantics (<code>ui_dump_hierarchy</code>)</strong>, in-process <code>ui_perform_action</code>, and Dart logs work immediately. Optionally bridge Riverpod/Bloc/Dio state into MCP via <code>MethodChannel</code>:",
    kmpHeading: "3. Kotlin Multiplatform (KMP & Compose Multiplatform)",
    kmpLead:
      "KMP & Compose Multiplatform run natively on Kotlin 2.0+, <code>AndroidComposeView</code>, Room KMP, SQLDelight, and Ktor <code>OkHttp</code>:",
    capHeading: "4. Capacitor & Hybrid WebView",
    capLead:
      "Capacitor Android shells work without even adding the Kotlin Gradle plugin — add the two Groovy dependency lines in <code>android/app/build.gradle</code> to inspect <code>@capacitor/preferences</code>, <code>@capacitor-community/sqlite</code>, <code>@capacitor/filesystem</code>, live WebView frames, and Chromium console logs.",
    connectHeading: "5. Connect Browser & AI Coding Tools",
  },
  benchmarks: {
    title: "Verified Footprint, Latency & Release Zero-Impact Benchmarks — DroidXRay",
    description:
      "Measured artifact sizes and CI-enforced Release zero-footprint, AAR size, main-thread startup, memory ceiling, and MCP payload budgets for DroidXRay v0.1.3, with exact reproduction commands.",
    ogImageAlt:
      "DroidXRay v0.1.3 verified benchmarks: 113.7 KiB Web UI, +392 B / 0 B Release DEX delta, and CI-enforced runtime SLOs",
    breadcrumb: "Verified Benchmarks & Budgets",
    aboutTopics: [
      "DroidXRay v0.1.3 artifact sizes",
      "Android R8 Release zero-footprint verification",
      "Embedded Web Console gzip budget",
      "Android main-thread startup SLO",
      "MCP payload truncation guardrails",
    ],
    h1: "Verified Footprint, Latency & Release Zero-Impact Benchmarks",
    lead: "This page strictly separates <strong>directly measured v0.1.3 build artifacts</strong> from <strong>CI-enforced Gradle hard budgets and architecture SLOs</strong>. Every number below is backed by repository build outputs, Gradle verification constants, or specification contracts.",
    measuredHeading: "1. Measured Artifact Sizes (v0.1.3 Workspace Build)",
    measuredCols: ["Artifact", "Measured Size", "Hard Budget", "Headroom / Dependency Profile"],
    measuredRows: [
      [
        "<code>web-console/dist/index.html.gz</code> (AAR <code>assets/droidxray/index.html.gzip</code>)",
        "<strong>116,443 B</strong> (113.71 KiB)",
        "&le; 184,320 B (180 KiB)",
        '<span class="pill">67,877 B headroom</span> (63.2% of budget; gzip magic <code>1f 8b</code>)',
      ],
      [
        "<code>web-console/dist/index.html</code> (uncompressed single-file HTML)",
        "<strong>399,185 B</strong> (389.83 KiB)",
        "Single-file bundle",
        "Zero external CDN requests; 7 tabs, 8 languages, Light &amp; Dark themes",
      ],
      [
        "<code>tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs</code>",
        "<strong>23,266 B</strong> (22.72 KiB)",
        "Zero npm runtime deps",
        '<span class="pill">0 runtime deps</span> (<code>node:*</code> built-ins only, Node &ge; 22.12.0)',
      ],
      [
        "<code>io.github.xuehua-s:droidxray:0.1.3</code> Debug AAR",
        "<strong>353,370 B</strong> (345.1 KiB)",
        "&le; 358,400 B (350 KiB)",
        "Strictly <code>kotlin-stdlib</code> + <code>startup-runtime</code>; optional SDKs <code>compileOnly</code>",
      ],
      [
        "<code>io.github.xuehua-s:droidxray-noop:0.1.3</code> Release AAR",
        "<strong>8,345 B</strong> (8.1 KiB)",
        "Zero-footprint gate",
        "<code>+392 B</code> on <code>:sample-app</code>, <code>0 B</code> on <code>:sample-barebone</code> after R8",
      ],
    ],
    ciHeading: "2. CI-Enforced Hard Budgets & Release Zero-Footprint Gates",
    ciLead:
      "Every PR and release runs <code>VerifyReleaseZeroFootprintTask</code>, <code>VerifyWebConsoleSizeTask</code>, <code>VerifyNoopApiParityTask</code>, and <code>VerifyMavenPomPurityTask</code> against both <code>:sample-app</code> and <code>:sample-barebone</code> with R8 enabled:",
    ciCols: ["Invariant", "CI-Enforced Threshold", "Enforcing Gate"],
    ciRows: [
      [
        "<strong>Release APK DEX Delta</strong> (integrated vs baseline)",
        "<strong>&lt; 2,048 B</strong> (measured +392 B / 0 B)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES</code>",
      ],
      [
        "<strong>Release Internal Class Leakage</strong>",
        "<strong>0 classes</strong> (<code>io.droidxray.internal.*</code>)",
        "<code>dexdump</code> + R8 <code>mapping.txt</code> audit",
      ],
      [
        "<strong>Release Manifest Purity</strong>",
        "<strong>0 providers · 0 added INTERNET</strong>",
        "<code>aapt2</code> merged manifest check on <code>:sample-barebone</code>",
      ],
      [
        "<strong>Debug &amp; Release AAR Total Size</strong>",
        "<strong>&le; 358,400 B</strong> (&le; 350 KiB)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES</code>",
      ],
      [
        "<strong>Embedded Web Console Gzip Size</strong>",
        "<strong>&le; 184,320 B</strong> (&le; 180 KiB)",
        "<code>VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES</code>",
      ],
      [
        "<strong>Binary Public API Parity</strong>",
        "<strong>100% byte-identical</strong>",
        "<code>./gradlew verifyNoopApiParity</code> (Binary Compatibility Validator)",
      ],
    ],
    sloHeading: "3. Runtime Latency, Memory & Context Guardrail SLOs",
    sloLead:
      "Defined in <code>docs/01-PRD-and-Scope.md</code>, <code>docs/04-Technical-Architecture.md</code>, and <code>docs/07-Golden-Verification.md</code>:",
    sloCols: ["Runtime Dimension", "Hard Budget / Target SLO", "Architectural Mechanism"],
    sloRows: [
      [
        "<strong>Cold Startup Main-Thread Cost</strong>",
        "<strong>&lt; 3 ms</strong>",
        "<code>DroidXRayInitializer</code> defers startup to background pool after first frame",
      ],
      [
        "<strong>UI Hierarchy Main-Thread Hop</strong>",
        "<strong>&lt; 8 ms</strong> target / <strong>1,500 ms</strong> timeout",
        "Minimal View + Compose snapshot on main thread; JSON serialization off main thread",
      ],
      [
        "<strong>Network Ring Buffer Ceiling</strong>",
        "<strong>200 records</strong> &amp; <strong>4 MB</strong> cap",
        "<code>256 KB</code> per-body cap; zero-copy skip on binary media &amp; SSE streams",
      ],
      [
        "<strong>Stress Steady-State Heap Growth</strong>",
        "<strong>&le; 8 MB</strong>",
        "50 concurrent 200 KB HTTP streams + 25 QPS concurrent probes for 30s",
      ],
      [
        "<strong>Post-Crash Snapshot Write Time</strong>",
        "<strong>&lt; 5 ms</strong> synchronous",
        "Persists fatal stack trace, 20 single-PID logs &amp; 12 failed requests before delegating",
      ],
      [
        "<strong>MCP Single-Tool Response Cap</strong>",
        "<strong>&le; 32,768 UTF-8 B</strong> (32 KB)",
        "<code>McpOutputGuard</code> truncates structurally with <code>truncated: true</code> &amp; cursors",
      ],
    ],
    reproHeading: "4. Reproduce Every Measurement Locally",
    reproLead:
      "Requires <code>JDK 21</code>, <code>Android SDK 35</code>, <code>Node.js &gt;= 22.12.0</code>, and <code>pnpm 10+</code>:",
  },
};
