export const COMPARE_AGENTS = {
  alternatives: {
    title: "DroidXRay vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor y MCPs ADB",
    description:
      "Comparativa objetiva entre DroidXRay y Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor y MCPs ADB externos en MCP, mocks OkHttp, Room/MMKV/DataStore y DEX Release.",
    ogImageAlt:
      "Matriz comparativa de DroidXRay frente a Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor y MCPs ADB",
    breadcrumb: "Alternativas y comparativa",
    aboutTopics: [
      "Comparativa de depuradores Android",
      "Alternativa moderna a Android-Debug-Database",
      "Reemplazo de Flipper y Stetho",
      "Mocking OkHttp en tiempo real",
      "Servidor MCP en proceso Android",
    ],
    h1: "DroidXRay vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor y MCPs ADB externos",
    lead: "Cada herramienta de depuración Android cubre un problema distinto: overlays en el teléfono, inspectores de IDE, automatización externa o inspección en proceso por navegador e IA. Aquí tienes una matriz objetiva y una guía honesta.",
    matrixHeading: "Matriz comparativa de capacidades",
    matrixCols: [
      "Capacidad",
      "DroidXRay (v0.1.3)",
      "MCPs ADB externos",
      "WormaCeptor",
      "Android-Debug-DB",
      "Chucker",
      "Flipper",
      "Stetho",
    ],
    matrixRows: [
      [
        "<strong>Servidor MCP IA</strong>",
        '<span class="pill">15 herramientas internas</span> (incl. <code>ui_perform_action</code>) + adb forward y reconexión',
        "Solo toques externos, capturas y Logcat",
        "Sin MCP integrado",
        "No",
        "No",
        "No",
        "No",
      ],
      [
        "<strong>Red y Mock en vivo</strong>",
        "Payloads OkHttp + <strong>mocks sin recompilar</strong>",
        "Sin acceso al tráfico HTTP interno",
        "Captura OkHttp en móvil",
        "No",
        "Captura en móvil (solo lectura)",
        "Plugin escritorio (solo lectura)",
        "Chrome DevTools (archivado)",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "Autodescubrimiento (<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>) + SQLCipher + edición + exportar <code>.db</code>",
        "Requiere root o shell frágil",
        "Inspector BD en móvil",
        "Solo SQLite sin cifrar (sin soporte)",
        "No",
        "Plugin escritorio BD",
        "SQLite sin cifrar en DevTools",
      ],
      [
        "<strong>Almacenamiento clave-valor</strong>",
        "SharedPreferences + DataStore + <strong>Tencent MMKV</strong>",
        "No",
        "SP / DataStore",
        "Solo SharedPreferences",
        "No",
        "Plugin SharedPreferences",
        "Solo SharedPreferences",
      ],
      [
        "<strong>Pantalla, árbol UI y acciones</strong>",
        "Pantalla WebP + View, <strong>Compose y Flutter</strong> + <code>ui_perform_action</code>",
        "XML uiautomator lento, sin Compose/Flutter",
        "Overlay Compose en móvil",
        "No",
        "No",
        "Plugin diseño (obsoleto RN)",
        "Solo árbol View clásico",
      ],
      [
        "<strong>Forense post-crash</strong>",
        "Guarda traza fatal, 20 logs del PID y 12 peticiones fallidas",
        "Oculto en Logcat global",
        "Visor crash en móvil",
        "No",
        "Historial de excepciones",
        "Se desconecta al fallar",
        "Se desconecta al fallar",
      ],
      [
        "<strong>Interfaz y escritorio</strong>",
        "<strong>Panel navegador 113,7 KiB</strong> (sin instalar, 8 idiomas)",
        "Solo CLI / cliente IA",
        "Overlay en pantalla del móvil",
        "Interfaz web obsoleta",
        "Notificación + Activity móvil",
        "App Electron pesada",
        "Antiguo chrome://inspect",
      ],
      [
        "<strong>Dependencias y Release</strong>",
        "Solo kotlin-stdlib + startup · <strong>Release &lt; 2 KB</strong>",
        "Sin dependencia en app",
        "Deps Compose en Debug (con no-op)",
        "Solo AAR Debug",
        "Deps Room/UI en Debug (con no-op)",
        "Deps nativas SoLoader / C++",
        "Archivado (2021)",
      ],
    ],
    decisionHeading: "Cuándo elegir cada herramienta (Guía honesta)",
    decisionCards: [
      {
        title: "Elige DroidXRay cuando…",
        items: [
          "Busques un inspector web moderno de 113 KB sin instalación para sustituir Android-Debug-Database, Stetho y Flipper.",
          "Uses Claude Code, Cursor, Windsurf o Codex y quieras que lean respuestas 401/500, Room/SQLCipher, MMKV/DataStore y etiquetas Compose.",
          "Necesites mocks OkHttp en vivo sin recompilar con cero conflictos de dependencias y < 2 KB Release DEX verificados en CI.",
        ],
      },
      {
        title: "Combínalo con MCPs ADB externos cuando…",
        items: [
          "Necesites interactuar con diálogos de permisos del sistema, ajustes del SO, notificaciones o instalar APKs entre distintas aplicaciones.",
          "Mejor patrón: usa ui_perform_action y las sondas de DroidXRay dentro de tu app, y reserva adb externo para flujos del sistema o entre apps.",
        ],
      },
      {
        title: "Elige Chucker o WormaCeptor cuando…",
        items: [
          "Chucker: testers de QA prueban builds Debug lejos de un portátil y quieren compartir logs HTTP desde notificaciones del móvil.",
          "WormaCeptor: prefieres un overlay Jetpack Compose dentro del teléfono en vez de un panel web de escritorio o MCP.",
        ],
      },
      {
        title: "Por qué migran equipos desde Android-Debug-Database, Stetho y Flipper",
        items: [
          "Android-Debug-Database y Stetho llevan años sin mantenimiento y carecen de DataStore, MMKV, Compose, SQLCipher, mocks y MCP.",
          "Flipper exige mantener una app Electron y bibliotecas C++/SoLoader propensas a romper builds modernos de Android y React Native.",
        ],
      },
    ],
    faqHeading: "Preguntas sobre la comparativa",
    faq: [
      {
        q: "¿Cuál es el mejor sustituto moderno de Android-Debug-Database y Stetho?",
        a: "DroidXRay es el sucesor directo de Android-Debug-Database y Stetho. Sirve un panel web de 113 KB en http://localhost:18080 con soporte de Room/SQLite, SQLCipher, exportación .db, SharedPreferences, DataStore, MMKV, mocks OkHttp en vivo, UI View/Compose/Flutter y 15 herramientas MCP con < 2 KB DEX en Release.",
      },
      {
        q: "¿Conviene usar DroidXRay en lugar de Flipper o Chucker?",
        a: "Elige DroidXRay si deseas integración MCP para agentes IA, mocks OkHttp sin recompilar, inspección unificada de Room/DataStore/MMKV y un panel web sin Electron ni C++. Mantén Chucker cuando QA necesite notificaciones en el propio teléfono sin ordenador.",
      },
      {
        q: "¿En qué se diferencia de WormaCeptor y los MCPs ADB externos?",
        a: "WormaCeptor ofrece un overlay Compose dentro del móvil, mientras que DroidXRay aporta un panel de navegador sin dependencias transitivas de UI/SQLite más 15 herramientas MCP (mocks en vivo, MMKV, SQLCipher, semántica Flutter y ui_perform_action en proceso). Los MCPs ADB externos complementan bien para diálogos del SO y flujos entre apps.",
      },
    ],
    ctaCallout:
      "¿Quieres probarlo sin teléfono? Abre la Demo en vivo o pasa a la Guía de Agentes IA.",
  },
  aiAgents: {
    title: "Depurar Android con Claude Code, Cursor, Windsurf, Codex y Claude Desktop — DroidXRay",
    description:
      "Conecta Claude Code, Cursor, Windsurf, OpenAI Codex y Claude Desktop a DroidXRay mediante MCP. Incluye configuraciones de droidxray-mcp-bridge, Agent Skill y playbooks.",
    ogImageAlt:
      "Guía de agentes IA DroidXRay: configuración MCP para Claude Code, Cursor, Windsurf, Codex y Claude Desktop",
    breadcrumb: "Guía de Agentes IA",
    aboutTopics: [
      "Configuración MCP Claude Code Android",
      "Depuración Android en Cursor",
      "Puente droidxray-mcp-bridge",
      "Playbook OkHttp 401 y mock en vivo",
      "Análisis forense tras fallos Android",
    ],
    howToName:
      "Depurar apps Android en ejecución con Claude Code, Cursor, Windsurf, Codex y Claude Desktop",
    howToSteps: [
      {
        name: "Instalar DroidXRay en compilaciones Android Debug",
        text: 'Añade debugImplementation("io.github.xuehua-s:droidxray:0.1.3") y releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3") en app/build.gradle.kts y conecta DroidXRayOkHttp.interceptor().',
        hash: "#client-setup",
      },
      {
        name: "Registrar droidxray-mcp-bridge en tu cliente de IA",
        text: "Ejecuta claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp en Claude Code o añade la entrada en mcp.json (Cursor/Windsurf/Claude Desktop) o ~/.codex/config.toml (Codex).",
        hash: "#client-setup",
      },
      {
        name: "Instalar la Agent Skill oficial droidxray-debug",
        text: "Ejecuta npx skills add XueHua-s/DroidXRay para que tu agente comience siempre con app_get_overview, valide consultas SQL con WHERE y limpie los mocks.",
        hash: "#agent-skill",
      },
      {
        name: "Inspeccionar el estado vivo e inyectar mocks sin recompilar",
        text: "Usa network_list_recent(onlyErrors=true), network_get_detail, kv_list_stores_and_keys, db_execute_query, network_upsert_mock_rule y logs_query_recent(includeLastCrash=true).",
        hash: "#playbooks",
      },
    ],
    h1: "Depuración Android con Claude Code, Cursor, Windsurf, OpenAI Codex y Claude Desktop",
    lead: "Conecta tu asistente de código directamente al servidor MCP Streamable HTTP integrado en DroidXRay (<code>http://127.0.0.1:18080/mcp</code>) usando <code>droidxray-mcp-bridge@0.1.3</code> (<code>Node.js &gt;= 22.12.0</code>, cero dependencias). Ejecuta <code>adb forward</code> y recupera sesiones tras crashes automáticamente.",
    setupHeading: "1. Configuración por cliente MCP",
    setupBlocks: [
      {
        title: "Claude Code (CLI)",
        snippetKey: "claudeCode",
      },
      {
        title: "Cursor (.cursor/mcp.json), Windsurf y Claude Desktop",
        snippetKey: "cursorJson",
      },
      {
        title: "OpenAI Codex CLI (~/.codex/config.toml)",
        snippetKey: "codexToml",
      },
      {
        title: "Varios dispositivos USB (--serial) y autenticación Wi-Fi / LAN (--token)",
        snippetKey: "multiDevice",
      },
    ],
    skillHeading: "2. Instala la Agent Skill oficial droidxray-debug",
    skillLead:
      "Instala la Agent Skill reutilizable (<code>skills/droidxray-debug/SKILL.md</code>) para que Claude Code, Cursor, Codex y Antigravity sigan el orden óptimo de herramientas y reglas de seguridad:",
    skillCallout:
      "<strong>Disciplina que enseña la Skill:</strong> empieza siempre por <code>app_get_overview</code>, filtra con <code>network_list_recent(onlyErrors=true)</code>, consulta <code>db_inspect_schema</code> antes de escribir SQL con <code>WHERE</code> y limpia overrides con <code>network_remove_mock_rules</code>.",
    playbooksHeading: "3. Playbooks prácticos de depuración",
    playbooks: [
      {
        title: "Playbook A: Diagnóstico OkHttp 401 y Mock en vivo",
        meta: 'Prompt: "Pulsé Iniciar sesión y no ocurrió nada; revisa DroidXRay y arréglalo."',
        steps: [
          "<code>app_get_overview</code> confirma la Activity en primer plano y las sondas activas.",
          "<code>network_list_recent(onlyErrors=true)</code> muestra el <code>401</code> en <code>/api/v1/profile</code>.",
          "<code>network_get_detail(requestId)</code> revela cabeceras enmascaradas y el cuerpo <code>TOKEN_EXPIRED</code>.",
          '<code>kv_list_stores_and_keys(engine="MMKV")</code> detecta un <code>refresh_token</code> vacío.',
          "<code>network_upsert_mock_rule</code> inyecta un <code>200 OK</code> en vivo para probar la UI sin recompilar.",
          "<code>network_remove_mock_rules(clearAll=true)</code> limpia el mock tras aplicar el arreglo.",
        ],
      },
      {
        title: "Playbook B: Inspección de Room, SQLite y SQLCipher",
        meta: 'Nota: las BD estándar se autodescubren; registra cifradas con DroidXRaySqlite.register("cipher_db", db).',
        steps: [
          "<code>db_inspect_schema()</code> lista todas las bases de datos descubiertas y registradas.",
          '<code>db_inspect_schema(dbName="app.db")</code> devuelve tablas, columnas, claves primarias e índices.',
          "<code>db_execute_query</code> ejecuta <code>SELECT</code> de solo lectura parametrizados.",
          "<code>db_execute_mutation</code> repara filas en transacción bloqueando escrituras sin <code>WHERE</code>.",
        ],
      },
      {
        title: "Playbook C: SharedPreferences, DataStore y MMKV",
        meta: 'Nota: SP y MMKV se autodescubren; registra DataStore con DroidXRayDataStore.register("user_prefs", dataStore).',
        steps: [
          "<code>kv_list_stores_and_keys()</code> enumera todos los almacenes SP, DATASTORE y MMKV.",
          '<code>kv_list_stores_and_keys(engine="DATASTORE", storeName="user_prefs", keyContains="flag")</code> localiza feature flags.',
          "<code>kv_mutate_entry</code> modifica o elimina claves con tipos seguros notificando en vivo a la app.",
        ],
      },
      {
        title: "Playbook D: Recuperación y análisis forense tras un crash",
        meta: "Al fallar la app, DroidXRay guarda cacheDir/droidxray_last_crash.json de forma síncrona (< 5 ms).",
        steps: [
          "Al relanzar la app, <code>droidxray-mcp-bridge</code> renueva <code>adb forward</code> y la sesión MCP.",
          "<code>logs_query_recent(includeLastCrash=true)</code> devuelve la traza fatal, 20 logs del PID y 12 errores HTTP.",
          "Combínalo con <code>ui_dump_hierarchy</code> y <code>ui_perform_action</code> para verificar y probar la pantalla restaurada tras el parche.",
        ],
      },
    ],
    ctaCallout:
      "¿Trabajas con React Native, Expo, Flutter, KMP o Capacitor? Consulta la Guía Multiplataforma o los 15 esquemas en llms-full.txt.",
  },
};
