export const HOME = {
  ui: {
    siteDesc:
      "Leichtgewichtige Android-Debug-Laufzeit mit integriertem 15-Tool-MCP-Server und 113-KB-Browser-Inspektor ohne Release-Footprint.",
    appAltName: "In-Process Android-MCP-Server & Lokaler Web-Inspektor",
    appSubCategory: "Android-Debugging & MCP-Server",
    browserReq: "Jeder moderne Desktop-Browser (Chrome, Safari, Edge, Firefox)",
    llmsFullTitle: "Vollständige Klartext-Dokumentation für KI-Agenten",
    primaryNavLabel: "Hauptnavigation",
    breadcrumbLabel: "Brotkrümelnavigation",
    languageLabel: "Sprache wechseln",
    languagesFooterLabel: "Verfügbare Sprachen",
    nav: {
      overview: "Überblick",
      liveDemo: "Live-Demo",
      alternatives: "Vergleich",
      aiAgents: "KI-Agenten",
      crossPlatform: "Plattformübergreifend",
      benchmarks: "Benchmarks",
    },
    starCta: "Auf GitHub mit Stern markieren",
    tryDemoCta: "Live-Demo testen",
    quickInstallCta: "30-Sek.-Installation",
    copyLabel: "Kopieren",
    copiedLabel: "Kopiert",
    closeLabel: "Schließen",
    modalTitle: "30-Sekunden-Schnellinstallation",
    modalSub:
      "Füge 2 Gradle-Zeilen in deine Android-App ein und verbinde Browser oder KI-Coding-Agent.",
    modalSteps: [
      "1. Gradle-Abhängigkeiten hinzufügen (app/build.gradle.kts)",
      "2. Claude Code, Cursor oder direktes MCP Streamable HTTP verbinden",
      "3. Optional: Offizielle droidxray-debug Agent Skill installieren",
      "4. Integriertes Desktop-Browser-Dashboard öffnen",
    ],
    footerMeta: "DroidXRay v0.1.3 · Apache-2.0-Lizenz · MCP-ID",
    datasetName: "DroidXRay Live-Sandbox-Szenariokatalog",
    datasetDesc:
      "Maschinenlesbarer Katalog mit 4 interaktiven Android-Debugging-Szenarien (OkHttp-401-Mock, Room-SQLite-Reparatur, Compose-UI-Inspektor, Crash-Forensik) und KI-Prompts.",
    helpLabels: [
      "Kompakter KI-Dokumentationsindex (llms.txt)",
      "Vollständige Klartext-Referenz (llms-full.txt)",
      "MCP-Registry-Manifest (server.json)",
    ],
  },
  scenarios: [
    {
      id: "login-401",
      label: "Login-401-Live-Mock",
      hint: "OkHttp + MMKV",
    },
    {
      id: "room-dirty-data",
      label: "Room/SQLite-Reparatur",
      hint: "Inline-SQL-Editor",
    },
    {
      id: "compose-inspector",
      label: "Compose-UI-Inspektor",
      hint: "Live-Screen + Rahmen",
    },
    {
      id: "crash-forensics",
      label: "Crash-Forensik",
      hint: "Stacktrace + HTTP-Fehler",
    },
  ],
  overview: {
    title: "DroidXRay — In-Process Android-MCP-Server & Lokaler Web-Inspektor",
    description:
      "Android-Debug-Runtime mit 15 MCP-Tools und 113-KB-Browser-Inspektor für OkHttp-Live-Mocking, Room/SQLite/SQLCipher, DataStore/MMKV und View-/Compose-/Flutter-UI bei < 2 KB Release-DEX.",
    ogImageAlt:
      "DroidXRay-Überblick: In-Process Android-MCP-Server mit 15 Tools und integriertem Desktop-Browser-Inspektor",
    keywords:
      "Android MCP Server, Android Browser Inspektor, OkHttp Live Mock, Room SQLite Viewer, SQLCipher Inspektor, DataStore MMKV Editor, Jetpack Compose Flutter Semantik Inspektor, Claude Code Android Debugging, Cursor Android MCP",
    featureList: [
      "15 integrierte MCP-Streamable-HTTP-Tools (inkl. In-Process-ui_perform_action) für Claude Code, Cursor, Windsurf, Codex und Claude Desktop",
      "113,7-KiB-Einzeldatei-Browser-Inspektor als moderner Ersatz für Android-Debug-Database, Stetho, Chucker und Flipper",
      "OkHttp-Payload-Aufzeichnung und Live-API-Mocking für Status, Body und Latenz ohne Neubau",
      "Automatische Erkennung von Room, SQLite (databases/, files/, app_flutter/) und SQLCipher, SQL-Konsole, Inline-Bearbeitung und 1-Klick-.db-Export",
      "Einheitliche Live-Suche und Bearbeitung für SharedPreferences, Jetpack DataStore und Tencent MMKV",
      "PixelCopy-Live-Bildschirm mit kombinierter View-, Jetpack-Compose- und Flutter-Semantik, In-Process-UI-Aktionen sowie Crash-Snapshots",
    ],
    eyebrow: "MCP Streamable HTTP · Integrierter Browser-Inspektor · Apache-2.0",
    h1: "In-Process Android-MCP-Server & Lokaler Web-Inspektor",
    lead: "Gib deinem <strong>Desktop-Browser</strong> und <strong>KI-Coding-Agenten</strong> (Claude Code, Cursor, Windsurf, Codex) Röntgenblick direkt in laufende Android-Debug-Apps. Inspiziere OkHttp-<code>401/500</code>-Payloads, injiziere Live-API-Mocks ohne Rebuild, bearbeite Room/SQLite/SQLCipher sowie <code>SharedPreferences</code>/DataStore/MMKV und prüfe und steuere <code>View</code> + Compose + Flutter live — ohne Root, ohne Desktop-App, <code>&lt; 2 KB</code> Release-DEX.",
    bookmarkMicro:
      "Gerade kein Android-Gerät angeschlossen? Starte oben die gerätefreie Sandbox oder setze einen Stern auf GitHub für deine nächste Debug-Session.",
    stats: [
      {
        value: "15 Tools · 7 Tabs",
        label: "Ein Port für MCP-Server (/mcp) und visuelles Web-Dashboard",
      },
      {
        value: "113,7 KiB",
        label: "Gemessene Gzip-Einzeldatei-Web-UI (Budget <= 180 KiB)",
      },
      {
        value: "< 2 KB DEX",
        label: "CI-geprüftes Release-Delta (+392 B / 0 B per droidxray-noop)",
      },
      {
        value: "API 23+ · Kotlin 2.0+",
        label: "Null transitive HTTP-, JSON- oder C++/NDK-Abhängigkeiten",
      },
    ],
    demoAlt:
      "Interaktive DroidXRay-Browser-Workbench mit OkHttp-401-Mock, Room-SQLite-Editor, MMKV-Schlüsseln und Compose-Inspektor",
    demoCaption:
      "Klicke auf die Vorschau oder wähle unten ein Szenario, um die gerätefreie Live-Sandbox sofort zu starten.",
    goalsHeading: "Dein Ziel → Wo du startest",
    goalsLead:
      "Ob klassisches visuelles Debugging im Browser ganz ohne MCP oder KI-gestützte Fehlersuche mit Claude Code und Cursor – ein Drop-in-Paket deckt beides ab.",
    goalsCols: ["Dein Ziel", "Empfohlener Einstieg"],
    goalsRows: [
      [
        "<strong>Ohne KI / MCP — Android-Debug-Database, Stetho, Chucker &amp; Flipper im Browser ersetzen</strong>",
        "2 Gradle-Zeilen einfügen, <code>adb forward tcp:18080 tcp:18080</code> ausführen und <code>http://localhost:18080</code> für SQLite/Room, MMKV/DataStore, OkHttp-Mocks, Dateien, Screen und Logs öffnen.",
      ],
      [
        "<strong>Claude Code, Cursor, Windsurf oder Codex Live-App-Zustände analysieren lassen</strong>",
        "<code>droidxray-mcp-bridge</code> (Auto-<code>adb forward</code> + Crash-Reconnect) registrieren und <code>npx skills add XueHua-s/DroidXRay</code> installieren.",
      ],
      [
        "<strong>React Native, Expo, Flutter, Kotlin Multiplatform oder Capacitor unter Android debuggen</strong>",
        "DroidXRay in <code>android/</code> einbinden für automatische Erkennung von AsyncStorage/<code>expo-sqlite</code>/<code>sqflite</code>/<code>drift</code>/SQLDelight, Flutter-Semantik &amp; <code>ui_perform_action</code>, MMKV und RN-<code>OkHttpClientProvider</code>-Requests.",
      ],
      [
        "<strong>Ohne angeschlossenes Smartphone alle 7 Tabs &amp; MCP-Tools in 3 Sekunden testen</strong>",
        "Die gerätefreie <strong>Live-Demo</strong> mit 4 realistischen Szenarien starten (401-Mock, fehlerhafte Room-Zeile, Compose, Crash).",
      ],
      [
        "<strong>Release-Null-Footprint und R8-Sicherheit vor Produktiveinsatz prüfen</strong>",
        "Gemessene v0.1.3-Werte (<code>+392 B</code> / <code>0 B</code> Release-DEX, <code>345 KB</code> Debug-AAR) und Reproduktionsbefehle unter Benchmarks prüfen.",
      ],
    ],
    quickHeading: "30-Sekunden-Schnellstart",
    quickLead:
      "Benötigt Android 6.0+ (<code>API 23+</code>) und Kotlin <code>2.0+</code>. AndroidX <code>App Startup</code> startet DroidXRay nach dem ersten Frame asynchron auf <code>127.0.0.1:18080</code> (wechselt bei Belegung automatisch auf <code>18081..18099</code>).",
    quickSteps: [
      {
        title: "1. 2 Gradle-Zeilen & optionalen OkHttp-Interceptor hinzufügen",
        body: "Nutze <code>droidxray</code> im Debug-Build und das binärkompatible <code>droidxray-noop</code> im Release für null Produktions-Overhead.",
        snippetKey: "gradle",
      },
      {
        title: "2. Claude Code, Cursor, Windsurf oder Codex verbinden (Optional)",
        body: "<code>droidxray-mcp-bridge@0.1.3</code> (0 npm-Abhängigkeiten, Node &gt;= 22.12.0) pflegt <code>adb forward</code> und stellt MCP-Sitzungen nach Abstürzen wieder her.",
        snippetKey: "mcpQuick",
      },
      {
        title: "3. Integrierte Desktop-Browser-Workbench öffnen",
        body: "Funktioniert komplett ohne KI-Tool: Netzwerk, Datenbanken, Key-Value-Stores, Dateien, Live-Screen und Logs in jedem Browser prüfen.",
        snippetKey: "browser",
      },
    ],
    capHeading: "15 integrierte MCP-Tools & 7 Browser-Tabs",
    capLead:
      "Browser-Workbench und KI-Assistent greifen auf exakt denselben Live-Prozesszustand zu, erweiterbar über <code>DroidXRay.registerCustomTool(...)</code>.",
    capCols: ["Bereich", "Browser-Tab (localhost:18080)", "Integrierte MCP-Tools (POST /mcp)"],
    capRows: [
      [
        "<strong>Überblick &amp; Custom Tools</strong>",
        "PID, aktive Activity, Heap-Anzeige, Probe-Status &amp; eigene Aktionen",
        "<code>app_get_overview</code> + <code>registerCustomTool</code>",
      ],
      [
        "<strong>Netzwerk &amp; Live-Mock</strong>",
        "Echtzeit-SSE-Wasserfall, JSON-Viewer, Status-/Body-/Latenz-Regeln",
        "<code>network_list_recent</code>, <code>network_get_detail</code>, <code>network_upsert_mock_rule</code>, <code>network_remove_mock_rules</code>",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "Auto-Erkennung (<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>), DDL-Ansicht, SQL-Konsole, Inline-Edit &amp; 1-Klick-<code>.db</code>-Export",
        "<code>db_inspect_schema</code>, <code>db_execute_query</code>, <code>db_execute_mutation</code>",
      ],
      [
        "<strong>Key-Value-Speicher</strong>",
        "Einheitliche Suche &amp; Live-Bearbeitung für SharedPreferences, DataStore &amp; MMKV",
        "<code>kv_list_stores_and_keys</code>, <code>kv_mutate_entry</code>",
      ],
      [
        "<strong>Sandbox-Dateien</strong>",
        "<code>filesDir</code>/<code>cacheDir</code> durchsuchen, Vorschau, Download &amp; 32-MB-Upload",
        "<code>fs_list_or_read</code>, <code>fs_write_or_delete</code>",
      ],
      [
        "<strong>Live-Screen, UI-Hierarchie &amp; Aktionen</strong>",
        "PixelCopy-WebP-Livebild mit View-, Compose- &amp; Flutter-Semantik plus In-Process-Aktionen",
        "<code>ui_dump_hierarchy</code>, <code>ui_perform_action</code>",
      ],
      [
        "<strong>App-Logs &amp; Crash-Hinweise</strong>",
        "Single-PID-Logs plus gespeicherter Fatal-Stacktrace &amp; 12 fehlgeschlagene Requests",
        "<code>logs_query_recent</code> (<code>includeLastCrash = true</code>)",
      ],
    ],
    cmpHeading: "Kurzvergleich mit Alternativen",
    cmpLead:
      "Moderner, installationsfreier Nachfolger von Android-Debug-Database und Stetho – ergänzt um einen nativen MCP-Server.",
    cmpCols: [
      "Funktion",
      "DroidXRay v0.1.3",
      "Android-Debug-DB / Stetho / Flipper",
      "Externe ADB-MCPs",
    ],
    cmpRows: [
      [
        "<strong>Browser-Workbench</strong>",
        "113,7-KiB-UI integriert (0 Installation, 8 Sprachen)",
        "Eingestellt/archiviert oder schwere Electron- + C++-App",
        "Nur CLI / Chat (kein visuelles DB-/Netzwerk-Dashboard)",
      ],
      [
        "<strong>KI-MCP &amp; Live-Mocking</strong>",
        "15 In-Process-Tools (inkl. UI-Aktionen) + Live-OkHttp-Mocks ohne Rebuild",
        "Kein MCP-Server; Netzwerk nur lesend",
        "Nur externe Taps &amp; Screenshots außerhalb der App; kein HTTP-Einblick",
      ],
      [
        "<strong>Room, SQLCipher &amp; MMKV</strong>",
        "Room/SQLite + SQLCipher + DataStore + MMKV vereint",
        "Nur unverschlüsseltes SQLite &amp; SharedPreferences",
        "Benötigt Root oder anfällige Shell-Umwege",
      ],
      [
        "<strong>Release-APK-Einfluss</strong>",
        "Gemessen +392 B / 0 B DEX per droidxray-noop + R8",
        "Native C++/SoLoader-Libs oder reine Debug-Pakete",
        "Null APK-Bytes (lässt sich ideal kombinieren)",
      ],
    ],
    cmpLinkText: "Vollständigen 7-Tool-Vergleich & ehrliche Entscheidungshilfe lesen →",
    safetyHeading: "Sicherheits-, Isolations- & Footprint-Garantien",
    safetyCards: [
      {
        title: "Null Produktions-Footprint",
        body: "<code>droidxray-noop:0.1.3</code> liefert 100 % binäridentische Kotlin-APIs ohne Sockets, Threads, Reflection oder Manifest-Rechte; CI prüft <code>&lt; 2 KB</code> DEX nach R8.",
      },
      {
        title: "Keine Abhängigkeitskonflikte",
        body: "Laufzeitabhängigkeiten sind strikt <code>kotlin-stdlib</code> und <code>startup-runtime</code>; HTTP/SSE läuft auf <code>ServerSocket</code> + <code>org.json</code>, optionale Probes per <code>compileOnly</code>.",
      },
      {
        title: "Loopback-Schutz & Maskierung",
        body: "Standardmäßig nur <code>127.0.0.1</code> mit <code>Host</code>/<code>Origin</code>-DNS-Rebinding-Schutz (<code>403</code>), optionalem 128-Bit-LAN-Bearer-Token und Header-Maskierung.",
      },
      {
        title: "LLM-Kontext- & Main-Thread-Limits",
        body: "Verzögerter Start (<code>&lt; 3 ms</code> SLO), <code>4-MB</code>-Netzwerk-Ringpuffer und <code>&lt;= 32 KB</code> strukturierte MCP-Kürzung mit Paginierung.",
      },
    ],
    guidesHeading: "Dokumentation & Leitfäden",
    guidesCards: [
      {
        kind: "alternatives",
        title: "Tool-Vergleich & Alternativen →",
        body: "Sachlicher Vergleich mit Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor und externen ADB-MCPs.",
      },
      {
        kind: "ai-agents",
        title: "KI-Coding-Agenten & Playbooks →",
        body: "MCP-Konfigurationen für Claude Code, Cursor, Windsurf, Codex & Claude Desktop samt Diagnose-Playbooks.",
      },
      {
        kind: "cross-platform",
        title: "Plattformübergreifendes Android-Debugging →",
        body: "Funktionsmatrix und Rezepte für React Native, Expo, Flutter, Kotlin Multiplatform (KMP/CMP) und Capacitor.",
      },
      {
        kind: "benchmarks",
        title: "Verifizierte Benchmarks & CI-Budgets →",
        body: "Gemessene v0.1.3-Artefaktgrößen, CI-Release-Prüfungen, Laufzeit-SLOs und Reproduktionsbefehle.",
      },
    ],
    machineCallout:
      '<strong>Maschinenlesbare Dokumentation für KI-Agenten &amp; RAG:</strong> <a href="/llms.txt"><code>llms.txt</code></a> · <a href="/llms-full.txt"><code>llms-full.txt</code></a> · <a href="/server.json"><code>server.json</code></a> · <a href="/demo/catalog.json"><code>/demo/catalog.json</code></a>.',
    faqHeading: "Häufig gestellte Fragen",
    faq: [
      {
        q: "Kann ich DroidXRay rein als Browser-Debugger ohne Claude Code oder MCP nutzen?",
        a: "Ja. DroidXRay arbeitet vollständig eigenständig als moderner, installationsfreier Browser-Ersatz für Android-Debug-Database, Stetho, Chucker und Flipper. Zwei Gradle-Zeilen ergänzen, adb forward tcp:18080 tcp:18080 ausführen und http://localhost:18080 öffnen – alle 7 Tabs sind sofort bereit.",
      },
      {
        q: "Was unterscheidet DroidXRay von externen adb-MCP-Servern?",
        a: "Externe adb-MCPs arbeiten außerhalb der App mit Screenshots, uiautomator-XML und systemweitem Logcat. DroidXRay läuft direkt im Android-Debug-Prozess und liefert OkHttp-401/500-JSON-Payloads, Live-Mocks ohne Rebuild, Room/SQLite/SQLCipher- (databases/, files/, app_flutter/) und DataStore/MMKV-Zugriff, View-, Compose- & Flutter-Semantik, In-Process-ui_perform_action sowie Crash-Snapshots.",
      },
      {
        q: "Vergrößert DroidXRay das Release-APK oder verursacht es Abhängigkeitskonflikte?",
        a: "Nein. Im Release nutzt io.github.xuehua-s:droidxray-noop:0.1.3 binäridentische Kotlin-APIs ohne Sockets, Threads, Reflection oder Berechtigungen und misst nach R8 +392 B in sample-app sowie 0 B in sample-barebone. Das Debug-AAR hängt nur von kotlin-stdlib und startup-runtime ab.",
      },
      {
        q: "Unterstützt DroidXRay React Native, Expo, Flutter, Kotlin Multiplatform und Capacitor?",
        a: "Ja. Alle diese Frameworks laufen unter Android in Standardprozessen: SQLite (AsyncStorage RKStorage, expo-sqlite in files/SQLite/, sqflite, drift in app_flutter/, SQLDelight), SharedPreferences/MMKV, Dateien, Logs, Flutter-Semantik (ui_dump_hierarchy) und ui_perform_action funktionieren sofort. In React Native erfassen und mocken 4 Zeilen OkHttpClientProvider alle JS-fetch/axios-Aufrufe.",
      },
      {
        q: "Wie sichert DroidXRay lokales und LAN-Debugging ab?",
        a: "Standardmäßig bindet DroidXRay ausschließlich an 127.0.0.1 und prüft Host sowie Origin (HTTP 403) gegen DNS-Rebinding-Angriffe. Optionaler LAN-Zugriff verlangt allowLanAccess = true samt zufälligem 128-Bit-Bearer-Token, während sensible Header vor dem Speichern maskiert werden.",
      },
    ],
  },
};
