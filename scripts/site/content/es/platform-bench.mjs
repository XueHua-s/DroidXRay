export const PLATFORM_BENCH = {
  crossPlatform: {
    title: "Depuración Android para React Native, Expo, Flutter, KMP y Capacitor — DroidXRay",
    description:
      "Depura apps Android de React Native, Expo, Flutter, Kotlin Multiplatform (KMP) y Capacitor con DroidXRay MCP y el inspector web. Matriz de capacidades y recetas Gradle/OkHttp.",
    ogImageAlt:
      "Guía multiplataforma Android de DroidXRay para React Native, Expo, Flutter, Kotlin Multiplatform y Capacitor",
    breadcrumb: "Guía Multiplataforma",
    aboutTopics: [
      "Depuración Android React Native",
      "Mocking OkHttpClientProvider en Expo",
      "Inspector sqflite Android Flutter",
      "Depuración Compose Kotlin Multiplatform",
      "Inspector de almacenamiento Android Capacitor",
    ],
    howToName:
      "Integrar DroidXRay en proyectos Android de React Native, Expo, Flutter, KMP y Capacitor",
    howToSteps: [
      {
        name: "Añadir dependencias Gradle de DroidXRay al módulo Android",
        text: 'Agrega debugImplementation("io.github.xuehua-s:droidxray:0.1.3") y releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3") (y profileImplementation a noop en Flutter).',
        hash: "#react-native",
      },
      {
        name: "Conectar OkHttpClientProvider en React Native o Ktor en KMP",
        text: "Envuelve OkHttpClientProvider con DroidXRayOkHttp.interceptor() en React Native/Expo para capturar y mockear fetch/axios, o añádelo al motor OkHttp de Ktor en KMP.",
        hash: "#react-native",
      },
      {
        name: "Opcional: exponer estado Dart de Flutter mediante MethodChannel",
        text: "Registra DroidXRay.registerCustomTool en MainActivity.kt para inspeccionar Riverpod, Bloc o Dio desde MCP y el navegador.",
        hash: "#flutter",
      },
      {
        name: "Abrir el navegador de escritorio o conectar tu agente MCP",
        text: "Ejecuta adb forward tcp:18080 tcp:18080 para http://localhost:18080 o conecta droidxray-mcp-bridge junto a Metro 8081 sin conflictos.",
        hash: "#connect",
      },
    ],
    h1: "Depuración Android para React Native, Expo, Flutter, KMP y Capacitor",
    lead: "Las apps multiplataforma en Android corren en procesos Android estándar compartiendo SQLite, <code>SharedPreferences</code>, MMKV, archivos sandbox y <code>OkHttp</code>. Integra DroidXRay en <code>android/</code> con <strong>&lt; 2 KB Release DEX</strong>.",
    matrixHeading: "Matriz de capacidades por framework",
    matrixCols: [
      "Capacidad",
      "React Native (0.73+) & Expo",
      "Flutter (3.22+)",
      "Kotlin Multiplatform (KMP / CMP)",
      "Capacitor / Hybrid WebView",
    ],
    matrixRows: [
      [
        "<strong>SQLite y exportar <code>.db</code></strong>",
        "Auto: AsyncStorage (<code>RKStorage</code>), <code>expo-sqlite</code> (<code>files/SQLite/</code>), WatermelonDB, quick-sqlite, op-sqlite",
        "Auto: <code>sqflite</code> (<code>databases/</code>) y <code>drift</code> (<code>app_flutter/</code>)",
        "Auto: Room KMP, SQLDelight (<code>AndroidSqliteDriver</code>)",
        "Auto: <code>@capacitor-community/sqlite</code>",
      ],
      [
        "<strong>Clave-valor (SP / DataStore / MMKV)</strong>",
        "Auto SP; 1 línea Debug init para <code>react-native-mmkv</code> v4",
        "Auto <code>FlutterSharedPreferences</code> y plugin <code>mmkv</code>",
        "Auto <code>multiplatform-settings</code> y MMKV; DataStore 1 línea",
        "Auto <code>@capacitor/preferences</code> (<code>CapacitorStorage</code>)",
      ],
      [
        "<strong>Archivos sandbox</strong>",
        "Auto (<code>expo-file-system</code>, <code>react-native-fs</code>)",
        "Auto (rutas <code>path_provider</code>)",
        "Auto",
        "Auto (<code>@capacitor/filesystem</code>)",
      ],
      [
        "<strong>Red y Mock en vivo</strong>",
        "<strong>Hook de 4 líneas <code>OkHttpClientProvider</code></strong> captura y mockea fetch/axios",
        "Sockets Dart VM; expón Dio vía herramienta <code>MethodChannel</code>",
        "<strong>1 línea Ktor <code>OkHttp</code></strong> captura y mockea todas las llamadas",
        "WebView usa Chromium; plugins nativos OkHttp compatibles",
      ],
      [
        "<strong>Pantalla, árbol UI y acciones</strong>",
        "Pantalla en vivo + árbol Paper/Fabric (<code>testID</code> → <code>testTag</code>) + <code>ui_perform_action</code>",
        "Pantalla <code>FlutterSurfaceView</code> + <strong>Semántica Flutter (<code>ui_dump_hierarchy</code>)</strong> + <code>ui_perform_action</code>",
        "Pantalla en vivo + <strong>Compose Multiplatform 100% nativo</strong> + <code>ui_perform_action</code>",
        "Pantalla WebView + <code>ui_perform_action</code>; combina con <code>chrome://inspect</code> para DOM",
      ],
      [
        "<strong>Logs y herramientas IA</strong>",
        "Auto (<code>ReactNativeJS</code> + crashes nativos) + custom tools",
        "Auto (logs <code>flutter</code> + JNI) + herramienta MethodChannel",
        "Auto + <code>registerCustomTool</code>",
        "Auto (consola Chromium) + custom tools",
      ],
    ],
    rnHeading: "1. React Native (0.73+ / Nueva Arquitectura) y Expo",
    rnLead:
      'React Native <code>0.77+</code> y Expo SDK <code>53+</code> ya incluyen Kotlin <code>2.0.21+</code>. En RN <code>0.73–0.76</code> define <code>kotlinVersion = "2.0.21"</code> en <code>android/build.gradle</code>.',
    rnHookLead:
      "Captura y mockea en vivo todas las peticiones JS <code>fetch()</code>, <code>axios</code> y <code>XMLHttpRequest</code> en <code>MainApplication.kt</code> manteniendo cookies y caché de 10 MB:",
    rnNotes: [
      "<code>AsyncStorage</code> aparece automáticamente como la BD SQLite <code>RKStorage</code> (tabla <code>catalystLocalStorage</code>).",
      "En <code>react-native-mmkv</code> v4 llama a <code>if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)</code> para editar claves en vivo.",
      "Metro (<code>8081</code>) y DroidXRay (<code>18080</code>) operan en puertos separados sin conflictos.",
    ],
    flutterHeading: "2. Flutter (3.22+)",
    flutterLead:
      "Asegura Kotlin <code>2.0.21+</code> y asigna tanto <code>profile</code> como <code>release</code> a <code>droidxray-noop</code> para no alterar <code>flutter run --profile</code>:",
    flutterBridgeLead:
      "<code>sqflite</code>, <code>drift</code> (<code>app_flutter/</code>), <code>FlutterSharedPreferences</code>, <code>mmkv</code>, <code>path_provider</code>, pantalla en vivo, <strong>Semántica Flutter (<code>ui_dump_hierarchy</code>)</strong>, <code>ui_perform_action</code> en proceso y logs Dart funcionan al instante; expón Riverpod/Bloc/Dio con <code>MethodChannel</code>:",
    kmpHeading: "3. Kotlin Multiplatform (KMP y Compose Multiplatform)",
    kmpLead:
      "KMP y Compose Multiplatform funcionan de forma nativa con Kotlin 2.0+, <code>AndroidComposeView</code>, Room KMP, SQLDelight y Ktor <code>OkHttp</code>:",
    capHeading: "4. Capacitor y WebView híbrido",
    capLead:
      "Capacitor Android ni siquiera requiere añadir el plugin de Kotlin: basta añadir las dos líneas Groovy en <code>android/app/build.gradle</code> para inspeccionar <code>@capacitor/preferences</code>, <code>@capacitor-community/sqlite</code>, <code>@capacitor/filesystem</code>, pantalla WebView y consola Chromium.",
    connectHeading: "5. Conectar navegador y agentes de código",
  },
  benchmarks: {
    title: "Métricas verificadas de tamaño, latencia e impacto cero en Release — DroidXRay",
    description:
      "Tamaños reales medidos en v0.1.3 (116.443 B Web UI, +392 B / 0 B Release DEX), presupuestos CI, SLOs de ejecución y comandos locales de reproducción.",
    ogImageAlt:
      "Métricas verificadas de DroidXRay v0.1.3: 113,7 KiB Web UI, +392 B / 0 B Release DEX y presupuestos CI",
    breadcrumb: "Métricas y presupuestos",
    aboutTopics: [
      "Tamaños medidos de artefactos DroidXRay v0.1.3",
      "Verificación Android R8 huella cero en Release",
      "Presupuesto gzip de la consola web integrada",
      "SLO de arranque en hilo principal Android",
      "Límite de 32 KB en respuestas MCP",
    ],
    h1: "Métricas verificadas de tamaño, latencia e impacto cero en Release",
    lead: "Esta página separa estrictamente los <strong>artefactos medidos directamente en v0.1.3</strong> de los <strong>presupuestos CI de Gradle y SLOs de arquitectura</strong>, todos reproducibles localmente.",
    measuredHeading: "1. Tamaños medidos de artefactos (compilación v0.1.3)",
    measuredCols: ["Artefacto", "Tamaño medido", "Límite duro", "Margen / perfil de dependencias"],
    measuredRows: [
      [
        "<code>web-console/dist/index.html.gz</code> (AAR <code>assets/droidxray/index.html.gzip</code>)",
        "<strong>116.443 B</strong> (113,71 KiB)",
        "&le; 184.320 B (180 KiB)",
        '<span class="pill">67.877 B de margen</span> (63,2% del presupuesto; cabecera gzip <code>1f 8b</code>)',
      ],
      [
        "<code>web-console/dist/index.html</code> (HTML único sin comprimir)",
        "<strong>399.185 B</strong> (389,83 KiB)",
        "Archivo único",
        "Cero peticiones CDN externas; 7 pestañas, 8 idiomas y temas claro/oscuro",
      ],
      [
        "<code>tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs</code>",
        "<strong>23.266 B</strong> (22,72 KiB)",
        "Cero deps npm en runtime",
        '<span class="pill">0 dependencias</span> (solo módulos <code>node:*</code>, Node &ge; 22.12.0)',
      ],
      [
        "<code>io.github.xuehua-s:droidxray:0.1.3</code> AAR Debug",
        "<strong>353.370 B</strong> (345,1 KiB)",
        "&le; 358.400 B (350 KiB)",
        "Solo <code>kotlin-stdlib</code> + <code>startup-runtime</code>; SDKs opcionales en <code>compileOnly</code>",
      ],
      [
        "<code>io.github.xuehua-s:droidxray-noop:0.1.3</code> AAR Release",
        "<strong>8.345 B</strong> (8,1 KiB)",
        "Puerta huella cero",
        "<code>+392 B</code> en <code>:sample-app</code> y <code>0 B</code> en <code>:sample-barebone</code> tras R8",
      ],
    ],
    ciHeading: "2. Presupuestos forzados en CI y auditoría Release",
    ciLead:
      "Cada PR y lanzamiento ejecuta <code>VerifyReleaseZeroFootprintTask</code>, <code>VerifyWebConsoleSizeTask</code>, <code>VerifyNoopApiParityTask</code> y <code>VerifyMavenPomPurityTask</code> sobre <code>:sample-app</code> y <code>:sample-barebone</code> con R8 activo:",
    ciCols: ["Invariante", "Umbral forzado en CI", "Tarea de verificación"],
    ciRows: [
      [
        "<strong>Delta DEX en APK Release</strong> (integrado vs base)",
        "<strong>&lt; 2.048 B</strong> (medido +392 B / 0 B)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES</code>",
      ],
      [
        "<strong>Fuga de clases internas en Release</strong>",
        "<strong>0 clases</strong> (<code>io.droidxray.internal.*</code>)",
        "Auditoría <code>dexdump</code> + R8 <code>mapping.txt</code>",
      ],
      [
        "<strong>Pureza del manifiesto Release</strong>",
        "<strong>0 providers · 0 permiso INTERNET añadido</strong>",
        "Comprobación <code>aapt2</code> en <code>:sample-barebone</code>",
      ],
      [
        "<strong>Tamaño total AAR Debug y Release</strong>",
        "<strong>&le; 358.400 B</strong> (&le; 350 KiB)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES</code>",
      ],
      [
        "<strong>Tamaño Gzip de consola web integrada</strong>",
        "<strong>&le; 184.320 B</strong> (&le; 180 KiB)",
        "<code>VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES</code>",
      ],
      [
        "<strong>Paridad binaria de API pública</strong>",
        "<strong>100% idéntica byte a byte</strong>",
        "<code>./gradlew verifyNoopApiParity</code> (Binary Compatibility Validator)",
      ],
    ],
    sloHeading: "3. SLOs de latencia, memoria y contexto en ejecución",
    sloLead:
      "Definidos en <code>docs/01-PRD-and-Scope.md</code>, <code>docs/04-Technical-Architecture.md</code> y <code>docs/07-Golden-Verification.md</code>:",
    sloCols: ["Dimensión", "Límite / SLO objetivo", "Mecanismo de arquitectura"],
    sloRows: [
      [
        "<strong>Coste en hilo principal al arrancar</strong>",
        "<strong>&lt; 3 ms</strong>",
        "<code>DroidXRayInitializer</code> difiere el arranque al pool en segundo plano tras el primer fotograma",
      ],
      [
        "<strong>Salto al hilo principal para árbol UI</strong>",
        "Objetivo <strong>&lt; 8 ms</strong> / límite <strong>1.500 ms</strong>",
        "Captura mínima View + Compose en hilo principal; serialización JSON fuera del hilo principal",
      ],
      [
        "<strong>Límite del búfer circular de red</strong>",
        "<strong>200 registros</strong> y <strong>4 MB</strong> máx.",
        "Límite de <code>256 KB</code> por cuerpo; omisión sin copia en binarios y SSE",
      ],
      [
        "<strong>Crecimiento estable de heap bajo estrés</strong>",
        "<strong>&le; 8 MB</strong>",
        "50 flujos HTTP de 200 KB simultáneos + 25 QPS durante 30 s",
      ],
      [
        "<strong>Escritura síncrona post-crash</strong>",
        "<strong>&lt; 5 ms</strong> síncrono",
        "Guarda traza fatal, 20 logs del PID y 12 errores HTTP antes de delegar",
      ],
      [
        "<strong>Límite de respuesta MCP por herramienta</strong>",
        "<strong>&le; 32.768 B UTF-8</strong> (32 KB)",
        "<code>McpOutputGuard</code> trunca con <code>truncated: true</code> y cursores de paginación",
      ],
    ],
    reproHeading: "4. Reproducir cada medición localmente",
    reproLead:
      "Requiere <code>JDK 21</code>, <code>Android SDK 35</code>, <code>Node.js &gt;= 22.12.0</code> y <code>pnpm 10+</code>:",
  },
};
