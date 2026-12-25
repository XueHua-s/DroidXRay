export const PLATFORM_BENCH = {
  crossPlatform: {
    title: "Débogage Android React Native, Expo, Flutter, KMP et Capacitor — DroidXRay",
    description:
      "Déboguez vos apps Android React Native, Expo, Flutter, Kotlin Multiplatform (KMP) et Capacitor avec DroidXRay MCP et la console web. Matrice et recettes prêtes à copier.",
    ogImageAlt:
      "Guide multiplateforme Android DroidXRay pour React Native, Expo, Flutter, Kotlin Multiplatform et Capacitor",
    breadcrumb: "Guide Multiplateforme",
    aboutTopics: [
      "Débogage Android React Native",
      "Mock OkHttpClientProvider sous Expo",
      "Inspecteur sqflite Android Flutter",
      "Débogage Compose Kotlin Multiplatform",
      "Inspecteur stockage Android Capacitor",
    ],
    howToName: "Intégrer DroidXRay sur Android pour React Native, Expo, Flutter, KMP et Capacitor",
    howToSteps: [
      {
        name: "Ajouter les dépendances Gradle DroidXRay au module Android",
        text: 'Ajoutez debugImplementation("io.github.xuehua-s:droidxray:0.1.3") et releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3") (plus profileImplementation vers noop sous Flutter).',
        hash: "#react-native",
      },
      {
        name: "Brancher OkHttpClientProvider sous React Native ou Ktor sous KMP",
        text: "Ajoutez DroidXRayOkHttp.interceptor() à OkHttpClientProvider dans React Native/Expo pour capturer et mocker fetch/axios, ou au moteur OkHttp de Ktor en KMP.",
        hash: "#react-native",
      },
      {
        name: "Optionnel : exposer l'état Dart Flutter via MethodChannel",
        text: "Enregistrez DroidXRay.registerCustomTool dans MainActivity.kt pour relier Riverpod, Bloc ou Dio à MCP et au navigateur.",
        hash: "#flutter",
      },
      {
        name: "Connecter le navigateur ou votre agent de code",
        text: "Exécutez adb forward tcp:18080 tcp:18080 pour http://localhost:18080 ou droidxray-mcp-bridge sans conflit avec Metro 8081.",
        hash: "#connect",
      },
    ],
    h1: "Débogage Android pour React Native, Expo, Flutter, KMP et Capacitor",
    lead: "Les apps multiplateformes Android s'exécutent dans des processus Android standard partageant SQLite, <code>SharedPreferences</code>, MMKV, fichiers sandbox et <code>OkHttp</code>. Ajoutez DroidXRay dans <code>android/</code> pour <strong>&lt; 2 Ko Release DEX</strong>.",
    matrixHeading: "Matrice de compatibilité par framework",
    matrixCols: [
      "Capacité",
      "React Native (0.73+) & Expo",
      "Flutter (3.22+)",
      "Kotlin Multiplatform (KMP / CMP)",
      "Capacitor / Hybrid WebView",
    ],
    matrixRows: [
      [
        "<strong>SQLite et export <code>.db</code></strong>",
        "Auto : AsyncStorage (<code>RKStorage</code>), <code>expo-sqlite</code> (<code>files/SQLite/</code>), WatermelonDB, quick-sqlite, op-sqlite",
        "Auto : <code>sqflite</code> (<code>databases/</code>) et <code>drift</code> (<code>app_flutter/</code>)",
        "Auto : Room KMP, SQLDelight (<code>AndroidSqliteDriver</code>)",
        "Auto : <code>@capacitor-community/sqlite</code>",
      ],
      [
        "<strong>Clé-valeur (SP / DataStore / MMKV)</strong>",
        "Auto SP ; 1 ligne Debug init pour <code>react-native-mmkv</code> v4",
        "Auto <code>FlutterSharedPreferences</code> et plugin <code>mmkv</code>",
        "Auto <code>multiplatform-settings</code> et MMKV ; DataStore 1 ligne",
        "Auto <code>@capacitor/preferences</code> (<code>CapacitorStorage</code>)",
      ],
      [
        "<strong>Fichiers sandbox</strong>",
        "Auto (<code>expo-file-system</code>, <code>react-native-fs</code>)",
        "Auto (dossiers <code>path_provider</code>)",
        "Auto",
        "Auto (<code>@capacitor/filesystem</code>)",
      ],
      [
        "<strong>Réseau et Mock live</strong>",
        "<strong>Hook 4 lignes <code>OkHttpClientProvider</code></strong> capture &amp; mocke fetch/axios",
        "Sockets Dart VM ; exposez Dio via outil <code>MethodChannel</code>",
        "<strong>1 ligne Ktor <code>OkHttp</code></strong> capture &amp; mocke tous les appels",
        "WebView Chromium ; plugins natifs OkHttp pris en charge",
      ],
      [
        "<strong>Écran live, arbre UI et actions</strong>",
        "Écran live + arbre Paper/Fabric (<code>testID</code> → <code>testTag</code>) + <code>ui_perform_action</code>",
        "Écran <code>FlutterSurfaceView</code> + <strong>Sémantique Flutter (<code>ui_dump_hierarchy</code>)</strong> + <code>ui_perform_action</code>",
        "Écran live + <strong>Compose Multiplatform 100 % natif</strong> + <code>ui_perform_action</code>",
        "Écran WebView + <code>ui_perform_action</code> ; complétez avec <code>chrome://inspect</code> pour le DOM",
      ],
      [
        "<strong>Journaux et outils IA</strong>",
        "Auto (<code>ReactNativeJS</code> + crashes natifs) + custom tools",
        "Auto (logs <code>flutter</code> + JNI) + outil MethodChannel",
        "Auto + <code>registerCustomTool</code>",
        "Auto (console Chromium) + custom tools",
      ],
    ],
    rnHeading: "1. React Native (0.73+ / Nouvelle Architecture) et Expo",
    rnLead:
      'React Native <code>0.77+</code> et Expo SDK <code>53+</code> livrent déjà Kotlin <code>2.0.21+</code>. Sur RN <code>0.73–0.76</code>, définissez <code>kotlinVersion = "2.0.21"</code> dans <code>android/build.gradle</code>.',
    rnHookLead:
      "Capturez et mockez en direct toutes les requêtes JS <code>fetch()</code>, <code>axios</code> et <code>XMLHttpRequest</code> dans <code>MainApplication.kt</code> tout en préservant cookies et cache 10 Mo :",
    rnNotes: [
      "<code>AsyncStorage</code> apparaît automatiquement comme base SQLite <code>RKStorage</code> (table <code>catalystLocalStorage</code>).",
      "Pour <code>react-native-mmkv</code> v4, ajoutez <code>if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)</code> afin d'éditer les clés en direct.",
      "Metro (<code>8081</code>) et DroidXRay (<code>18080</code>) coexistent sans aucun conflit de port.",
    ],
    flutterHeading: "2. Flutter (3.22+)",
    flutterLead:
      "Vérifiez Kotlin <code>2.0.21+</code> et associez <code>profile</code> ainsi que <code>release</code> à <code>droidxray-noop</code> pour préserver <code>flutter run --profile</code> :",
    flutterBridgeLead:
      "<code>sqflite</code>, <code>drift</code> (<code>app_flutter/</code>), <code>FlutterSharedPreferences</code>, <code>mmkv</code>, <code>path_provider</code>, écran live, <strong>Sémantique Flutter (<code>ui_dump_hierarchy</code>)</strong>, <code>ui_perform_action</code> in-process et logs Dart fonctionnent d'emblée ; exposez Riverpod/Bloc/Dio via <code>MethodChannel</code> :",
    kmpHeading: "3. Kotlin Multiplatform (KMP et Compose Multiplatform)",
    kmpLead:
      "KMP et Compose Multiplatform tournent nativement sur Kotlin 2.0+, <code>AndroidComposeView</code>, Room KMP, SQLDelight et Ktor <code>OkHttp</code> :",
    capHeading: "4. Capacitor et WebView hybride",
    capLead:
      "Capacitor Android fonctionne même sans ajouter le plugin Kotlin : deux lignes Groovy dans <code>android/app/build.gradle</code> suffisent pour inspecter <code>@capacitor/preferences</code>, <code>@capacitor-community/sqlite</code>, <code>@capacitor/filesystem</code>, l'écran WebView et la console Chromium.",
    connectHeading: "5. Connecter navigateur et outils IA",
  },
  benchmarks: {
    title: "Mesures vérifiées d'empreinte, latence et zéro impact Release — DroidXRay",
    description:
      "Tailles réelles mesurées en v0.1.3 (116 443 o Web UI, +392 o / 0 o Release DEX), budgets CI, SLOs d'exécution et commandes de reproduction locale.",
    ogImageAlt:
      "Mesures vérifiées DroidXRay v0.1.3 : 113,7 Kio Web UI, +392 o / 0 o Release DEX et budgets CI",
    breadcrumb: "Mesures et budgets",
    aboutTopics: [
      "Tailles mesurées des artefacts DroidXRay v0.1.3",
      "Vérification Android R8 empreinte zéro Release",
      "Budget gzip console web embarquée",
      "SLO démarrage thread principal Android",
      "Plafond 32 Ko des réponses MCP",
    ],
    h1: "Mesures vérifiées d'empreinte, latence et zéro impact Release",
    lead: "Cette page distingue strictement les <strong>artefacts directement mesurés en v0.1.3</strong> des <strong>budgets CI Gradle et SLOs d'architecture</strong>, tous reproductibles localement.",
    measuredHeading: "1. Tailles d'artefacts mesurées (build v0.1.3)",
    measuredCols: ["Artefact", "Taille mesurée", "Budget strict", "Marge / profil de dépendances"],
    measuredRows: [
      [
        "<code>web-console/dist/index.html.gz</code> (AAR <code>assets/droidxray/index.html.gzip</code>)",
        "<strong>116 443 o</strong> (113,71 Kio)",
        "&le; 184 320 o (180 Kio)",
        '<span class="pill">67 877 o de marge</span> (63,2 % du budget ; en-tête gzip <code>1f 8b</code>)',
      ],
      [
        "<code>web-console/dist/index.html</code> (HTML monofichier non compressé)",
        "<strong>399 185 o</strong> (389,83 Kio)",
        "Fichier unique",
        "Zéro requête CDN externe ; 7 onglets, 8 langues et thèmes clair/sombre",
      ],
      [
        "<code>tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs</code>",
        "<strong>23 266 o</strong> (22,72 Kio)",
        "Zéro dep npm runtime",
        '<span class="pill">0 dépendance</span> (modules <code>node:*</code> natifs, Node &ge; 22.12.0)',
      ],
      [
        "<code>io.github.xuehua-s:droidxray:0.1.3</code> AAR Debug",
        "<strong>353 370 o</strong> (345,1 Kio)",
        "&le; 358 400 o (350 Kio)",
        "Strictement <code>kotlin-stdlib</code> + <code>startup-runtime</code> ; SDKs optionnels <code>compileOnly</code>",
      ],
      [
        "<code>io.github.xuehua-s:droidxray-noop:0.1.3</code> AAR Release",
        "<strong>8 345 o</strong> (8,1 Kio)",
        "Contrôle empreinte zéro",
        "<code>+392 o</code> sur <code>:sample-app</code> et <code>0 o</code> sur <code>:sample-barebone</code> après R8",
      ],
    ],
    ciHeading: "2. Budgets stricts CI et portes Release zéro empreinte",
    ciLead:
      "Chaque PR et release exécute <code>VerifyReleaseZeroFootprintTask</code>, <code>VerifyWebConsoleSizeTask</code>, <code>VerifyNoopApiParityTask</code> et <code>VerifyMavenPomPurityTask</code> sur <code>:sample-app</code> et <code>:sample-barebone</code> avec R8 activé :",
    ciCols: ["Invariant", "Seuil imposé en CI", "Tâche de contrôle"],
    ciRows: [
      [
        "<strong>Delta DEX APK Release</strong> (intégré vs base)",
        "<strong>&lt; 2 048 o</strong> (mesuré +392 o / 0 o)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES</code>",
      ],
      [
        "<strong>Fuite de classes internes en Release</strong>",
        "<strong>0 classe</strong> (<code>io.droidxray.internal.*</code>)",
        "Audit <code>dexdump</code> + R8 <code>mapping.txt</code>",
      ],
      [
        "<strong>Pureté du manifeste Release</strong>",
        "<strong>0 provider · 0 permission INTERNET ajoutée</strong>",
        "Vérification <code>aapt2</code> sur <code>:sample-barebone</code>",
      ],
      [
        "<strong>Taille totale AAR Debug et Release</strong>",
        "<strong>&le; 358 400 o</strong> (&le; 350 Kio)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES</code>",
      ],
      [
        "<strong>Taille Gzip console web embarquée</strong>",
        "<strong>&le; 184 320 o</strong> (&le; 180 Kio)",
        "<code>VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES</code>",
      ],
      [
        "<strong>Parité binaire d'API publique</strong>",
        "<strong>100 % identique octet par octet</strong>",
        "<code>./gradlew verifyNoopApiParity</code> (Binary Compatibility Validator)",
      ],
    ],
    sloHeading: "3. SLOs de latence, mémoire et contexte runtime",
    sloLead:
      "Définis dans <code>docs/01-PRD-and-Scope.md</code>, <code>docs/04-Technical-Architecture.md</code> et <code>docs/07-Golden-Verification.md</code> :",
    sloCols: ["Dimension runtime", "Plafond / SLO cible", "Mécanisme architectural"],
    sloRows: [
      [
        "<strong>Coût thread principal au démarrage à froid</strong>",
        "<strong>&lt; 3 ms</strong>",
        "<code>DroidXRayInitializer</code> diffère le démarrage vers le pool arrière-plan après la première image",
      ],
      [
        "<strong>Passage thread principal pour l'arbre UI</strong>",
        "Cible <strong>&lt; 8 ms</strong> / limite <strong>1 500 ms</strong>",
        "Capture minimale View + Compose sur le thread principal ; JSON sérialisé hors thread UI",
      ],
      [
        "<strong>Plafond mémoire tampon réseau</strong>",
        "<strong>200 entrées</strong> et <strong>4 Mo</strong> max",
        "Plafond <code>256 Ko</code> par corps ; médias binaires et SSE ignorés sans copie",
      ],
      [
        "<strong>Croissance stable du heap sous charge</strong>",
        "<strong>&le; 8 Mo</strong>",
        "50 flux HTTP 200 Ko concurrents + 25 QPS de sondes pendant 30 s",
      ],
      [
        "<strong>Écriture synchrone post-crash</strong>",
        "<strong>&lt; 5 ms</strong> synchrone",
        "Sauvegarde la pile fatale, 20 logs PID et 12 échecs HTTP avant délégation",
      ],
      [
        "<strong>Plafond réponse MCP par outil</strong>",
        "<strong>&le; 32 768 o UTF-8</strong> (32 Ko)",
        "<code>McpOutputGuard</code> tronque proprement avec <code>truncated: true</code> et curseurs",
      ],
    ],
    reproHeading: "4. Reproduire chaque mesure en local",
    reproLead:
      "Prérequis : <code>JDK 21</code>, <code>Android SDK 35</code>, <code>Node.js &gt;= 22.12.0</code> et <code>pnpm 10+</code> :",
  },
};
