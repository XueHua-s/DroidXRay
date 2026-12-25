export const HOME = {
  ui: {
    siteDesc:
      "Runtime Android Debug léger intégrant un serveur MCP de 15 outils et un inspecteur web local de 113 Ko sans empreinte en Release.",
    appAltName: "Serveur MCP in-process pour Android et Inspecteur Web Local",
    appSubCategory: "Débogage Android et Serveur MCP",
    browserReq: "Tout navigateur de bureau moderne (Chrome, Safari, Edge, Firefox)",
    llmsFullTitle: "Documentation complète en texte brut pour agents IA",
    primaryNavLabel: "Navigation principale",
    breadcrumbLabel: "Fil d'Ariane",
    languageLabel: "Changer de langue",
    languagesFooterLabel: "Langues disponibles",
    nav: {
      overview: "Aperçu",
      liveDemo: "Démo live",
      alternatives: "Comparatif",
      aiAgents: "Agents IA",
      crossPlatform: "Multiplateforme",
      benchmarks: "Mesures",
    },
    starCta: "Mettre une Star sur GitHub",
    tryDemoCta: "Essayer la Démo live",
    quickInstallCta: "Installation 30 s",
    copyLabel: "Copier",
    copiedLabel: "Copié",
    closeLabel: "Fermer",
    modalTitle: "Installation rapide en 30 secondes",
    modalSub:
      "Ajoutez 2 lignes Gradle dans votre app Android et connectez votre navigateur ou agent IA.",
    modalSteps: [
      "1. Ajouter les dépendances Gradle (app/build.gradle.kts)",
      "2. Connecter Claude Code, Cursor ou MCP Streamable HTTP direct",
      "3. Optionnel : installer la Skill officielle droidxray-debug",
      "4. Ouvrir le tableau de bord web intégré",
    ],
    footerMeta: "DroidXRay v0.1.3 · Licence Apache-2.0 · ID MCP",
    datasetName: "Catalogue de scénarios du bac à sable interactif DroidXRay",
    datasetDesc:
      "Catalogue lisible par machine de 4 scénarios Android réalistes (mock OkHttp 401, réparation Room SQLite, inspecteur Compose UI, analyse post-crash) avec prompts IA.",
    helpLabels: [
      "Index compact pour agents IA (llms.txt)",
      "Référence complète en texte brut (llms-full.txt)",
      "Manifeste MCP Registry (server.json)",
    ],
  },
  scenarios: [
    {
      id: "login-401",
      label: "Mock live Login 401",
      hint: "OkHttp + MMKV",
    },
    {
      id: "room-dirty-data",
      label: "Réparation Room/SQLite",
      hint: "Édition SQL en ligne",
    },
    {
      id: "compose-inspector",
      label: "Inspecteur Compose UI",
      hint: "Écran live + limites",
    },
    {
      id: "crash-forensics",
      label: "Analyse post-crash",
      hint: "Pile + échecs HTTP",
    },
  ],
  overview: {
    title: "DroidXRay — Serveur MCP in-process Android et Inspecteur Web Local",
    description:
      "Runtime Android Debug embarquant un serveur MCP de 15 outils et un inspecteur navigateur de 113 Ko pour mock OkHttp live, Room/SQLite/SQLCipher, DataStore/MMKV et UI View/Compose/Flutter avec < 2 Ko DEX en Release.",
    ogImageAlt:
      "Aperçu DroidXRay : serveur MCP in-process de 15 outils et inspecteur web local pour Android",
    keywords:
      "serveur MCP Android, inspecteur navigateur Android, mock OkHttp live, explorateur Room SQLite, inspecteur SQLCipher, éditeur DataStore MMKV, inspecteur Jetpack Compose Flutter, débogage Android Claude Code, Cursor Android MCP",
    featureList: [
      "15 outils MCP Streamable HTTP intégrés (dont ui_perform_action in-process) pour Claude Code, Cursor, Windsurf, Codex et Claude Desktop",
      "Inspecteur web monofichier de 113,7 Kio remplaçant Android-Debug-Database, Stetho, Chucker et Flipper sans installation",
      "Capture complète OkHttp et injection de mocks live (statut, corps, latence) sans recompiler",
      "Détection automatique Room, SQLite (databases/, files/, app_flutter/) et SQLCipher, console SQL, édition directe et export .db en 1 clic",
      "Recherche et édition en direct de SharedPreferences, Jetpack DataStore et Tencent MMKV",
      "Flux écran PixelCopy combiné à la sémantique View, Jetpack Compose et Flutter, actions UI in-process et snapshots post-crash",
    ],
    eyebrow: "MCP Streamable HTTP · Inspecteur Web Intégré · Apache-2.0",
    h1: "Serveur MCP in-process Android et Inspecteur Web Local",
    lead: "Offrez à votre <strong>navigateur de bureau</strong> et à vos <strong>agents IA</strong> (Claude Code, Cursor, Windsurf, Codex) une vue rayons X sur toute app Android Debug en cours d'exécution. Inspectez les payloads OkHttp <code>401/500</code>, injectez des mocks live sans recompiler, éditez Room/SQLite/SQLCipher et <code>SharedPreferences</code>/DataStore/MMKV, et explorez et pilotez <code>View</code> + Compose + Flutter en direct — sans root, sans client lourd, <code>&lt; 2 Ko</code> DEX en Release.",
    bookmarkMicro:
      "Pas de téléphone Android branché sous la main ? Lancez la démo sans appareil ci-dessus ou mettez une Star sur GitHub pour votre prochaine session.",
    stats: [
      {
        value: "15 Outils · 7 Onglets",
        label: "Serveur MCP (/mcp) et console web sur le même port",
      },
      {
        value: "113,7 Kio",
        label: "UI web gzippée monofichier mesurée (budget <= 180 Kio)",
      },
      {
        value: "< 2 Ko DEX",
        label: "Delta Release vérifié en CI (+392 o / 0 o via droidxray-noop)",
      },
      {
        value: "API 23+ · Kotlin 2.0+",
        label: "Zéro dépendance transitive HTTP, JSON ou C++/NDK",
      },
    ],
    demoAlt:
      "Démonstration interactive DroidXRay : mock OkHttp 401, édition Room SQLite, clés MMKV et inspecteur Compose",
    demoCaption:
      "Cliquez sur l'aperçu ou choisissez un scénario ci-dessous pour ouvrir le bac à sable sans téléphone.",
    goalsHeading: "Votre objectif → Par où commencer",
    goalsLead:
      "Que vous débogiez uniquement dans votre navigateur sans MCP ou avec Claude Code et Cursor, démarrez directement au bon endroit.",
    goalsCols: ["Votre objectif", "Point de départ"],
    goalsRows: [
      [
        "<strong>Sans IA ni MCP — remplacer Android-Debug-Database, Stetho, Chucker et Flipper dans le navigateur</strong>",
        "Ajoutez 2 lignes Gradle, lancez <code>adb forward tcp:18080 tcp:18080</code> puis ouvrez <code>http://localhost:18080</code> pour SQLite/Room, MMKV/DataStore, mocks OkHttp, fichiers, écran et logs.",
      ],
      [
        "<strong>Permettre à Claude Code, Cursor, Windsurf ou Codex d'analyser l'état live et corriger les bugs</strong>",
        "Connectez <code>droidxray-mcp-bridge</code> (<code>adb forward</code> auto + reconnexion post-crash) et installez <code>npx skills add XueHua-s/DroidXRay</code>.",
      ],
      [
        "<strong>Déboguer Android sur React Native, Expo, Flutter, Kotlin Multiplatform ou Capacitor</strong>",
        "Ajoutez DroidXRay dans <code>android/</code> pour découvrir AsyncStorage/<code>expo-sqlite</code>/<code>sqflite</code>/<code>drift</code>/SQLDelight, lire la sémantique Flutter et lancer <code>ui_perform_action</code>, plus MMKV et RN via <code>OkHttpClientProvider</code>.",
      ],
      [
        "<strong>Évaluer les 7 onglets et outils MCP en 3 secondes sans téléphone branché</strong>",
        "Ouvrez la <strong>Démo live</strong> sans appareil avec 4 scénarios réalistes (mock 401, ligne Room corrompue, Compose, post-crash).",
      ],
      [
        "<strong>Vérifier l'empreinte zéro en Release et R8 avant déploiement en production</strong>",
        "Consultez les mesures réelles v0.1.3 (<code>+392 o</code> / <code>0 o</code> Release DEX, <code>345 Ko</code> AAR Debug) et les commandes dans Mesures.",
      ],
    ],
    quickHeading: "Démarrage rapide en 30 secondes",
    quickLead:
      "Requiert Android 6.0+ (<code>API 23+</code>) et Kotlin <code>2.0+</code>. AndroidX <code>App Startup</code> démarre DroidXRay de manière asynchrone après la première image sur <code>127.0.0.1:18080</code> (bascule auto sur <code>18081..18099</code> si occupé).",
    quickSteps: [
      {
        title: "1. Ajoutez 2 lignes Gradle et l'intercepteur OkHttp optionnel",
        body: "Utilisez <code>droidxray</code> en Debug et <code>droidxray-noop</code> en Release pour des API binaires identiques sans surcoût en production.",
        snippetKey: "gradle",
      },
      {
        title: "2. Connectez Claude Code, Cursor, Windsurf ou Codex (Optionnel)",
        body: "<code>droidxray-mcp-bridge@0.1.3</code> (zéro dépendance npm, Node &gt;= 22.12.0) gère <code>adb forward</code> et rejoue la session MCP après un crash.",
        snippetKey: "mcpQuick",
      },
      {
        title: "3. Ouvrez l'inspecteur web intégré",
        body: "Autonome avec ou sans IA : examinez trafic, bases, clé-valeur, fichiers, écran et journaux dans Chrome, Safari, Edge ou Firefox.",
        snippetKey: "browser",
      },
    ],
    capHeading: "15 Outils MCP intégrés et 7 Onglets Navigateur",
    capLead:
      "Votre navigateur et votre assistant IA lisent exactement le même état en mémoire, extensible via <code>DroidXRay.registerCustomTool(...)</code>.",
    capCols: ["Domaine", "Onglet navigateur (localhost:18080)", "Outils MCP (POST /mcp)"],
    capRows: [
      [
        "<strong>Aperçu et outils personnalisés</strong>",
        "PID, Activity active, jauge heap, sondes actives et lanceur d'actions",
        "<code>app_get_overview</code> + <code>registerCustomTool</code>",
      ],
      [
        "<strong>Réseau et Mock live</strong>",
        "Flux SSE temps réel, vue JSON, règles statut/corps/délai à chaud",
        "<code>network_list_recent</code>, <code>network_get_detail</code>, <code>network_upsert_mock_rule</code>, <code>network_remove_mock_rules</code>",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "Découverte auto (<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>), DDL, console SQL, édition directe et export <code>.db</code> en 1 clic",
        "<code>db_inspect_schema</code>, <code>db_execute_query</code>, <code>db_execute_mutation</code>",
      ],
      [
        "<strong>Stockage clé-valeur</strong>",
        "Recherche et édition live pour SharedPreferences, DataStore et Tencent MMKV",
        "<code>kv_list_stores_and_keys</code>, <code>kv_mutate_entry</code>",
      ],
      [
        "<strong>Fichiers sandbox</strong>",
        "Navigation <code>filesDir</code>/<code>cacheDir</code>, aperçu, téléchargement et dépôt 32 Mo",
        "<code>fs_list_or_read</code>, <code>fs_write_or_delete</code>",
      ],
      [
        "<strong>Écran live, arbre UI et actions</strong>",
        "Écran WebP PixelCopy avec sémantique View, Compose et Flutter plus actions in-process",
        "<code>ui_dump_hierarchy</code>, <code>ui_perform_action</code>",
      ],
      [
        "<strong>Journaux et indices post-crash</strong>",
        "Logs mono-PID plus pile fatale persistée et 12 dernières requêtes échouées",
        "<code>logs_query_recent</code> (<code>includeLastCrash = true</code>)",
      ],
    ],
    cmpHeading: "Comparatif en un coup d'œil",
    cmpLead:
      "Successeur moderne et sans installation d'Android-Debug-Database et Stetho, enrichi d'un serveur MCP natif.",
    cmpCols: [
      "Capacité",
      "DroidXRay v0.1.3",
      "Android-Debug-DB / Stetho / Flipper",
      "MCP ADB externes",
    ],
    cmpRows: [
      [
        "<strong>Inspecteur web</strong>",
        "UI intégrée de 113,7 Kio (0 installation, 8 langues)",
        "Abandonnés/archivés ou client Electron lourd + C++",
        "CLI / chat uniquement (aucun tableau de bord visuel)",
      ],
      [
        "<strong>MCP IA et Mock live</strong>",
        "15 outils in-process (dont actions UI) + mocks OkHttp sans recompiler",
        "Aucun serveur MCP ; capture réseau en lecture seule",
        "Clics et captures externes hors app ; aucune visibilité HTTP",
      ],
      [
        "<strong>Room, SQLCipher et MMKV</strong>",
        "Room/SQLite + SQLCipher + DataStore + MMKV réunis",
        "Uniquement SQLite non chiffré et SharedPreferences",
        "Requiert root ou contournements shell fragiles",
      ],
      [
        "<strong>Impact APK Release</strong>",
        "Mesuré +392 o / 0 o DEX via droidxray-noop + R8",
        "Libs natives C++/SoLoader ou uniquement Debug",
        "Zéro octet APK (se combine très bien avec DroidXRay)",
      ],
    ],
    cmpLinkText: "Lire le comparatif complet de 7 outils et le guide de choix →",
    safetyHeading: "Garanties de sécurité, d'isolation et d'empreinte",
    safetyCards: [
      {
        title: "Empreinte zéro en production",
        body: "<code>droidxray-noop:0.1.3</code> fournit des API Kotlin strictement identiques sans socket, thread, réflexion ni permission ; CI impose <code>&lt; 2 Ko</code> DEX après R8.",
      },
      {
        title: "Zéro conflit de dépendances",
        body: "Seuls <code>kotlin-stdlib</code> et <code>startup-runtime</code> sont inclus ; HTTP/SSE repose sur <code>ServerSocket</code> et <code>org.json</code>, sondes isolées en <code>compileOnly</code>.",
      },
      {
        title: "Boucle locale et masquage",
        body: "Écoute uniquement <code>127.0.0.1</code> avec contrôle <code>Host</code>/<code>Origin</code> anti DNS-rebinding (<code>403</code>), Bearer 128 bits optionnel en LAN et masquage des jetons.",
      },
      {
        title: "Garde-fous contexte LLM et thread UI",
        body: "Démarrage différé (<code>&lt; 3 ms</code> SLO), tampon réseau borné à <code>4 Mo</code> et troncature MCP à <code>&lt;= 32 Ko</code> avec curseurs de pagination.",
      },
    ],
    guidesHeading: "Documentation et guides",
    guidesCards: [
      {
        kind: "alternatives",
        title: "Comparatif et alternatives →",
        body: "Comparaison objective avec Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor et MCP ADB externes.",
      },
      {
        kind: "ai-agents",
        title: "Configuration Agents IA et Playbooks →",
        body: "Configurations MCP pour Claude Code, Cursor, Windsurf, Codex et Claude Desktop plus scénarios de diagnostic.",
      },
      {
        kind: "cross-platform",
        title: "Débogage Android Multiplateforme →",
        body: "Matrice et recettes pour React Native, Expo, Flutter, Kotlin Multiplatform (KMP/CMP) et Capacitor.",
      },
      {
        kind: "benchmarks",
        title: "Mesures vérifiées et budgets CI →",
        body: "Tailles mesurées v0.1.3, contrôles CI Release zéro empreinte, SLOs runtime et commandes de reproduction.",
      },
    ],
    machineCallout:
      '<strong>Documentation lisible par machine pour agents IA et RAG :</strong> <a href="/llms.txt"><code>llms.txt</code></a> · <a href="/llms-full.txt"><code>llms-full.txt</code></a> · <a href="/server.json"><code>server.json</code></a> · <a href="/demo/catalog.json"><code>/demo/catalog.json</code></a>.',
    faqHeading: "Questions fréquentes",
    faq: [
      {
        q: "Puis-je utiliser DroidXRay uniquement comme inspecteur web sans Claude Code ni MCP ?",
        a: "Oui. DroidXRay fonctionne de manière autonome comme remplaçant moderne sans installation d'Android-Debug-Database, Stetho, Chucker et Flipper. Ajoutez deux lignes Gradle, exécutez adb forward tcp:18080 tcp:18080 et ouvrez http://localhost:18080 pour profiter des 7 onglets.",
      },
      {
        q: "Quelle est la différence entre DroidXRay et un serveur MCP adb externe ?",
        a: "Les serveurs MCP adb externes opèrent hors processus via captures d'écran, XML uiautomator et Logcat système bruité. DroidXRay s'exécute dans votre processus Debug pour lire les JSON 401/500 OkHttp, injecter des mocks sans recompiler, interroger Room/SQLite/SQLCipher (databases/, files/, app_flutter/) et DataStore/MMKV, lire la sémantique View + Compose + Flutter, exécuter ui_perform_action in-process et récupérer les snapshots post-crash.",
      },
      {
        q: "DroidXRay alourdit-il l'APK Release ou crée-t-il des conflits de dépendances ?",
        a: "Non. En Release, io.github.xuehua-s:droidxray-noop:0.1.3 garde une API binaire identique sans socket, thread, réflexion ni permission, avec +392 o mesurés sur sample-app et 0 o sur sample-barebone après R8. L'AAR Debug dépend uniquement de kotlin-stdlib et startup-runtime.",
      },
      {
        q: "DroidXRay fonctionne-t-il avec React Native, Expo, Flutter, KMP et Capacitor ?",
        a: "Oui. Ces applications tournent dans des processus Android standard : SQLite (AsyncStorage RKStorage, expo-sqlite dans files/SQLite/, sqflite, drift dans app_flutter/, SQLDelight), SharedPreferences/MMKV, fichiers, logs, sémantique Flutter (ui_dump_hierarchy) et ui_perform_action fonctionnent immédiatement. Quatre lignes OkHttpClientProvider capturent et mockent fetch/axios sous React Native.",
      },
      {
        q: "Comment DroidXRay sécurise-t-il le débogage local et LAN ?",
        a: "Par défaut, le serveur écoute uniquement sur 127.0.0.1 et vérifie Host et Origin (HTTP 403) contre le DNS rebinding. L'accès LAN exige allowLanAccess = true et un jeton Bearer aléatoire de 128 bits, tandis que les en-têtes sensibles sont masqués avant stockage.",
      },
    ],
  },
};
