export const COMPARE_AGENTS = {
  alternatives: {
    title: "DroidXRay vs. Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor & ADB-MCPs",
    description:
      "Objektiver Vergleich von DroidXRay mit Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor und externen ADB-MCPs zu MCP, OkHttp-Live-Mocking, Room/MMKV/DataStore und Release-DEX.",
    ogImageAlt:
      "DroidXRay-Vergleichsmatrix gegenüber Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor und ADB-MCPs",
    breadcrumb: "Alternativen & Vergleich",
    aboutTopics: [
      "Android-Debugger-Vergleich",
      "Moderne Android-Debug-Database-Alternative",
      "Flipper- und Stetho-Nachfolger",
      "OkHttp-Live-API-Mocking",
      "In-Process Android-MCP-Server",
    ],
    h1: "DroidXRay vs. Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor & externe ADB-MCPs",
    lead: "Android-Debugging-Tools lösen unterschiedliche Aufgaben: On-Device-QA-Overlays, Desktop-IDE-Inspektoren, externe UI-Automatisierung oder In-Process-Browser-/KI-Inspektion. Unten findest du eine sachliche Matrix und eine ehrliche Auswahlhilfe.",
    matrixHeading: "Funktionsmatrix im direkten Vergleich",
    matrixCols: [
      "Funktion",
      "DroidXRay (v0.1.3)",
      "Externe ADB-MCPs",
      "WormaCeptor",
      "Android-Debug-DB",
      "Chucker",
      "Flipper",
      "Stetho",
    ],
    matrixRows: [
      [
        "<strong>KI-MCP-Server</strong>",
        '<span class="pill">15 In-Process-Tools</span> (inkl. <code>ui_perform_action</code>) + Auto-adb-Forward &amp; Reconnect',
        "Nur externe App-übergreifende Taps, Screenshots &amp; Logcat",
        "Kein integrierter MCP",
        "Nein",
        "Nein",
        "Nein",
        "Nein",
      ],
      [
        "<strong>Netzwerk &amp; Live-Mock</strong>",
        "Volle OkHttp-Payloads + <strong>Mocks ohne Rebuild</strong>",
        "Kein Zugriff auf internes HTTP",
        "On-Device OkHttp-Capture",
        "Nein",
        "On-Device Capture (nur lesend)",
        "Desktop-Plugin (nur lesend)",
        "Chrome DevTools (archiviert)",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "Auto-Erkennung (<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>) + SQLCipher + Inline-Edit + <code>.db</code>-Export",
        "Root oder fragile Shell-Tricks",
        "On-Device DB-Inspektor",
        "Nur unverschlüsseltes SQLite (veraltet)",
        "Nein",
        "Desktop-DB-Plugin",
        "Unverschlüsseltes SQLite",
      ],
      [
        "<strong>Key-Value-Speicher</strong>",
        "SharedPreferences + DataStore + <strong>Tencent MMKV</strong>",
        "Nein",
        "SP / DataStore",
        "Nur SharedPreferences",
        "Nein",
        "SharedPreferences-Plugin",
        "Nur SharedPreferences",
      ],
      [
        "<strong>Live-Screen, UI-Baum &amp; Aktionen</strong>",
        "WebP-Livebild + View-, <strong>Compose- &amp; Flutter</strong>-Semantik + <code>ui_perform_action</code>",
        "Langsames uiautomator-XML ohne Compose/Flutter",
        "On-Device Compose-Overlay",
        "Nein",
        "Nein",
        "Layout-Plugin (in RN veraltet)",
        "Nur alter View-Baum",
      ],
      [
        "<strong>Post-Crash-Spuren</strong>",
        "Speichert Fatal-Stacktrace, 20 PID-Logs &amp; 12 Fehler-Requests",
        "Geht im globalen Logcat unter",
        "On-Device Crash-Ansicht",
        "Nein",
        "Exception-Benachrichtigungen",
        "Verbindung reißt ab",
        "Verbindung reißt ab",
      ],
      [
        "<strong>UI / Desktop-Aufwand</strong>",
        "<strong>113,7-KiB-Browser-UI</strong> (0 Installation, 8 Sprachen)",
        "Nur CLI / KI-Host",
        "Smartphone-Overlay",
        "Veraltete Browser-UI",
        "Benachrichtigung + Activity",
        "Schwere Electron-Desktop-App",
        "Altes chrome://inspect",
      ],
      [
        "<strong>Abhängigkeiten &amp; Release</strong>",
        "Nur kotlin-stdlib + startup · <strong>Release &lt; 2 KB</strong>",
        "Null App-Abhängigkeit",
        "Debug Compose-Deps (no-op vorhanden)",
        "Reines Debug-AAR",
        "Debug Room/UI-Deps (no-op vorhanden)",
        "Native SoLoader-/C++-Deps",
        "Archiviert (2021)",
      ],
    ],
    decisionHeading: "Wann welches Tool passt (Ehrliche Entscheidungshilfe)",
    decisionCards: [
      {
        title: "Wähle DroidXRay, wenn…",
        items: [
          "Du Android-Debug-Database, Stetho und Flipper durch eine installationsfreie 113-KB-Browser-Workbench ersetzen willst.",
          "Claude Code, Cursor, Windsurf oder Codex echte 401/500-Payloads, Room/SQLCipher-Daten, MMKV/DataStore und Compose-Tags lesen sollen.",
          "Du Live-OkHttp-Mocking ohne Rebuild bei null Abhängigkeitskonflikten und CI-geprüften < 2 KB Release-DEX brauchst.",
        ],
      },
      {
        title: "Kombiniere mit externen ADB-MCPs, wenn…",
        items: [
          "Dein Agent OS-Berechtigungsdialoge, Systemeinstellungen, Benachrichtigungen oder App-übergreifende APK-Installationen steuern muss.",
          "Bestes Muster: Nutze ui_perform_action und die DroidXRay-Probes in der App, und externes adb nur für OS-Dialoge oder andere Apps.",
        ],
      },
      {
        title: "Wähle Chucker oder WormaCeptor, wenn…",
        items: [
          "Chucker: QA-Tester ohne Laptop auf dem Smartphone HTTP-Logs direkt über Benachrichtigungen teilen möchten.",
          "WormaCeptor: Du ein On-Device-Compose-Overlay direkt auf dem Handy einer Desktop-Browser-Workbench vorziehst.",
        ],
      },
      {
        title: "Warum Teams von Android-Debug-Database, Stetho & Flipper wechseln",
        items: [
          "Android-Debug-Database und Stetho werden seit Jahren nicht gepflegt und kennen weder DataStore, MMKV, Compose, SQLCipher noch Mocks oder MCP.",
          "Flipper verlangt eine separate Electron-App samt C++/SoLoader-Bibliotheken, die häufig mit aktuellen Android- und RN-Builds kollidieren.",
        ],
      },
    ],
    faqHeading: "Häufige Fragen zum Vergleich",
    faq: [
      {
        q: "Was ist der beste moderne Ersatz für Android-Debug-Database und Stetho?",
        a: "DroidXRay tritt direkt die Nachfolge von Android-Debug-Database und Stetho an: Eine integrierte 113-KB-Browser-Workbench unter http://localhost:18080 bietet Room/SQLite, SQLCipher, 1-Klick-.db-Export, SharedPreferences, DataStore, MMKV, OkHttp-Live-Mocking, View-/Compose-/Flutter-UI und 15 MCP-Tools bei < 2 KB Release-DEX.",
      },
      {
        q: "Sollte ich Flipper oder Chucker durch DroidXRay ersetzen?",
        a: "Nutze DroidXRay für KI-MCP-Integration, Live-OkHttp-Mocking ohne Rebuild, vereinte Room/DataStore/MMKV-Inspektion und eine Browser-Workbench ohne Electron oder C++. Behalte Chucker, wenn QA ohne Laptop Benachrichtigungen direkt am Handy benötigt.",
      },
      {
        q: "Wie unterscheidet sich DroidXRay von WormaCeptor und externen ADB-MCPs?",
        a: "WormaCeptor konzentriert sich auf ein On-Device-Compose-Overlay, während DroidXRay eine abhängigkeitsfreie Browser-Workbench plus 15 MCP-Tools (Live-Mocks, MMKV, SQLCipher, Flutter-Semantik und In-Process-ui_perform_action) bereitstellt. Externe ADB-MCPs ergänzen DroidXRay für OS-Dialoge und App-übergreifende Abläufe.",
      },
    ],
    ctaCallout: "Ohne Smartphone testen? Starte die Live-Demo oder lies den KI-Agenten-Leitfaden.",
  },
  aiAgents: {
    title:
      "Android-Debugging mit Claude Code, Cursor, Windsurf, Codex & Claude Desktop — DroidXRay",
    description:
      "Verbinde Claude Code, Cursor, Windsurf, OpenAI Codex und Claude Desktop per MCP mit DroidXRay. Enthält droidxray-mcp-bridge-Konfigurationen, Agent Skill und Playbooks.",
    ogImageAlt:
      "DroidXRay-Leitfaden für KI-Agenten: MCP-Setup für Claude Code, Cursor, Windsurf, Codex und Claude Desktop",
    breadcrumb: "KI-Agenten-Leitfaden",
    aboutTopics: [
      "Claude Code Android MCP Setup",
      "Cursor Android-In-Process-Debugging",
      "droidxray-mcp-bridge Konfiguration",
      "OkHttp-401-Diagnose & Live-Mock-Playbook",
      "Post-Crash-Forensik unter Android",
    ],
    howToName:
      "Laufende Android-Apps mit Claude Code, Cursor, Windsurf, Codex und Claude Desktop debuggen",
    howToSteps: [
      {
        name: "DroidXRay in Android-Debug-Builds einbinden",
        text: 'Füge debugImplementation("io.github.xuehua-s:droidxray:0.1.3") und releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3") in app/build.gradle.kts ein und hänge DroidXRayOkHttp.interceptor() an.',
        hash: "#client-setup",
      },
      {
        name: "droidxray-mcp-bridge im KI-Client registrieren",
        text: "Führe claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp aus oder ergänze mcp.json (Cursor/Windsurf/Claude Desktop) bzw. ~/.codex/config.toml (Codex).",
        hash: "#client-setup",
      },
      {
        name: "Offizielle droidxray-debug Agent Skill installieren",
        text: "Führe npx skills add XueHua-s/DroidXRay aus, damit dein Agent automatisch mit app_get_overview startet, SQL-WHERE-Schutzregeln einhält und Mocks aufräumt.",
        hash: "#agent-skill",
      },
      {
        name: "Live-App-Zustand prüfen und Fixes per Mock verifizieren",
        text: "Kombiniere network_list_recent(onlyErrors=true), network_get_detail, kv_list_stores_and_keys, db_execute_query, network_upsert_mock_rule und logs_query_recent(includeLastCrash=true).",
        hash: "#playbooks",
      },
    ],
    h1: "Android-Debugging mit Claude Code, Cursor, Windsurf, OpenAI Codex & Claude Desktop",
    lead: "Verbinde deinen KI-Coding-Assistenten über <code>droidxray-mcp-bridge@0.1.3</code> (<code>Node.js &gt;= 22.12.0</code>, null Laufzeitabhängigkeiten) mit dem eingebetteten MCP-Streamable-HTTP-Server (<code>http://127.0.0.1:18080/mcp</code>). Die Bridge erledigt <code>adb forward</code> und stellt Sitzungen nach Abstürzen automatisch wieder her.",
    setupHeading: "1. MCP-Client-Konfigurationen",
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
        title: "Mehrere USB-Geräte (--serial) & WLAN-/LAN-Auth (--token)",
        snippetKey: "multiDevice",
      },
    ],
    skillHeading: "2. Offizielle droidxray-debug Agent Skill installieren",
    skillLead:
      "Installiere die wiederverwendbare Agent Skill (<code>skills/droidxray-debug/SKILL.md</code>), damit Claude Code, Cursor, Codex und Antigravity automatisch die optimale Tool-Reihenfolge und Sicherheitsregeln befolgen:",
    skillCallout:
      "<strong>Was die Skill dem Agenten beibringt:</strong> immer mit <code>app_get_overview</code> starten, Fehler über <code>network_list_recent(onlyErrors=true)</code> filtern, vor SQL-Abfragen <code>db_inspect_schema</code> prüfen, Schreibzugriffe mit <code>WHERE</code> absichern und Mocks über <code>network_remove_mock_rules</code> entfernen.",
    playbooksHeading: "3. Praxis-Playbooks für die Fehlersuche",
    playbooks: [
      {
        title: "Playbook A: OkHttp-401-Diagnose & Live-Mock ohne Rebuild",
        meta: "Prompt: „Ich habe auf Login getippt und nichts passiert — prüfe DroidXRay und behebe es.“",
        steps: [
          "<code>app_get_overview</code> bestätigt aktive Activity und verfügbare Probes.",
          "<code>network_list_recent(onlyErrors=true)</code> zeigt <code>401</code> auf <code>/api/v1/profile</code>.",
          "<code>network_get_detail(requestId)</code> liefert maskierte Header und den <code>TOKEN_EXPIRED</code>-Body.",
          '<code>kv_list_stores_and_keys(engine="MMKV")</code> findet ein leeres <code>refresh_token</code>.',
          "<code>network_upsert_mock_rule</code> liefert live <code>200 OK</code> zum sofortigen UI-Test ohne Rebuild.",
          "<code>network_remove_mock_rules(clearAll=true)</code> räumt nach dem Kotlin-Fix auf.",
        ],
      },
      {
        title: "Playbook B: Room, SQLite & SQLCipher inspizieren",
        meta: 'Hinweis: Standard-DBs werden automatisch erkannt; verschlüsselte DBs per DroidXRaySqlite.register("cipher_db", db).',
        steps: [
          "<code>db_inspect_schema()</code> listet alle erkannten und registrierten Datenbanken.",
          '<code>db_inspect_schema(dbName="app.db")</code> liefert Tabellen, Spalten, Primärschlüssel und Indizes.',
          "<code>db_execute_query</code> führt parametrisierte Nur-Lese-<code>SELECT</code>-Abfragen aus.",
          "<code>db_execute_mutation</code> repariert Zeilen transaktional und blockiert Schreibbefehle ohne <code>WHERE</code>.",
        ],
      },
      {
        title: "Playbook C: SharedPreferences, DataStore & MMKV",
        meta: 'Hinweis: SP und MMKV werden automatisch gefunden; DataStore per DroidXRayDataStore.register("user_prefs", dataStore).',
        steps: [
          "<code>kv_list_stores_and_keys()</code> listet alle SP-, DATASTORE- und MMKV-Bereiche auf.",
          '<code>kv_list_stores_and_keys(engine="DATASTORE", storeName="user_prefs", keyContains="flag")</code> findet Feature-Flags.',
          "<code>kv_mutate_entry</code> ändert oder löscht typensicher und triggert Live-Listener in der App.",
        ],
      },
      {
        title: "Playbook D: Post-Crash-Wiederherstellung & Forensik",
        meta: "Bei einem Absturz schreibt DroidXRay synchron (< 5 ms) cacheDir/droidxray_last_crash.json.",
        steps: [
          "Nach dem Neustart erneuert <code>droidxray-mcp-bridge</code> automatisch <code>adb forward</code> und MCP.",
          "<code>logs_query_recent(includeLastCrash=true)</code> liefert Stacktrace, letzte 20 PID-Logs und 12 Fehler-Requests.",
          "Mit <code>ui_dump_hierarchy</code> und <code>ui_perform_action</code> lässt sich das reparierte Layout prüfen und direkt testen.",
        ],
      },
    ],
    ctaCallout:
      "Entwickelst du mit React Native, Expo, Flutter, KMP oder Capacitor? Weiter zum plattformübergreifenden Leitfaden oder zu allen 15 Schemas in llms-full.txt.",
  },
};
