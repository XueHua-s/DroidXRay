export const COMPARE_AGENTS = {
  alternatives: {
    title: "DroidXRay vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor et MCP ADB",
    description:
      "Comparatif objectif de DroidXRay face à Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor et MCP ADB externes sur MCP, mocks OkHttp, Room/MMKV/DataStore et Release DEX.",
    ogImageAlt:
      "Tableau comparatif DroidXRay face à Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor et MCP ADB",
    breadcrumb: "Comparatif et alternatives",
    aboutTopics: [
      "Comparatif outils de débogage Android",
      "Alternative moderne à Android-Debug-Database",
      "Remplacement de Flipper et Stetho",
      "Mock API OkHttp en direct",
      "Serveur MCP in-process Android",
    ],
    h1: "DroidXRay vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor et MCP ADB externes",
    lead: "Les outils de débogage Android répondent à des besoins variés : overlays QA sur téléphone, inspecteurs d'IDE, automatisation UI externe ou inspection in-process navigateur/IA. Voici une matrice objective et un guide de choix transparent.",
    matrixHeading: "Matrice comparative des fonctionnalités",
    matrixCols: [
      "Fonctionnalité",
      "DroidXRay (v0.1.3)",
      "MCP ADB externes",
      "WormaCeptor",
      "Android-Debug-DB",
      "Chucker",
      "Flipper",
      "Stetho",
    ],
    matrixRows: [
      [
        "<strong>Serveur MCP IA</strong>",
        '<span class="pill">15 outils internes</span> (dont <code>ui_perform_action</code>) + adb forward &amp; reconnexion',
        "Taps externes, captures et Logcat uniquement",
        "Pas de MCP intégré",
        "Non",
        "Non",
        "Non",
        "Non",
      ],
      [
        "<strong>Réseau et Mock live</strong>",
        "Payloads OkHttp + <strong>mocks sans recompiler</strong>",
        "Aucune vue sur le trafic HTTP interne",
        "Capture OkHttp mobile",
        "Non",
        "Capture mobile (lecture seule)",
        "Plugin bureau (lecture seule)",
        "Chrome DevTools (archivé)",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "Détection auto (<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>) + SQLCipher + édition + export <code>.db</code>",
        "Root ou commandes shell fragiles",
        "Inspecteur BD sur mobile",
        "SQLite non chiffré (abandonné)",
        "Non",
        "Plugin BD bureau",
        "SQLite non chiffré DevTools",
      ],
      [
        "<strong>Clé-valeur</strong>",
        "SharedPreferences + DataStore + <strong>Tencent MMKV</strong>",
        "Non",
        "SP / DataStore",
        "SharedPreferences seul",
        "Non",
        "Plugin SharedPreferences",
        "SharedPreferences seul",
      ],
      [
        "<strong>Écran live, arbre UI et actions</strong>",
        "Écran WebP + View, <strong>Compose et Flutter</strong> + <code>ui_perform_action</code>",
        "XML uiautomator lent, sans Compose/Flutter",
        "Overlay Compose mobile",
        "Non",
        "Non",
        "Plugin layout (déprécié RN)",
        "Arbre View ancien",
      ],
      [
        "<strong>Indices post-crash</strong>",
        "Pile fatale, 20 logs PID et 12 requêtes échouées persistés",
        "Noyé dans Logcat global",
        "Vue crash mobile",
        "Non",
        "Notifications d'exceptions",
        "Déconnexion au crash",
        "Déconnexion au crash",
      ],
      [
        "<strong>Interface et bureau</strong>",
        "<strong>Console web 113,7 Kio</strong> (0 installation, 8 langues)",
        "CLI / hôte IA seul",
        "Overlay écran mobile",
        "Interface web datée",
        "Notification + Activity mobile",
        "Client Electron lourd",
        "Ancien chrome://inspect",
      ],
      [
        "<strong>Dépendances et Release</strong>",
        "kotlin-stdlib + startup seuls · <strong>Release &lt; 2 Ko</strong>",
        "Zéro dépendance app",
        "Deps Compose Debug (no-op dispo)",
        "AAR Debug seul",
        "Deps Room/UI Debug (no-op dispo)",
        "Deps natives SoLoader / C++",
        "Archivé (2021)",
      ],
    ],
    decisionHeading: "Quand choisir quel outil (Guide honnête)",
    decisionCards: [
      {
        title: "Choisissez DroidXRay si…",
        items: [
          "Vous voulez un inspecteur web moderne de 113 Ko sans installation pour remplacer Android-Debug-Database, Stetho et Flipper.",
          "Vous utilisez Claude Code, Cursor, Windsurf ou Codex pour lire les vrais payloads 401/500, Room/SQLCipher, MMKV/DataStore et balises Compose.",
          "Vous souhaitez des mocks OkHttp sans recompiler avec zéro conflit de dépendances et < 2 Ko Release DEX vérifiés en CI.",
        ],
      },
      {
        title: "Associez-le à un MCP ADB externe si…",
        items: [
          "Votre agent doit interagir avec les boîtes de permissions OS, paramètres système, notifications ou installer des APK entre plusieurs apps.",
          "Combinaison idéale : utilisez ui_perform_action et les sondes DroidXRay dans votre app, et adb externe pour les flux OS ou inter-apps.",
        ],
      },
      {
        title: "Choisissez Chucker ou WormaCeptor si…",
        items: [
          "Chucker : vos équipes QA testent loin d'un ordinateur et veulent partager des logs HTTP depuis une notification mobile.",
          "WormaCeptor : vous préférez un overlay Jetpack Compose sur le téléphone plutôt qu'une console navigateur ou MCP.",
        ],
      },
      {
        title: "Pourquoi les équipes quittent Android-Debug-Database, Stetho et Flipper",
        items: [
          "Android-Debug-Database et Stetho sont figés depuis des années sans DataStore, MMKV, Compose, SQLCipher, mocks ni MCP.",
          "Flipper impose une app Electron et des bibliothèques natives C++/SoLoader souvent incompatibles avec les builds Android/RN récents.",
        ],
      },
    ],
    faqHeading: "FAQ du comparatif",
    faq: [
      {
        q: "Quel est le meilleur remplaçant moderne d'Android-Debug-Database et Stetho ?",
        a: "DroidXRay succède directement à Android-Debug-Database et Stetho avec un tableau de bord navigateur de 113 Ko sur http://localhost:18080 couvrant Room/SQLite, SQLCipher, export .db, SharedPreferences, DataStore, MMKV, mocks OkHttp live, UI View/Compose/Flutter et 15 outils MCP (< 2 Ko DEX Release).",
      },
      {
        q: "Faut-il remplacer Flipper ou Chucker par DroidXRay ?",
        a: "Choisissez DroidXRay pour l'intégration MCP IA, les mocks OkHttp sans recompilation, l'inspection unifiée Room/DataStore/MMKV et une console web sans Electron ni C++. Gardez Chucker si la QA a besoin de notifications purement mobiles sans PC.",
      },
      {
        q: "Comment DroidXRay se compare-t-il à WormaCeptor et aux MCP ADB externes ?",
        a: "WormaCeptor privilégie un overlay Compose sur le téléphone ; DroidXRay expose une console web sans dépendance UI/SQLite plus 15 outils MCP (mocks live, MMKV, SQLCipher, sémantique Flutter et ui_perform_action in-process). Les MCP ADB externes complètent DroidXRay pour les boîtes OS et flux inter-apps.",
      },
    ],
    ctaCallout:
      "Envie de tester sans téléphone ? Lancez la Démo live ou consultez le Guide Agents IA.",
  },
  aiAgents: {
    title:
      "Déboguer Android avec Claude Code, Cursor, Windsurf, Codex et Claude Desktop — DroidXRay",
    description:
      "Connectez Claude Code, Cursor, Windsurf, OpenAI Codex et Claude Desktop à DroidXRay via MCP : configuration droidxray-mcp-bridge, Agent Skill et playbooks pratiques.",
    ogImageAlt:
      "Guide Agents IA DroidXRay : intégration MCP pour Claude Code, Cursor, Windsurf, Codex et Claude Desktop",
    breadcrumb: "Guide Agents IA",
    aboutTopics: [
      "Configuration MCP Claude Code Android",
      "Débogage Android avec Cursor",
      "Passerelle droidxray-mcp-bridge",
      "Playbook OkHttp 401 et mock live",
      "Analyse forensique post-crash Android",
    ],
    howToName:
      "Déboguer une app Android active avec Claude Code, Cursor, Windsurf, Codex et Claude Desktop",
    howToSteps: [
      {
        name: "Installer DroidXRay dans les builds Android Debug",
        text: 'Ajoutez debugImplementation("io.github.xuehua-s:droidxray:0.1.3") et releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3") dans app/build.gradle.kts puis attachez DroidXRayOkHttp.interceptor().',
        hash: "#client-setup",
      },
      {
        name: "Enregistrer droidxray-mcp-bridge dans votre client IA",
        text: "Exécutez claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp ou configurez mcp.json (Cursor/Windsurf/Claude Desktop) ou ~/.codex/config.toml (Codex).",
        hash: "#client-setup",
      },
      {
        name: "Installer la Skill officielle droidxray-debug",
        text: "Lancez npx skills add XueHua-s/DroidXRay afin que votre agent démarre par app_get_overview, applique les garde-fous SQL WHERE et nettoie ses mocks.",
        hash: "#agent-skill",
      },
      {
        name: "Inspecter l'état live et injecter des mocks sans recompiler",
        text: "Enchaînez network_list_recent(onlyErrors=true), network_get_detail, kv_list_stores_and_keys, db_execute_query, network_upsert_mock_rule et logs_query_recent(includeLastCrash=true).",
        hash: "#playbooks",
      },
    ],
    h1: "Déboguer Android avec Claude Code, Cursor, Windsurf, OpenAI Codex et Claude Desktop",
    lead: "Reliez votre assistant IA au serveur MCP Streamable HTTP embarqué de DroidXRay (<code>http://127.0.0.1:18080/mcp</code>) via <code>droidxray-mcp-bridge@0.1.3</code> (<code>Node.js &gt;= 22.12.0</code>, zéro dépendance). Le pont gère <code>adb forward</code> et rétablit la session après crash ou réinstallation.",
    setupHeading: "1. Extraits de configuration MCP",
    setupBlocks: [
      {
        title: "Claude Code (CLI)",
        snippetKey: "claudeCode",
      },
      {
        title: "Cursor (.cursor/mcp.json), Windsurf et Claude Desktop",
        snippetKey: "cursorJson",
      },
      {
        title: "OpenAI Codex CLI (~/.codex/config.toml)",
        snippetKey: "codexToml",
      },
      {
        title: "Multi-appareils USB (--serial) et authentification Wi-Fi / LAN (--token)",
        snippetKey: "multiDevice",
      },
    ],
    skillHeading: "2. Installer la Skill officielle droidxray-debug",
    skillLead:
      "Installez l'Agent Skill officielle (<code>skills/droidxray-debug/SKILL.md</code>) pour guider automatiquement Claude Code, Cursor, Codex et Antigravity sur l'ordre d'appel et la sécurité :",
    skillCallout:
      "<strong>Réflexes acquis par l'agent :</strong> s'orienter d'abord avec <code>app_get_overview</code>, filtrer via <code>network_list_recent(onlyErrors=true)</code>, lire <code>db_inspect_schema</code> avant tout SQL protégé par <code>WHERE</code> et nettoyer via <code>network_remove_mock_rules</code>.",
    playbooksHeading: "3. Playbooks concrets de diagnostic",
    playbooks: [
      {
        title: "Playbook A : Diagnostic OkHttp 401 et Mock live",
        meta: "Prompt : « J'ai cliqué sur Connexion sans réaction — inspecte DroidXRay et corrige. »",
        steps: [
          "<code>app_get_overview</code> vérifie l'Activity active et les sondes disponibles.",
          "<code>network_list_recent(onlyErrors=true)</code> remonte le <code>401</code> sur <code>/api/v1/profile</code>.",
          "<code>network_get_detail(requestId)</code> expose les en-têtes masqués et le JSON <code>TOKEN_EXPIRED</code>.",
          '<code>kv_list_stores_and_keys(engine="MMKV")</code> détecte un <code>refresh_token</code> vide.',
          "<code>network_upsert_mock_rule</code> injecte un <code>200 OK</code> live pour vérifier la reprise UI sans recompiler.",
          "<code>network_remove_mock_rules(clearAll=true)</code> supprime le mock après validation du correctif.",
        ],
      },
      {
        title: "Playbook B : Inspection Room, SQLite et SQLCipher",
        meta: 'Info : bases standard auto-découvertes ; bases chiffrées enregistrées via DroidXRaySqlite.register("cipher_db", db).',
        steps: [
          "<code>db_inspect_schema()</code> liste toutes les bases détectées et enregistrées.",
          '<code>db_inspect_schema(dbName="app.db")</code> retourne tables, colonnes, clés primaires et index.',
          "<code>db_execute_query</code> exécute des <code>SELECT</code> paramétrés en lecture seule.",
          "<code>db_execute_mutation</code> corrige en transaction tout en bloquant les écritures sans <code>WHERE</code>.",
        ],
      },
      {
        title: "Playbook C : SharedPreferences, DataStore et MMKV",
        meta: 'Info : SP et MMKV sont auto-découverts ; DataStore s\'enregistre via DroidXRayDataStore.register("user_prefs", dataStore).',
        steps: [
          "<code>kv_list_stores_and_keys()</code> énumère tous les espaces SP, DATASTORE et MMKV.",
          '<code>kv_list_stores_and_keys(engine="DATASTORE", storeName="user_prefs", keyContains="flag")</code> cible les flags.',
          "<code>kv_mutate_entry</code> écrit ou supprime des clés typées en déclenchant les listeners live.",
        ],
      },
      {
        title: "Playbook D : Reprise et analyse forensique post-crash",
        meta: "Lors d'un crash, DroidXRay écrit cacheDir/droidxray_last_crash.json de façon synchrone (< 5 ms).",
        steps: [
          "Au redémarrage, <code>droidxray-mcp-bridge</code> réactive <code>adb forward</code> et la session MCP.",
          "<code>logs_query_recent(includeLastCrash=true)</code> restitue la pile fatale, 20 logs PID et 12 requêtes échouées.",
          "Combinez avec <code>ui_dump_hierarchy</code> et <code>ui_perform_action</code> pour contrôler et tester l'écran restauré après correction.",
        ],
      },
    ],
    ctaCallout:
      "Vous utilisez React Native, Expo, Flutter, KMP ou Capacitor ? Ouvrez le Guide Multiplateforme ou consultez les 15 schémas dans llms-full.txt.",
  },
};
