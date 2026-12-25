export const COMPARE_AGENTS = {
  alternatives: {
    title: "DroidXRay vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor & ADB MCPs",
    description:
      "Objective comparison of DroidXRay vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor, and external ADB MCP servers across MCP support, OkHttp live mocking, Room/MMKV/DataStore, and Release DEX footprint.",
    ogImageAlt:
      "DroidXRay comparison matrix vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor, and ADB MCPs",
    breadcrumb: "Alternatives & Comparison",
    aboutTopics: [
      "Android debugger comparison",
      "Android-Debug-Database alternative",
      "Flipper and Stetho replacement",
      "OkHttp live API mocking",
      "Android MCP server",
    ],
    h1: "DroidXRay vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor & External ADB MCPs",
    lead: "Android debugging tools solve different problems: on-device QA overlays, desktop IDE inspectors, external UI click automation, and in-process AI/browser inspection. Below is an objective side-by-side matrix and an honest guide on when to pick each tool.",
    matrixHeading: "Side-by-Side Capability Matrix",
    matrixCols: [
      "Capability",
      "DroidXRay (v0.1.3)",
      "External ADB MCPs",
      "WormaCeptor",
      "Android-Debug-DB",
      "Chucker",
      "Flipper",
      "Stetho",
    ],
    matrixRows: [
      [
        "<strong>AI MCP Server</strong>",
        '<span class="pill">15 in-process tools</span> (incl. <code>ui_perform_action</code>) + auto adb forward &amp; crash reconnect',
        "External cross-app taps, screenshots &amp; Logcat only",
        "No built-in MCP",
        "No",
        "No",
        "No",
        "No",
      ],
      [
        "<strong>Network &amp; Live Mock</strong>",
        "Full OkHttp payloads + <strong>live status/body/delay mocks</strong>",
        "Cannot see in-process HTTP calls",
        "On-device OkHttp capture",
        "No",
        "On-device OkHttp capture (view-only)",
        "Desktop plugin (view-only)",
        "Chrome DevTools (archived)",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "Auto-discovery (<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>) + SQLCipher + inline edit + 1-click <code>.db</code> export",
        "Needs root or fragile shell pipes",
        "On-device DB inspector",
        "Unencrypted SQLite only (unmaintained)",
        "No",
        "Desktop DB plugin",
        "Unencrypted SQLite via DevTools",
      ],
      [
        "<strong>Key-Value Storage</strong>",
        "SharedPreferences + Jetpack DataStore + <strong>Tencent MMKV</strong>",
        "No",
        "SP / DataStore",
        "SharedPreferences only",
        "No",
        "SharedPreferences plugin",
        "SharedPreferences only",
      ],
      [
        "<strong>Live Screen, UI Tree &amp; Actions</strong>",
        "Live WebP screen + fused View, <strong>Compose &amp; Flutter</strong> semantics + <code>ui_perform_action</code>",
        "Slow uiautomator XML; misses Compose/Flutter tags",
        "On-device Compose overlay",
        "No",
        "No",
        "Layout plugin (deprecated in RN)",
        "Legacy View tree only",
      ],
      [
        "<strong>Post-Crash Clues</strong>",
        "Persists fatal stack trace, 20 single-PID logs &amp; 12 failed requests",
        "Buried in system-wide Logcat",
        "On-device crash viewer",
        "No",
        "Throwable notifications",
        "Session drops on crash",
        "Session drops on crash",
      ],
      [
        "<strong>UI / Desktop Setup</strong>",
        "<strong>113.7 KiB browser workbench</strong> (0 install, 8 languages)",
        "CLI / AI host only",
        "Phone overlay UI",
        "Browser UI (outdated)",
        "Phone notification + Activity",
        "Heavy Electron desktop app",
        "Legacy chrome://inspect",
      ],
      [
        "<strong>Deps &amp; Release Impact</strong>",
        "kotlin-stdlib + startup-runtime only; <strong>&lt; 2 KB Release DEX</strong>",
        "Zero app dependency",
        "Compose UI deps in Debug; no-op available",
        "Debug-only AAR",
        "Room + UI deps in Debug; no-op available",
        "SoLoader / C++ native deps",
        "Archived (2021)",
      ],
    ],
    decisionHeading: "When to Choose Which Tool (Honest Decision Guide)",
    decisionCards: [
      {
        title: "Choose DroidXRay when…",
        items: [
          "You want a modern zero-install 113 KB desktop browser workbench to replace Android-Debug-Database, Stetho, and Flipper.",
          "You use Claude Code, Cursor, Windsurf, or Codex and want AI to read real 401/500 payloads, Room/SQLCipher rows, MMKV/DataStore keys, and Compose tags.",
          "You need live OkHttp API mocking without rebuilding and a CI-verified < 2 KB Release DEX footprint with zero transitive dependency conflicts.",
        ],
      },
      {
        title: "Pair with External ADB MCPs when…",
        items: [
          "You need system-level actions outside your app window — such as OS permission dialogs, system settings, notifications, or installing APKs across multiple apps.",
          "Best pattern: use DroidXRay's in-process ui_perform_action and probes inside your app while pairing external adb for cross-app or OS-level flows.",
        ],
      },
      {
        title: "Choose Chucker or WormaCeptor when…",
        items: [
          "Chucker: QA engineers or PMs test standalone Debug builds away from a laptop and need quick phone notifications to share HTTP logs.",
          "WormaCeptor: you prefer an on-device Jetpack Compose overlay inside the phone screen rather than a desktop browser workbench or MCP.",
        ],
      },
      {
        title: "Why teams migrate off Android-Debug-Database, Stetho & Flipper",
        items: [
          "Android-Debug-Database & Stetho have been unmaintained/archived for years and lack DataStore, MMKV, Compose semantics, SQLCipher, live mocking, and MCP.",
          "Flipper requires maintaining a desktop Electron app and C++/SoLoader native libraries that frequently conflict with modern Android and React Native builds.",
        ],
      },
    ],
    faqHeading: "Comparison FAQ",
    faq: [
      {
        q: "What is the best modern replacement for Android-Debug-Database and Stetho?",
        a: "DroidXRay is a direct modern successor to Android-Debug-Database (unmaintained for 6+ years) and Stetho (archived). It serves a built-in 113 KB desktop browser workbench at http://localhost:18080 supporting Room/SQLite, SQLCipher via DroidXRaySqlite, 1-click .db export, SharedPreferences, Jetpack DataStore, Tencent MMKV, OkHttp live mocking, sandbox files, View/Compose/Flutter UI inspection, and 15 MCP tools with < 2 KB Release DEX impact.",
      },
      {
        q: "Should I use DroidXRay instead of Flipper or Chucker?",
        a: "Choose DroidXRay if you want AI coding agent MCP integration, live OkHttp API mocking without rebuilding, unified Room/DataStore/MMKV inspection, and a desktop browser workbench with zero desktop Electron app or C++/SoLoader dependencies. Keep Chucker when QA testers need pure on-device phone notifications with no laptop attached.",
      },
      {
        q: "How does DroidXRay compare to WormaCeptor and external ADB MCP servers?",
        a: "WormaCeptor focuses on an on-device Jetpack Compose debug overlay running inside the phone UI, whereas DroidXRay exposes a zero-dependency desktop browser workbench (zero Compose or SQLite transitive deps) plus a 15-tool MCP server with live OkHttp mocking, Tencent MMKV, SQLCipher, Flutter semantics, and in-process ui_perform_action. External ADB MCP servers remain useful for OS permission dialogs and cross-app automation alongside DroidXRay.",
      },
    ],
    ctaCallout:
      "Ready to evaluate without a phone? Try the interactive Live Demo or jump to the AI Agents Setup Guide.",
  },
  aiAgents: {
    title:
      "Android Debugging with Claude Code, Cursor, Windsurf, Codex & Claude Desktop — DroidXRay",
    description:
      "Connect Claude Code, Cursor, Windsurf, OpenAI Codex, and Claude Desktop to DroidXRay via MCP. Includes droidxray-mcp-bridge configs, the droidxray-debug Agent Skill, and OkHttp/Room/MMKV/crash playbooks.",
    ogImageAlt:
      "DroidXRay AI coding agents guide: MCP setup for Claude Code, Cursor, Windsurf, OpenAI Codex, and Claude Desktop",
    breadcrumb: "AI Coding Agents Guide",
    aboutTopics: [
      "Claude Code Android MCP",
      "Cursor Android debugging",
      "droidxray-mcp-bridge setup",
      "OkHttp 401 triage playbook",
      "Post-crash forensic debugging",
    ],
    howToName:
      "Debug Running Android Apps with Claude Code, Cursor, Windsurf, Codex, and Claude Desktop",
    howToSteps: [
      {
        name: "Install DroidXRay in Android Debug builds",
        text: 'Add debugImplementation("io.github.xuehua-s:droidxray:0.1.3") and releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3") to app/build.gradle.kts and attach DroidXRayOkHttp.interceptor() to OkHttpClient.Builder.',
        hash: "#client-setup",
      },
      {
        name: "Register droidxray-mcp-bridge in your AI coding host",
        text: "Run claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp for Claude Code, or add droidxray-mcp-bridge to mcp.json (Cursor/Windsurf/Claude Desktop) or ~/.codex/config.toml (Codex).",
        hash: "#client-setup",
      },
      {
        name: "Install the official droidxray-debug Agent Skill",
        text: "Run npx skills add XueHua-s/DroidXRay so your coding agent automatically starts with app_get_overview and follows SQL safety and mock cleanup rules.",
        hash: "#agent-skill",
      },
      {
        name: "Inspect live app state and inject temporary mocks without rebuilding",
        text: "Call network_list_recent(onlyErrors=true), network_get_detail, kv_list_stores_and_keys, db_execute_query, network_upsert_mock_rule, and logs_query_recent(includeLastCrash=true) to diagnose and verify fixes live.",
        hash: "#playbooks",
      },
    ],
    h1: "Android Debugging with Claude Code, Cursor, Windsurf, OpenAI Codex & Claude Desktop",
    lead: "Connect your AI coding assistant directly to DroidXRay's embedded MCP Streamable HTTP server (<code>http://127.0.0.1:18080/mcp</code>) using <code>droidxray-mcp-bridge@0.1.3</code> (<code>Node.js &gt;= 22.12.0</code>, zero runtime dependencies). The bridge runs <code>adb forward</code> automatically and replays MCP <code>initialize</code> after app crashes or reinstalls.",
    setupHeading: "1. MCP Client Setup Snippets",
    setupBlocks: [
      {
        title: "Claude Code (CLI)",
        snippetKey: "claudeCode",
      },
      {
        title: "Cursor (.cursor/mcp.json), Windsurf & Claude Desktop",
        snippetKey: "cursorJson",
      },
      {
        title: "OpenAI Codex CLI (~/.codex/config.toml)",
        snippetKey: "codexToml",
      },
      {
        title: "Multi-Device USB (--serial) & Wi-Fi / LAN Auth (--token)",
        snippetKey: "multiDevice",
      },
    ],
    skillHeading: "2. Install the Official droidxray-debug Agent Skill",
    skillLead:
      "Install DroidXRay's reusable Agent Skill (<code>skills/droidxray-debug/SKILL.md</code>) so Claude Code, Cursor, Codex, and Antigravity automatically follow the optimal tool sequence, SQL safety checks, and mock cleanup discipline:",
    skillCallout:
      "<strong>What the skill teaches your agent:</strong> orient with <code>app_get_overview</code> first, filter <code>network_list_recent(onlyErrors=true)</code> before reading bodies, inspect <code>db_inspect_schema</code> before SQL, guard writes with <code>WHERE</code>, and clean up overrides via <code>network_remove_mock_rules</code>.",
    playbooksHeading: "3. Concrete Debugging Playbooks",
    playbooks: [
      {
        title: "Playbook A: OkHttp 401 Triage & Live Mock (No Rebuild)",
        meta: 'Prompt: "I tapped Login and nothing happened — inspect DroidXRay and fix it."',
        steps: [
          "<code>app_get_overview</code> confirms foreground Activity and active probes.",
          "<code>network_list_recent(onlyErrors=true)</code> surfaces <code>401</code> on <code>/api/v1/profile</code>.",
          "<code>network_get_detail(requestId)</code> reveals redacted headers and <code>TOKEN_EXPIRED</code> JSON.",
          '<code>kv_list_stores_and_keys(engine="MMKV")</code> spots an empty <code>refresh_token</code>.',
          "<code>network_upsert_mock_rule</code> injects a live <code>200 OK</code> response to test UI recovery immediately.",
          "<code>network_remove_mock_rules(clearAll=true)</code> cleans up after applying the Kotlin fix.",
        ],
      },
      {
        title: "Playbook B: Room, SQLite & SQLCipher Inspection",
        meta: 'Setup: standard DBs auto-discover; register encrypted DBs with DroidXRaySqlite.register("cipher_db", db).',
        steps: [
          "<code>db_inspect_schema()</code> lists all discovered and registered databases.",
          '<code>db_inspect_schema(dbName="app.db")</code> returns tables, columns, primary keys, and indexes.',
          "<code>db_execute_query</code> runs parameterized read-only <code>SELECT</code> queries (writes lexically blocked).",
          "<code>db_execute_mutation</code> repairs rows inside a transaction while blocking full-table writes without <code>WHERE</code>.",
        ],
      },
      {
        title: "Playbook C: SharedPreferences, DataStore & MMKV",
        meta: 'Setup: SP and initialized MMKV auto-discover; register DataStore via DroidXRayDataStore.register("user_prefs", dataStore).',
        steps: [
          "<code>kv_list_stores_and_keys()</code> enumerates all SP, DATASTORE, and MMKV namespaces.",
          '<code>kv_list_stores_and_keys(engine="DATASTORE", storeName="user_prefs", keyContains="flag")</code> locates feature flags.',
          "<code>kv_mutate_entry</code> writes type-safe values or deletes stale keys, triggering live in-process listeners.",
        ],
      },
      {
        title: "Playbook D: Post-Crash Recovery & Forensic Replay",
        meta: "When the app dies mid-session: DroidXRay persists cacheDir/droidxray_last_crash.json synchronously (< 5 ms).",
        steps: [
          "Re-launch the app; <code>droidxray-mcp-bridge</code> refreshes <code>adb forward</code> and replays MCP <code>initialize</code>.",
          "Call <code>logs_query_recent(includeLastCrash=true)</code> for the saved fatal stack trace, last 20 single-PID logs, and 12 failed requests.",
          "Combine with <code>ui_dump_hierarchy</code> and <code>ui_perform_action</code> to verify and drive the restored screen after fixing the crash.",
        ],
      },
    ],
    ctaCallout:
      "Building with React Native, Expo, Flutter, KMP, or Capacitor? Open the Cross-Platform Guide or read all 15 tool schemas in llms-full.txt.",
  },
};
