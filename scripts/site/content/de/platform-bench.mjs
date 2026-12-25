export const PLATFORM_BENCH = {
  crossPlatform: {
    title: "Android-Debugging für React Native, Expo, Flutter, KMP & Capacitor — DroidXRay",
    description:
      "Debugge React-Native-, Expo-, Flutter-, Kotlin-Multiplatform- und Capacitor-Apps unter Android mit DroidXRay MCP und Browser-Workbench. Funktionsmatrix & Gradle/OkHttp-Rezepte.",
    ogImageAlt:
      "Plattformübergreifender Android-Leitfaden von DroidXRay für React Native, Expo, Flutter, KMP und Capacitor",
    breadcrumb: "Plattformübergreifender Leitfaden",
    aboutTopics: [
      "React Native Android-Debugging",
      "Expo OkHttpClientProvider Mocking",
      "Flutter Android sqflite Inspektor",
      "Kotlin Multiplatform Compose Debugging",
      "Capacitor Android Speicher-Inspektor",
    ],
    howToName:
      "DroidXRay in Android-Builds von React Native, Expo, Flutter, KMP und Capacitor integrieren",
    howToSteps: [
      {
        name: "DroidXRay-Gradle-Abhängigkeiten im Android-Modul hinzufügen",
        text: 'Füge debugImplementation("io.github.xuehua-s:droidxray:0.1.3") und releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3") ein (bei Flutter auch profileImplementation auf noop).',
        hash: "#react-native",
      },
      {
        name: "OkHttpClientProvider in React Native oder Ktor in KMP einbinden",
        text: "Ergänze DroidXRayOkHttp.interceptor() im OkHttpClientProvider von React Native/Expo zum Live-Mocken von fetch/axios oder in der Ktor-OkHttp-Engine unter KMP.",
        hash: "#react-native",
      },
      {
        name: "Optional: Flutter-Dart-Zustand per MethodChannel verbinden",
        text: "Registriere DroidXRay.registerCustomTool in MainActivity.kt, um Riverpod-, Bloc- oder Dio-Zustände in MCP und Browser sichtbar zu machen.",
        hash: "#flutter",
      },
      {
        name: "Desktop-Browser oder KI-Coding-Agent verbinden",
        text: "Mit adb forward tcp:18080 tcp:18080 http://localhost:18080 öffnen oder droidxray-mcp-bridge parallel zu Metro 8081 ohne Portkonflikt starten.",
        hash: "#connect",
      },
    ],
    h1: "Android-Debugging für React Native, Expo, Flutter, KMP & Capacitor",
    lead: "Plattformübergreifende Android-Apps laufen in regulären Android-Prozessen mit SQLite, <code>SharedPreferences</code>, MMKV, Sandbox-Dateien und <code>OkHttp</code>. Einbinden in <code>android/</code> bringt sofortige Browser- und MCP-Sicht bei <strong>&lt; 2 KB Release-DEX</strong>.",
    matrixHeading: "Funktionsmatrix auf einen Blick",
    matrixCols: [
      "Funktion",
      "React Native (0.73+) & Expo",
      "Flutter (3.22+)",
      "Kotlin Multiplatform (KMP / CMP)",
      "Capacitor / Hybrid WebView",
    ],
    matrixRows: [
      [
        "<strong>SQLite &amp; <code>.db</code>-Export</strong>",
        "Auto: AsyncStorage (<code>RKStorage</code>), <code>expo-sqlite</code> (<code>files/SQLite/</code>), WatermelonDB, quick-sqlite, op-sqlite",
        "Auto: <code>sqflite</code> (<code>databases/</code>) &amp; <code>drift</code> (<code>app_flutter/</code>)",
        "Auto: Room KMP, SQLDelight (<code>AndroidSqliteDriver</code>)",
        "Auto: <code>@capacitor-community/sqlite</code>",
      ],
      [
        "<strong>Key-Value (SP / DataStore / MMKV)</strong>",
        "Auto SP; 1-Zeilen-Debug-Init für <code>react-native-mmkv</code> v4",
        "Auto <code>FlutterSharedPreferences</code> &amp; <code>mmkv</code>-Plugin",
        "Auto <code>multiplatform-settings</code> &amp; MMKV; DataStore 1 Zeile",
        "Auto <code>@capacitor/preferences</code> (<code>CapacitorStorage</code>)",
      ],
      [
        "<strong>Sandbox-Dateien</strong>",
        "Auto (<code>expo-file-system</code>, <code>react-native-fs</code>)",
        "Auto (<code>path_provider</code>-Pfade)",
        "Auto",
        "Auto (<code>@capacitor/filesystem</code>)",
      ],
      [
        "<strong>Netzwerk &amp; Live-Mock</strong>",
        "<strong>4-Zeilen-Hook <code>OkHttpClientProvider</code></strong> erfasst &amp; mockt fetch/axios",
        "Dart-VM-Sockets; Dio-Logs per <code>MethodChannel</code>-Custom-Tool",
        "<strong>1 Zeile Ktor <code>OkHttp</code></strong> erfasst &amp; mockt alle Aufrufe",
        "WebView nutzt Chromium; native OkHttp-Plugins funktionieren",
      ],
      [
        "<strong>Live-Screen, UI-Baum &amp; Aktionen</strong>",
        "Live-Screen + Paper/Fabric-View-Baum (<code>testID</code> → <code>testTag</code>) + <code>ui_perform_action</code>",
        "Live-<code>FlutterSurfaceView</code> + <strong>Flutter-Semantik (<code>ui_dump_hierarchy</code>)</strong> + <code>ui_perform_action</code>",
        "Live-Screen + <strong>100 % natives Compose Multiplatform</strong> + <code>ui_perform_action</code>",
        "Live-WebView-Screen + <code>ui_perform_action</code>; DOM zusätzlich via <code>chrome://inspect</code>",
      ],
      [
        "<strong>Logs &amp; Custom-KI-Tools</strong>",
        "Auto (<code>ReactNativeJS</code> + native Crashes) + Custom Tools",
        "Auto (<code>flutter</code>-Logs + JNI) + MethodChannel-Tool",
        "Auto + <code>registerCustomTool</code>",
        "Auto (Chromium-Konsole) + Custom Tools",
      ],
    ],
    rnHeading: "1. React Native (0.73+ / New Arch) & Expo",
    rnLead:
      'React Native <code>0.77+</code> und Expo SDK <code>53+</code> enthalten Kotlin <code>2.0.21+</code>. Bei RN <code>0.73–0.76</code> einfach <code>kotlinVersion = "2.0.21"</code> in <code>android/build.gradle</code> setzen.',
    rnHookLead:
      "Erfasse und mocke alle JS-<code>fetch()</code>-, <code>axios</code>- und <code>XMLHttpRequest</code>-Aufrufe in <code>MainApplication.kt</code> inklusive bestehendem Cookie-Jar und 10-MB-Cache:",
    rnNotes: [
      "<code>AsyncStorage</code> erscheint automatisch als SQLite-DB <code>RKStorage</code> (Tabelle <code>catalystLocalStorage</code>).",
      "Für <code>react-native-mmkv</code> v4 genügt <code>if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)</code> zur Live-Bearbeitung.",
      "Metro (<code>8081</code>) und DroidXRay (<code>18080</code>) laufen konfliktfrei auf getrennten Ports.",
    ],
    flutterHeading: "2. Flutter (3.22+)",
    flutterLead:
      "Stelle Kotlin <code>2.0.21+</code> sicher und leite sowohl <code>profile</code> als auch <code>release</code> auf <code>droidxray-noop</code> um, damit <code>flutter run --profile</code> unbeeinträchtigt bleibt:",
    flutterBridgeLead:
      "<code>sqflite</code>, <code>drift</code> (<code>app_flutter/</code>), <code>FlutterSharedPreferences</code>, <code>mmkv</code>, <code>path_provider</code>, Live-Screen, <strong>Flutter-Semantik (<code>ui_dump_hierarchy</code>)</strong>, In-Process-<code>ui_perform_action</code> und Dart-Logs laufen sofort; optional lässt sich Riverpod/Bloc/Dio per <code>MethodChannel</code> anbinden:",
    kmpHeading: "3. Kotlin Multiplatform (KMP & Compose Multiplatform)",
    kmpLead:
      "KMP und Compose Multiplatform harmonieren nativ mit Kotlin 2.0+, <code>AndroidComposeView</code>, Room KMP, SQLDelight und Ktor <code>OkHttp</code>:",
    capHeading: "4. Capacitor & Hybrid-WebView",
    capLead:
      "Capacitor Android benötigt nicht einmal das Kotlin-Gradle-Plugin – zwei Groovy-Zeilen in <code>android/app/build.gradle</code> schalten <code>@capacitor/preferences</code>, <code>@capacitor-community/sqlite</code>, <code>@capacitor/filesystem</code>, WebView-Screen und Chromium-Konsole frei.",
    connectHeading: "5. Browser & KI-Coding-Tools verbinden",
  },
  benchmarks: {
    title: "Verifizierte Footprint-, Latenz- & Release-Null-Impact-Benchmarks — DroidXRay",
    description:
      "Gemessene v0.1.3-Artefaktgrößen (116.443 B Web-UI, +392 B / 0 B Release-DEX), CI-erzwungene Budgets, Laufzeit-SLOs und lokale Reproduktionsbefehle.",
    ogImageAlt:
      "Verifizierte Benchmarks DroidXRay v0.1.3: 113,7 KiB Web-UI, +392 B / 0 B Release-DEX und CI-Budgets",
    breadcrumb: "Benchmarks & Budgets",
    aboutTopics: [
      "Gemessene Artefaktgrößen DroidXRay v0.1.3",
      "Android R8 Release-Null-Footprint-Prüfung",
      "Gzip-Budget der eingebetteten Web-Konsole",
      "Android-Main-Thread-Startzeit-SLO",
      "MCP-Antwortbegrenzung auf 32 KB",
    ],
    h1: "Verifizierte Footprint-, Latenz- & Release-Null-Impact-Benchmarks",
    lead: "Diese Seite trennt strikt zwischen <strong>direkt gemessenen v0.1.3-Build-Artefakten</strong> und <strong>CI-erzwungenen Gradle-Budgets sowie Architektur-SLOs</strong> – jeder Wert ist lokal reproduzierbar.",
    measuredHeading: "1. Gemessene Artefaktgrößen (v0.1.3-Build)",
    measuredCols: ["Artefakt", "Gemessene Größe", "Hartes Budget", "Reserve / Abhängigkeitsprofil"],
    measuredRows: [
      [
        "<code>web-console/dist/index.html.gz</code> (AAR <code>assets/droidxray/index.html.gzip</code>)",
        "<strong>116.443 B</strong> (113,71 KiB)",
        "&le; 184.320 B (180 KiB)",
        '<span class="pill">67.877 B Reserve</span> (63,2 % Auslastung; gzip-Header <code>1f 8b</code>)',
      ],
      [
        "<code>web-console/dist/index.html</code> (unkomprimiertes Einzel-HTML)",
        "<strong>399.185 B</strong> (389,83 KiB)",
        "Einzeldatei-Bundle",
        "Null externe CDN-Abrufe; 7 Tabs, 8 Sprachen und Hell-/Dunkel-Design",
      ],
      [
        "<code>tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs</code>",
        "<strong>23.266 B</strong> (22,72 KiB)",
        "0 npm-Laufzeit-Deps",
        '<span class="pill">0 Abhängigkeiten</span> (nur <code>node:*</code>-Kernmodule, Node &ge; 22.12.0)',
      ],
      [
        "<code>io.github.xuehua-s:droidxray:0.1.3</code> Debug-AAR",
        "<strong>353.370 B</strong> (345,1 KiB)",
        "&le; 358.400 B (350 KiB)",
        "Strikt <code>kotlin-stdlib</code> + <code>startup-runtime</code>; optionale SDKs <code>compileOnly</code>",
      ],
      [
        "<code>io.github.xuehua-s:droidxray-noop:0.1.3</code> Release-AAR",
        "<strong>8.345 B</strong> (8,1 KiB)",
        "Null-Footprint-Gate",
        "<code>+392 B</code> in <code>:sample-app</code> und <code>0 B</code> in <code>:sample-barebone</code> nach R8",
      ],
    ],
    ciHeading: "2. CI-erzwungene Budgets & Release-Null-Footprint-Gates",
    ciLead:
      "Jeder PR und jedes Release führt <code>VerifyReleaseZeroFootprintTask</code>, <code>VerifyWebConsoleSizeTask</code>, <code>VerifyNoopApiParityTask</code> und <code>VerifyMavenPomPurityTask</code> auf <code>:sample-app</code> und <code>:sample-barebone</code> mit R8 aus:",
    ciCols: ["Invariante", "CI-Schwellenwert", "Prüf-Gate"],
    ciRows: [
      [
        "<strong>Release-APK-DEX-Delta</strong> (integriert vs. Basis)",
        "<strong>&lt; 2.048 B</strong> (gemessen +392 B / 0 B)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES</code>",
      ],
      [
        "<strong>Interne Klassen im Release</strong>",
        "<strong>0 Klassen</strong> (<code>io.droidxray.internal.*</code>)",
        "<code>dexdump</code> + R8-<code>mapping.txt</code>-Audit",
      ],
      [
        "<strong>Release-Manifest-Reinheit</strong>",
        "<strong>0 Provider · 0 zusätzliche INTERNET-Rechte</strong>",
        "<code>aapt2</code>-Prüfung auf <code>:sample-barebone</code>",
      ],
      [
        "<strong>Gesamtgröße Debug- &amp; Release-AAR</strong>",
        "<strong>&le; 358.400 B</strong> (&le; 350 KiB)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES</code>",
      ],
      [
        "<strong>Gzip-Größe der Web-Konsole</strong>",
        "<strong>&le; 184.320 B</strong> (&le; 180 KiB)",
        "<code>VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES</code>",
      ],
      [
        "<strong>Binäre Public-API-Parität</strong>",
        "<strong>100 % byte-identisch</strong>",
        "<code>./gradlew verifyNoopApiParity</code> (Binary Compatibility Validator)",
      ],
    ],
    sloHeading: "3. Laufzeit-, Speicher- & Kontext-Schutz-SLOs",
    sloLead:
      "Definiert in <code>docs/01-PRD-and-Scope.md</code>, <code>docs/04-Technical-Architecture.md</code> und <code>docs/07-Golden-Verification.md</code>:",
    sloCols: ["Laufzeitdimension", "Limit / Ziel-SLO", "Architekturmechanismus"],
    sloRows: [
      [
        "<strong>Kaltstart-Kosten im Main-Thread</strong>",
        "<strong>&lt; 3 ms</strong>",
        "<code>DroidXRayInitializer</code> startet nach dem ersten Frame asynchron im Hintergrund-Pool",
      ],
      [
        "<strong>UI-Baum-Erfassung im Main-Thread</strong>",
        "Ziel <strong>&lt; 8 ms</strong> / Limit <strong>1.500 ms</strong>",
        "Minimaler View-+Compose-Snapshot im Main-Thread; JSON-Serialisierung im Hintergrund",
      ],
      [
        "<strong>Netzwerk-Ringpuffer-Limit</strong>",
        "<strong>200 Einträge</strong> &amp; <strong>4 MB</strong> Limit",
        "<code>256 KB</code> je Body; Binärmedien &amp; SSE ohne Kopie übersprungen",
      ],
      [
        "<strong>Stabiles Heap-Wachstum unter Last</strong>",
        "<strong>&le; 8 MB</strong>",
        "50 parallele 200-KB-HTTP-Streams + 25 QPS Probes über 30 s",
      ],
      [
        "<strong>Synchrones Post-Crash-Schreiben</strong>",
        "<strong>&lt; 5 ms</strong> synchron",
        "Speichert Stacktrace, 20 PID-Logs &amp; 12 fehlgeschlagene Requests vor Weiterleitung",
      ],
      [
        "<strong>MCP-Antwortlimit pro Tool-Aufruf</strong>",
        "<strong>&le; 32.768 UTF-8 B</strong> (32 KB)",
        "<code>McpOutputGuard</code> kürzt strukturiert mit <code>truncated: true</code> &amp; Paginierung",
      ],
    ],
    reproHeading: "4. Jede Messung lokal reproduzieren",
    reproLead:
      "Voraussetzungen: <code>JDK 21</code>, <code>Android SDK 35</code>, <code>Node.js &gt;= 22.12.0</code> und <code>pnpm 10+</code>:",
  },
};
