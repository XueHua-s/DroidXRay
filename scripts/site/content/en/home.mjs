export const HOME = {
  ui: {
    siteDesc:
      "Drop-in Android Debug runtime embedding a 15-tool MCP Streamable HTTP server and 113 KB desktop browser inspector with zero Release footprint.",
    appAltName: "In-Process Android MCP Server & Local Web Inspector",
    appSubCategory: "Android Debugging & MCP Server",
    browserReq: "Any modern desktop browser (Chrome, Safari, Edge, Firefox)",
    llmsFullTitle: "Full plain-text documentation for AI agents",
    primaryNavLabel: "Primary navigation",
    breadcrumbLabel: "Breadcrumb",
    languageLabel: "Switch language",
    languagesFooterLabel: "Languages",
    nav: {
      overview: "Overview",
      liveDemo: "Live Demo",
      alternatives: "Alternatives",
      aiAgents: "AI Agents",
      crossPlatform: "Cross-Platform",
      benchmarks: "Benchmarks",
    },
    starCta: "Star on GitHub",
    tryDemoCta: "Try Live Demo",
    quickInstallCta: "30s Quick Install",
    copyLabel: "Copy",
    copiedLabel: "Copied",
    closeLabel: "Close",
    modalTitle: "30-Second Quick Install",
    modalSub:
      "Drop 2 Gradle lines into your Android app and connect your browser or AI coding agent.",
    modalSteps: [
      "1. Add Gradle dependencies (app/build.gradle.kts)",
      "2. Connect Claude Code, Cursor, or Direct MCP HTTP",
      "3. Optional: install the official droidxray-debug Agent Skill",
      "4. Open the built-in browser dashboard",
    ],
    footerMeta: "DroidXRay v0.1.3 · Apache-2.0 · MCP ID",
    datasetName: "DroidXRay Live Sandbox Scenarios Catalog",
    datasetDesc:
      "Machine-readable catalog of 4 interactive Android debugging scenarios (OkHttp 401 mock, Room SQLite repair, Compose UI layout, crash forensics) with AI prompts.",
    helpLabels: [
      "Compact AI docs index (llms.txt)",
      "Full plain-text reference (llms-full.txt)",
      "MCP Registry manifest (server.json)",
    ],
  },
  scenarios: [
    {
      id: "login-401",
      label: "Login 401 Live Mock",
      hint: "OkHttp + MMKV",
    },
    {
      id: "room-dirty-data",
      label: "Room/SQLite Repair",
      hint: "Inline SQL edit",
    },
    {
      id: "compose-inspector",
      label: "Compose UI Inspector",
      hint: "Live screen + bounds",
    },
    {
      id: "crash-forensics",
      label: "Crash Forensics",
      hint: "Post-crash replay",
    },
  ],
  overview: {
    title: "DroidXRay — In-Process Android MCP Server & Local Web Inspector",
    description:
      "Drop-in Android Debug runtime embedding a 15-tool MCP server and 113 KB browser inspector for OkHttp live mocking, Room/SQLite/SQLCipher, DataStore/MMKV, and View/Compose/Flutter UI with < 2 KB Release DEX.",
    ogImageAlt:
      "DroidXRay overview: 15-tool in-process Android MCP server and built-in desktop browser debug workbench",
    keywords:
      "Android MCP server, Android browser inspector, OkHttp live mock, Room SQLite viewer, SQLCipher inspector, DataStore MMKV editor, Jetpack Compose Flutter semantics inspector, Claude Code Android debugging, Cursor Android MCP",
    featureList: [
      "15 built-in MCP Streamable HTTP tools (including in-process ui_perform_action) for Claude Code, Cursor, Windsurf, Codex, and Claude Desktop",
      "113.7 KiB single-file desktop browser inspector replacing Android-Debug-Database, Stetho, Chucker, and Flipper",
      "OkHttp payload capture and live status/body/delay API mocking without rebuilding",
      "Room, SQLite (auto-discovered across databases/, files/, and app_flutter/), and SQLCipher schema inspection, SQL query/mutation, inline edits, and 1-click .db export",
      "Unified SharedPreferences, Jetpack DataStore, and Tencent MMKV live key-value inspection and editing",
      "Live PixelCopy screen streaming with fused View, Jetpack Compose, and Flutter semantics, in-process UI actions, and persisted post-crash snapshots",
    ],
    eyebrow: "MCP Streamable HTTP · Built-in Browser Inspector · Apache-2.0",
    h1: "In-Process Android MCP Server & Local Web Inspector",
    lead: "Give both your <strong>desktop browser</strong> and <strong>AI coding agents</strong> (Claude Code, Cursor, Windsurf, Codex) X-ray access inside any running Android Debug app. Inspect OkHttp <code>401/500</code> payloads, inject live API mocks without rebuilding, edit Room/SQLite/SQLCipher tables and <code>SharedPreferences</code>/DataStore/MMKV keys, and inspect &amp; drive live <code>View</code> + Compose + Flutter UI — no root, zero desktop install, <code>&lt; 2 KB</code> Release DEX.",
    bookmarkMicro:
      "No Android phone plugged in right now? Launch the zero-phone sandbox above or Star on GitHub for your next debug session.",
    stats: [
      {
        value: "15 Tools · 7 Tabs",
        label: "Unified MCP server (/mcp) & browser workbench",
      },
      {
        value: "113.7 KiB",
        label: "Measured single-file gzipped Web UI (<= 180 KiB budget)",
      },
      {
        value: "< 2 KB DEX",
        label: "CI-verified Release delta (+392 B / 0 B via droidxray-noop)",
      },
      {
        value: "API 23+ · Kotlin 2.0+",
        label: "Zero third-party HTTP, JSON, or NDK transitive deps",
      },
    ],
    demoAlt:
      "Interactive DroidXRay browser workbench demo showing OkHttp 401 mocking, Room SQLite editing, MMKV keys, and live Compose screen inspection",
    demoCaption:
      "Click the preview or pick a scenario below to open the live zero-phone browser sandbox instantly.",
    goalsHeading: "Your Goal → Where to Start",
    goalsLead:
      "Whether you debug visually in Chrome/Safari with zero AI tools or pair with Claude Code and Cursor over MCP, DroidXRay fits in one drop-in runtime.",
    goalsCols: ["Your Goal", "Where to Start"],
    goalsRows: [
      [
        "<strong>No AI / MCP needed — just replace Android-Debug-Database, Stetho, Chucker &amp; Flipper in a desktop browser</strong>",
        "Add the 2 Gradle lines, run <code>adb forward tcp:18080 tcp:18080</code>, and open <code>http://localhost:18080</code> for modern SQLite/Room, MMKV/DataStore, OkHttp mocking, files, live screen, and logs.",
      ],
      [
        "<strong>Let Claude Code, Cursor, Windsurf, or Codex inspect live app state &amp; fix bugs directly</strong>",
        "Connect <code>droidxray-mcp-bridge</code> (auto <code>adb forward</code> + crash reconnect) and install <code>npx skills add XueHua-s/DroidXRay</code>. See the AI Agents Guide.",
      ],
      [
        "<strong>Debug React Native, Expo, Flutter, Kotlin Multiplatform, or Capacitor on Android</strong>",
        "Drop DroidXRay into <code>android/</code> to auto-discover AsyncStorage/<code>expo-sqlite</code>/<code>sqflite</code>/<code>drift</code>/SQLDelight, inspect Flutter Semantics &amp; run <code>ui_perform_action</code>, edit MMKV/files, and mock RN <code>OkHttpClientProvider</code> calls.",
      ],
      [
        "<strong>No phone plugged in — evaluate every tab &amp; MCP tool in 3 seconds</strong>",
        "Launch the zero-phone <strong>Live Demo</strong> with 4 preloaded realistic scenarios (401 login mock, Room dirty row, Compose bounds, crash forensics).",
      ],
      [
        "<strong>Verify Release APK zero-footprint &amp; R8 safety before adding to production repos</strong>",
        "Inspect measured v0.1.3 bytes (<code>+392 B</code> / <code>0 B</code> Release DEX, <code>345 KB</code> Debug AAR) and local Gradle audit commands in Benchmarks.",
      ],
    ],
    quickHeading: "30-Second Quickstart",
    quickLead:
      "Requires Android 6.0+ (<code>API 23+</code>) and Kotlin <code>2.0+</code>. AndroidX App Startup starts DroidXRay asynchronously after the first frame on <code>127.0.0.1:18080</code> (auto-stepping <code>18081..18099</code> if busy).",
    quickSteps: [
      {
        title: "1. Add 2 Gradle Lines & Optional OkHttp Interceptor",
        body: "Use <code>droidxray</code> in Debug and <code>droidxray-noop</code> in Release for byte-identical APIs with zero production overhead.",
        snippetKey: "gradle",
      },
      {
        title: "2. Connect Claude Code, Cursor, Windsurf, or Codex (Optional)",
        body: "<code>droidxray-mcp-bridge@0.1.3</code> (zero npm deps, Node &gt;= 22.12.0) runs <code>adb forward</code> automatically and replays MCP sessions across app crashes.",
        snippetKey: "mcpQuick",
      },
      {
        title: "3. Open the Built-In Desktop Browser Workbench",
        body: "Works with or without any AI tool — inspect live traffic, databases, key-value stores, sandbox files, screen &amp; UI hierarchy, and logs in any browser.",
        snippetKey: "browser",
      },
    ],
    capHeading: "15 Built-In MCP Tools & 7 Browser Tabs",
    capLead:
      "Your browser workbench and AI coding assistant read the exact same live in-process state across six domains, plus custom actions via <code>DroidXRay.registerCustomTool(...)</code>.",
    capCols: [
      "Domain",
      "Browser Workbench Tab (localhost:18080)",
      "Built-In MCP Tools (POST /mcp)",
    ],
    capRows: [
      [
        "<strong>Overview &amp; Custom Tools</strong>",
        "PID, foreground Activity, heap gauge, probe badges &amp; custom action runner",
        "<code>app_get_overview</code> + <code>registerCustomTool</code>",
      ],
      [
        "<strong>Network &amp; Live Mock</strong>",
        "Real-time SSE waterfall, JSON viewer, status/body/delay override rules",
        "<code>network_list_recent</code>, <code>network_get_detail</code>, <code>network_upsert_mock_rule</code>, <code>network_remove_mock_rules</code>",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "Auto-discovery (<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>), DDL viewer, SQL console, inline edits &amp; 1-click <code>.db</code> export",
        "<code>db_inspect_schema</code>, <code>db_execute_query</code>, <code>db_execute_mutation</code>",
      ],
      [
        "<strong>Key-Value Storage</strong>",
        "Unified search &amp; live editing for SharedPreferences, DataStore &amp; Tencent MMKV",
        "<code>kv_list_stores_and_keys</code>, <code>kv_mutate_entry</code>",
      ],
      [
        "<strong>Sandbox Files</strong>",
        "Browse <code>filesDir</code>/<code>cacheDir</code>, preview, download &amp; 32 MB drag-drop upload",
        "<code>fs_list_or_read</code>, <code>fs_write_or_delete</code>",
      ],
      [
        "<strong>Live Screen, UI Layout &amp; Actions</strong>",
        "Live PixelCopy WebP screen with interactive View, Compose &amp; Flutter semantics",
        "<code>ui_dump_hierarchy</code>, <code>ui_perform_action</code>",
      ],
      [
        "<strong>App Logs &amp; Crash Clues</strong>",
        "Single-PID logs plus persisted fatal stack trace &amp; last 12 failed requests",
        "<code>logs_query_recent</code> (<code>includeLastCrash = true</code>)",
      ],
    ],
    cmpHeading: "How DroidXRay Compares",
    cmpLead:
      "Built as a zero-install modern successor to Android-Debug-Database and Stetho — plus native MCP for AI agents.",
    cmpCols: [
      "Capability",
      "DroidXRay v0.1.3",
      "Android-Debug-DB / Stetho / Flipper",
      "External ADB MCPs",
    ],
    cmpRows: [
      [
        "<strong>Browser Workbench</strong>",
        "113.7 KiB built-in UI (0 desktop install, 8 languages)",
        "Unmaintained/archived or heavy Electron + C++ deps",
        "CLI / host only (no visual DB/KV/network dashboard)",
      ],
      [
        "<strong>AI MCP &amp; Live Mocking</strong>",
        "15 in-process tools (incl. UI actions) + live OkHttp mocks (no rebuild)",
        "No MCP server; view-only network capture",
        "Cross-app taps &amp; screenshots; cannot see HTTP or mock APIs",
      ],
      [
        "<strong>Room, SQLCipher &amp; MMKV</strong>",
        "Auto Room/SQLite + SQLCipher + DataStore + MMKV",
        "Unencrypted SQLite &amp; SharedPreferences only",
        "Requires root or fragile shell workarounds",
      ],
      [
        "<strong>Release APK Impact</strong>",
        "Measured +392 B / 0 B DEX via droidxray-noop + R8",
        "Native C++/SoLoader or legacy Debug-only libs",
        "Zero APK bytes (pairs well with DroidXRay)",
      ],
    ],
    cmpLinkText: "Read the full 7-tool comparison & honest decision guide →",
    safetyHeading: "Safety, Isolation & Footprint Guarantees",
    safetyCards: [
      {
        title: "Zero Production Footprint",
        body: "<code>droidxray-noop:0.1.3</code> provides 100% binary-identical Kotlin APIs with zero sockets, threads, reflection, file I/O, or manifest entries. CI enforces <code>&lt; 2 KB</code> DEX delta after R8.",
      },
      {
        title: "Zero Dependency Conflicts",
        body: "Runtime dependencies are strictly <code>kotlin-stdlib</code> and <code>androidx.startup:startup-runtime</code>. Embedded HTTP/SSE runs on <code>ServerSocket</code> + Android <code>org.json</code>; optional probes use <code>compileOnly</code> facades.",
      },
      {
        title: "Loopback & Redaction Guardrails",
        body: "Binds <code>127.0.0.1</code> by default with <code>Host</code>/<code>Origin</code> DNS-rebinding defense (<code>403</code>), opt-in 128-bit LAN Bearer auth, pre-storage token masking, canonical paths, and SQL write guards.",
      },
      {
        title: "LLM Context & Main-Thread Caps",
        body: "Post-first-frame startup (<code>&lt; 3 ms</code> SLO), <code>4 MB</code> network ring-buffer cap, and <code>&lt;= 32 KB</code> MCP payload truncation with pagination cursors keep both your app and AI fast.",
      },
    ],
    guidesHeading: "Documentation & Guides",
    guidesCards: [
      {
        kind: "alternatives",
        title: "Tool Comparison & Alternatives →",
        body: "Objective comparison vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor, and external ADB MCP servers.",
      },
      {
        kind: "ai-agents",
        title: "AI Coding Agents Setup & Playbooks →",
        body: "Copy-paste MCP configs for Claude Code, Cursor, Windsurf, Codex & Claude Desktop, Agent Skill install, and triage playbooks.",
      },
      {
        kind: "cross-platform",
        title: "Cross-Platform Android Debugging →",
        body: "Capability matrix and recipes for React Native, Expo, Flutter, Kotlin Multiplatform (KMP/CMP), and Capacitor.",
      },
      {
        kind: "benchmarks",
        title: "Verified Benchmarks & CI Budgets →",
        body: "Measured v0.1.3 artifact bytes, CI-enforced Release zero-footprint assertions, runtime SLOs, and reproduction commands.",
      },
    ],
    machineCallout:
      '<strong>Machine-readable docs for AI agents &amp; RAG:</strong> <a href="/llms.txt"><code>llms.txt</code></a> · <a href="/llms-full.txt"><code>llms-full.txt</code></a> · <a href="/server.json"><code>server.json</code></a> · <a href="/demo/catalog.json"><code>/demo/catalog.json</code></a>.',
    faqHeading: "Frequently Asked Questions",
    faq: [
      {
        q: "Can I use DroidXRay purely as a browser debugger without Claude Code or MCP?",
        a: "Yes. DroidXRay works completely standalone as a modern, zero-install desktop browser replacement for Android-Debug-Database, Stetho, Chucker, and Flipper. Add the two Gradle lines, run adb forward tcp:18080 tcp:18080, and open http://localhost:18080 to inspect OkHttp traffic and mocks, Room/SQLite/SQLCipher tables, SharedPreferences/DataStore/MMKV keys, sandbox files, live screen, and logs.",
      },
      {
        q: "What makes DroidXRay different from external adb MCP servers?",
        a: "External adb MCP servers operate outside the app using screenshots, uiautomator XML, and noisy system-wide Logcat. DroidXRay runs inside your Android Debug process so AI coding tools can inspect OkHttp 401/500 JSON payloads, inject live HTTP mock rules without rebuilding, query Room/SQLite/SQLCipher databases (across databases/, files/, and app_flutter/) and SharedPreferences/DataStore/MMKV keys, read fused View, Jetpack Compose, and Flutter semantics, run in-process taps/swipes/text input via ui_perform_action, and retrieve persisted post-crash snapshots.",
      },
      {
        q: "Does DroidXRay bloat Release APKs or cause dependency conflicts?",
        a: "No. In Release builds, io.github.xuehua-s:droidxray-noop:0.1.3 provides 100% binary-identical Kotlin APIs with zero sockets, threads, reflection, file I/O, or AndroidManifest permissions, measuring +392 B on sample-app and 0 B on sample-barebone after R8. The Debug AAR depends only on kotlin-stdlib and androidx.startup:startup-runtime, with optional integrations isolated behind compileOnly facades.",
      },
      {
        q: "Does DroidXRay support React Native, Expo, Flutter, Kotlin Multiplatform, and Capacitor?",
        a: "Yes. Cross-platform Android apps run inside standard Android processes, so SQLite databases (AsyncStorage RKStorage, files/SQLite/ expo-sqlite, sqflite, app_flutter/ drift, SQLDelight), SharedPreferences/MMKV, sandbox files, logs, live screen capture, Flutter Semantics (ui_dump_hierarchy), and in-process ui_perform_action work immediately. A 4-line OkHttpClientProvider hook captures and live-mocks React Native fetch/axios requests, and a 1-line Ktor OkHttp interceptor covers Kotlin Multiplatform.",
      },
      {
        q: "How does DroidXRay keep localhost and LAN debugging secure?",
        a: "DroidXRay binds strictly to 127.0.0.1 by default and enforces Host and Origin checks (returning HTTP 403) to block browser DNS-rebinding attacks. Optional LAN access requires explicit allowLanAccess = true and validates a random 128-bit Bearer token on every non-loopback request, while sensitive Authorization/Cookie headers are masked before storage.",
      },
    ],
  },
};
