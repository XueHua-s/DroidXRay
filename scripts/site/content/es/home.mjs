export const HOME = {
  ui: {
    siteDesc:
      "Runtime Android Debug ligero que integra un servidor MCP de 15 herramientas y un inspector web local de 113 KB sin impacto en Release.",
    appAltName: "Servidor MCP en proceso para Android e Inspector Web Local",
    appSubCategory: "Depuración Android y Servidor MCP",
    browserReq: "Cualquier navegador de escritorio moderno (Chrome, Safari, Edge, Firefox)",
    llmsFullTitle: "Documentación completa en texto plano para agentes de IA",
    primaryNavLabel: "Navegación principal",
    breadcrumbLabel: "Ruta de navegación",
    languageLabel: "Cambiar idioma",
    languagesFooterLabel: "Idiomas disponibles",
    nav: {
      overview: "Inicio",
      liveDemo: "Demo en vivo",
      alternatives: "Alternativas",
      aiAgents: "Agentes IA",
      crossPlatform: "Multiplataforma",
      benchmarks: "Métricas",
    },
    starCta: "Dar Star en GitHub",
    tryDemoCta: "Probar Demo en vivo",
    quickInstallCta: "Instalación en 30 s",
    copyLabel: "Copiar",
    copiedLabel: "Copiado",
    closeLabel: "Cerrar",
    modalTitle: "Instalación rápida en 30 segundos",
    modalSub: "Añade 2 líneas de Gradle en tu app Android y conecta tu navegador o agente de IA.",
    modalSteps: [
      "1. Añade las dependencias Gradle (app/build.gradle.kts)",
      "2. Conecta Claude Code, Cursor o MCP Streamable HTTP directo",
      "3. Opcional: instala la Agent Skill oficial droidxray-debug",
      "4. Abre el inspector web integrado en tu navegador",
    ],
    footerMeta: "DroidXRay v0.1.3 · Licencia Apache-2.0 · ID MCP",
    datasetName: "Catálogo de escenarios del sandbox interactivo de DroidXRay",
    datasetDesc:
      "Catálogo legible por máquina con 4 escenarios reales de depuración Android (mock OkHttp 401, reparación Room SQLite, inspector Compose UI, análisis post-crash) y prompts de IA.",
    helpLabels: [
      "Índice compacto para agentes IA (llms.txt)",
      "Referencia completa en texto plano (llms-full.txt)",
      "Manifiesto MCP Registry (server.json)",
    ],
  },
  scenarios: [
    {
      id: "login-401",
      label: "Mock en vivo Login 401",
      hint: "OkHttp + MMKV",
    },
    {
      id: "room-dirty-data",
      label: "Reparar Room/SQLite",
      hint: "Edición SQL en línea",
    },
    {
      id: "compose-inspector",
      label: "Inspector Compose UI",
      hint: "Pantalla + límites",
    },
    {
      id: "crash-forensics",
      label: "Forense de fallos",
      hint: "Traza + errores HTTP",
    },
  ],
  overview: {
    title: "DroidXRay — Servidor MCP en proceso para Android e Inspector Web Local",
    description:
      "Runtime Android Debug con servidor MCP de 15 herramientas e inspector de navegador de 113 KB para mocking OkHttp en vivo, Room/SQLite/SQLCipher, DataStore/MMKV y UI View/Compose/Flutter con < 2 KB DEX en Release.",
    ogImageAlt:
      "Resumen de DroidXRay: servidor MCP en proceso de 15 herramientas e inspector web local para Android",
    keywords:
      "servidor MCP Android, inspector web Android, mock OkHttp en vivo, visor Room SQLite, inspector SQLCipher, editor DataStore MMKV, inspector Jetpack Compose Flutter, depuración Android Claude Code, Cursor Android MCP",
    featureList: [
      "15 herramientas MCP Streamable HTTP integradas (incluyendo ui_perform_action en proceso) para Claude Code, Cursor, Windsurf, Codex y Claude Desktop",
      "Inspector de escritorio de 113,7 KiB en un solo archivo que reemplaza Android-Debug-Database, Stetho, Chucker y Flipper",
      "Captura completa de OkHttp e inyección de mocks en vivo de estado, cuerpo y latencia sin recompilar",
      "Descubrimiento automático de Room, SQLite (databases/, files/, app_flutter/) y SQLCipher, consola SQL, edición en línea y exportación .db en 1 clic",
      "Búsqueda y edición en tiempo real de SharedPreferences, Jetpack DataStore y Tencent MMKV",
      "Pantalla en vivo con PixelCopy, semántica combinada View + Jetpack Compose + Flutter, acciones UI en proceso y capturas post-crash",
    ],
    eyebrow: "MCP Streamable HTTP · Inspector Web Integrado · Apache-2.0",
    h1: "Servidor MCP en proceso para Android e Inspector Web Local",
    lead: "Da a tu <strong>navegador de escritorio</strong> y a tus <strong>agentes de programación IA</strong> (Claude Code, Cursor, Windsurf, Codex) visión de rayos X dentro de cualquier app Android Debug. Inspecciona respuestas OkHttp <code>401/500</code>, inyecta mocks en vivo sin recompilar, edita tablas Room/SQLite/SQLCipher y claves <code>SharedPreferences</code>/DataStore/MMKV, y revisa y controla <code>View</code> + Compose + Flutter en vivo — sin root, sin app de escritorio y con <code>&lt; 2 KB</code> DEX en Release.",
    bookmarkMicro:
      "¿No tienes un teléfono Android conectado ahora? Abre el sandbox sin dispositivo arriba o guarda el proyecto con una Star en GitHub.",
    stats: [
      {
        value: "15 Herramientas · 7 Pestañas",
        label: "Servidor MCP (/mcp) y panel visual en el mismo puerto",
      },
      {
        value: "113,7 KiB",
        label: "Interfaz web comprimida en un solo archivo (límite <= 180 KiB)",
      },
      {
        value: "< 2 KB DEX",
        label: "Delta Release verificado en CI (+392 B / 0 B vía droidxray-noop)",
      },
      {
        value: "API 23+ · Kotlin 2.0+",
        label: "Cero dependencias transitivas HTTP, JSON o C++/NDK",
      },
    ],
    demoAlt:
      "Vista previa interactiva de DroidXRay mostrando mock OkHttp 401, edición Room SQLite, claves MMKV e inspector Compose",
    demoCaption:
      "Haz clic en la vista previa o elige un escenario abajo para abrir el sandbox interactivo sin teléfono.",
    goalsHeading: "Tu objetivo → Por dónde empezar",
    goalsLead:
      "Tanto si depuras visualmente en el navegador sin usar MCP como si trabajas con Claude Code y Cursor, DroidXRay se adapta en segundos.",
    goalsCols: ["Tu objetivo", "Por dónde empezar"],
    goalsRows: [
      [
        "<strong>Sin IA ni MCP — reemplazar Android-Debug-Database, Stetho, Chucker y Flipper en el navegador</strong>",
        "Añade 2 líneas Gradle, ejecuta <code>adb forward tcp:18080 tcp:18080</code> y abre <code>http://localhost:18080</code> para inspeccionar SQLite/Room, MMKV/DataStore, mocks OkHttp, archivos, pantalla y logs.",
      ],
      [
        "<strong>Conectar Claude Code, Cursor, Windsurf o Codex para diagnosticar y corregir fallos reales</strong>",
        "Registra <code>droidxray-mcp-bridge</code> (con <code>adb forward</code> y reconexión post-crash) e instala <code>npx skills add XueHua-s/DroidXRay</code>.",
      ],
      [
        "<strong>Depurar Android en React Native, Expo, Flutter, Kotlin Multiplatform o Capacitor</strong>",
        "Integra DroidXRay en <code>android/</code> para autodescubrir AsyncStorage/<code>expo-sqlite</code>/<code>sqflite</code>/<code>drift</code>/SQLDelight, inspeccionar semántica Flutter y ejecutar <code>ui_perform_action</code>, además de MMKV y llamadas RN con <code>OkHttpClientProvider</code>.",
      ],
      [
        "<strong>Evaluar las 7 pestañas y herramientas MCP en 3 segundos sin teléfono conectado</strong>",
        "Abre la <strong>Demo en vivo</strong> sin dispositivo con 4 escenarios realistas precargados (401 mock, fila corrupta Room, Compose, crash).",
      ],
      [
        "<strong>Auditar impacto cero en Release y reglas R8 antes de llevarlo a producción</strong>",
        "Consulta las cifras reales medidas de v0.1.3 (<code>+392 B</code> / <code>0 B</code> Release DEX, <code>345 KB</code> AAR Debug) y los comandos en Métricas.",
      ],
    ],
    quickHeading: "Inicio rápido en 30 segundos",
    quickLead:
      "Requiere Android 6.0+ (<code>API 23+</code>) y Kotlin <code>2.0+</code>. AndroidX <code>App Startup</code> inicia DroidXRay de forma asíncrona tras el primer fotograma en <code>127.0.0.1:18080</code> (cambiando a <code>18081..18099</code> si está ocupado).",
    quickSteps: [
      {
        title: "1. Añade 2 líneas Gradle y el interceptor OkHttp opcional",
        body: "Usa <code>droidxray</code> en Debug y <code>droidxray-noop</code> en Release para APIs binariamente idénticas sin huella en producción.",
        snippetKey: "gradle",
      },
      {
        title: "2. Conecta Claude Code, Cursor, Windsurf o Codex (Opcional)",
        body: "<code>droidxray-mcp-bridge@0.1.3</code> (cero dependencias npm, Node &gt;= 22.12.0) gestiona <code>adb forward</code> y recupera sesiones MCP tras cualquier crash.",
        snippetKey: "mcpQuick",
      },
      {
        title: "3. Abre el panel web integrado en tu escritorio",
        body: "Funciona con o sin herramientas de IA: inspecciona red, bases de datos, clave-valor, archivos, pantalla y logs en cualquier navegador.",
        snippetKey: "browser",
      },
    ],
    capHeading: "15 Herramientas MCP integradas y 7 Pestañas Web",
    capLead:
      "Tu navegador y tu agente de IA consultan exactamente el mismo estado vivo del proceso, además de acciones propias con <code>DroidXRay.registerCustomTool(...)</code>.",
    capCols: ["Dominio", "Pestaña del navegador (localhost:18080)", "Herramientas MCP (POST /mcp)"],
    capRows: [
      [
        "<strong>Resumen y herramientas propias</strong>",
        "PID, Activity activa, uso de heap, estado de sondas y acciones personalizadas",
        "<code>app_get_overview</code> + <code>registerCustomTool</code>",
      ],
      [
        "<strong>Red y Mock en vivo</strong>",
        "Cascada SSE en tiempo real, visor JSON y reglas de estado/cuerpo/latencia",
        "<code>network_list_recent</code>, <code>network_get_detail</code>, <code>network_upsert_mock_rule</code>, <code>network_remove_mock_rules</code>",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "Autodescubrimiento (<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>), DDL, consola SQL, edición en línea y exportación <code>.db</code>",
        "<code>db_inspect_schema</code>, <code>db_execute_query</code>, <code>db_execute_mutation</code>",
      ],
      [
        "<strong>Almacenamiento clave-valor</strong>",
        "Búsqueda y edición en vivo para SharedPreferences, DataStore y Tencent MMKV",
        "<code>kv_list_stores_and_keys</code>, <code>kv_mutate_entry</code>",
      ],
      [
        "<strong>Archivos sandbox</strong>",
        "Explorar <code>filesDir</code>/<code>cacheDir</code>, previsualizar, descargar y subir hasta 32 MB",
        "<code>fs_list_or_read</code>, <code>fs_write_or_delete</code>",
      ],
      [
        "<strong>Pantalla en vivo, jerarquía UI y acciones</strong>",
        "WebP en vivo con PixelCopy, semántica View, Compose y Flutter más acciones en proceso",
        "<code>ui_dump_hierarchy</code>, <code>ui_perform_action</code>",
      ],
      [
        "<strong>Logs y forense de fallos</strong>",
        "Logs de un solo PID más traza fatal persistida y últimas 12 peticiones fallidas",
        "<code>logs_query_recent</code> (<code>includeLastCrash = true</code>)",
      ],
    ],
    cmpHeading: "Comparativa rápida",
    cmpLead:
      "Sucesor moderno y sin instalación de Android-Debug-Database y Stetho, con servidor MCP nativo integrado.",
    cmpCols: [
      "Capacidad",
      "DroidXRay v0.1.3",
      "Android-Debug-DB / Stetho / Flipper",
      "MCPs ADB externos",
    ],
    cmpRows: [
      [
        "<strong>Inspector en navegador</strong>",
        "UI integrada de 113,7 KiB (0 instalación, 8 idiomas)",
        "Abandonados/archivados o app Electron pesada + C++",
        "Solo CLI / chat (sin panel visual de BD ni red)",
      ],
      [
        "<strong>MCP IA y Mock en vivo</strong>",
        "15 herramientas en proceso (incl. acciones UI) + mocks OkHttp sin recompilar",
        "Sin servidor MCP; captura HTTP de solo lectura",
        "Solo clics y capturas externas entre apps; sin ver HTTP ni mocks",
      ],
      [
        "<strong>Room, SQLCipher y MMKV</strong>",
        "Room/SQLite + SQLCipher + DataStore + MMKV unificados",
        "Solo SQLite sin cifrar y SharedPreferences",
        "Requiere root o comandos shell frágiles",
      ],
      [
        "<strong>Impacto en Release APK</strong>",
        "Medido +392 B / 0 B DEX con droidxray-noop + R8",
        "Bibliotecas nativas C++/SoLoader o solo Debug",
        "Cero bytes en APK (complementa bien a DroidXRay)",
      ],
    ],
    cmpLinkText: "Ver la comparativa completa de 7 herramientas y guía de elección →",
    safetyHeading: "Garantías de seguridad, aislamiento y tamaño",
    safetyCards: [
      {
        title: "Huella cero en producción",
        body: "<code>droidxray-noop:0.1.3</code> ofrece APIs Kotlin binariamente idénticas sin sockets, hilos, reflexión ni permisos; CI exige <code>&lt; 2 KB</code> DEX tras R8.",
      },
      {
        title: "Cero conflictos de dependencias",
        body: "Solo depende en runtime de <code>kotlin-stdlib</code> y <code>startup-runtime</code>; HTTP/SSE usa <code>ServerSocket</code> y <code>org.json</code>, con sondas opcionales en <code>compileOnly</code>.",
      },
      {
        title: "Protección loopback y enmascarado",
        body: "Escucha solo en <code>127.0.0.1</code> con defensa DNS-rebinding en <code>Host</code>/<code>Origin</code> (<code>403</code>), Bearer de 128 bits opcional en LAN y ocultación de credenciales.",
      },
      {
        title: "Límites de contexto LLM e hilo principal",
        body: "Arranque diferido (<code>&lt; 3 ms</code> SLO), búfer circular de red de <code>4 MB</code> y truncado estructurado MCP a <code>&lt;= 32 KB</code> con cursores.",
      },
    ],
    guidesHeading: "Documentación y guías",
    guidesCards: [
      {
        kind: "alternatives",
        title: "Comparativa de herramientas y alternativas →",
        body: "Análisis objetivo frente a Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor y MCPs ADB externos.",
      },
      {
        kind: "ai-agents",
        title: "Guía de Agentes IA y Playbooks →",
        body: "Configuraciones MCP para Claude Code, Cursor, Windsurf, Codex y Claude Desktop con recetas paso a paso.",
      },
      {
        kind: "cross-platform",
        title: "Depuración Android Multiplataforma →",
        body: "Matriz y recetas para React Native, Expo, Flutter, Kotlin Multiplatform (KMP/CMP) y Capacitor.",
      },
      {
        kind: "benchmarks",
        title: "Métricas verificadas y presupuestos CI →",
        body: "Tamaños medidos en v0.1.3, auditorías Release cero huella, SLOs en tiempo de ejecución y comandos.",
      },
    ],
    machineCallout:
      '<strong>Documentación legible por máquinas para agentes IA y RAG:</strong> <a href="/llms.txt"><code>llms.txt</code></a> · <a href="/llms-full.txt"><code>llms-full.txt</code></a> · <a href="/server.json"><code>server.json</code></a> · <a href="/demo/catalog.json"><code>/demo/catalog.json</code></a>.',
    faqHeading: "Preguntas frecuentes",
    faq: [
      {
        q: "¿Puedo usar DroidXRay solo como depurador de navegador sin Claude Code ni MCP?",
        a: "Sí. Funciona de forma totalmente independiente como reemplazo moderno y sin instalación de Android-Debug-Database, Stetho, Chucker y Flipper. Añade dos líneas Gradle, ejecuta adb forward tcp:18080 tcp:18080 y abre http://localhost:18080 para acceder a las 7 pestañas.",
      },
      {
        q: "¿En qué se diferencia DroidXRay de los servidores MCP basados en adb externo?",
        a: "Los MCP externos solo ven capturas de pantalla, XML de uiautomator y Logcat mezclado del sistema. DroidXRay corre dentro del proceso Debug para leer payloads JSON 401/500 de OkHttp, inyectar mocks sin recompilar, consultar Room/SQLite/SQLCipher (en databases/, files/ y app_flutter/) y DataStore/MMKV, leer semántica View + Compose + Flutter, ejecutar gestos con ui_perform_action y recuperar snapshots post-crash.",
      },
      {
        q: "¿Aumenta el tamaño del APK Release o genera conflictos de dependencias?",
        a: "No. En Release, io.github.xuehua-s:droidxray-noop:0.1.3 mantiene la misma API Kotlin sin sockets, hilos, reflexión ni permisos, midiendo +392 B en sample-app y 0 B en sample-barebone tras R8. El AAR Debug solo depende de kotlin-stdlib y startup-runtime.",
      },
      {
        q: "¿Es compatible con React Native, Expo, Flutter, Kotlin Multiplatform y Capacitor?",
        a: "Sí. Todas esas apps corren en procesos Android estándar, así que SQLite (AsyncStorage RKStorage, expo-sqlite en files/SQLite/, sqflite, drift en app_flutter/, SQLDelight), SharedPreferences/MMKV, archivos, logs, semántica Flutter (ui_dump_hierarchy) y ui_perform_action funcionan al instante. En React Native 4 líneas en OkHttpClientProvider capturan y mockean fetch/axios.",
      },
      {
        q: "¿Cómo protege DroidXRay las conexiones locales y en red LAN?",
        a: "Por defecto se enlaza estrictamente a 127.0.0.1 y valida Host y Origin (devolviendo 403) para frenar ataques de DNS rebinding. El modo LAN exige allowLanAccess = true y verifica un token Bearer aleatorio de 128 bits, ocultando encabezados sensibles antes de guardarlos.",
      },
    ],
  },
};
