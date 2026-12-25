export const PLATFORM_BENCH = {
  crossPlatform: {
    title: "React Native, Expo, Flutter, KMP, Capacitor Android 디버깅 — DroidXRay",
    description:
      "DroidXRay MCP와 브라우저 워크벤치로 React Native, Expo, Flutter, Kotlin Multiplatform(KMP), Capacitor Android 앱을 디버깅하는 기능 표와 적용 레시피.",
    ogImageAlt:
      "DroidXRay 크로스 플랫폼 Android 디버깅 가이드: React Native, Expo, Flutter, KMP, Capacitor",
    breadcrumb: "크로스 플랫폼 가이드",
    aboutTopics: [
      "React Native Android 디버깅",
      "Expo OkHttpClientProvider 모킹",
      "Flutter Android sqflite 인스펙터",
      "Kotlin Multiplatform Compose 디버깅",
      "Capacitor Android 스토리지 검사",
    ],
    howToName: "React Native, Expo, Flutter, KMP, Capacitor Android 프로젝트에 DroidXRay 통합하기",
    howToSteps: [
      {
        name: "Android 모듈에 DroidXRay Gradle 의존성 추가",
        text: 'debugImplementation("io.github.xuehua-s:droidxray:0.1.3")와 releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")를 추가하고 Flutter에서는 profileImplementation도 droidxray-noop으로 지정합니다.',
        hash: "#react-native",
      },
      {
        name: "React Native OkHttpClientProvider 또는 KMP Ktor 훅 연결",
        text: "React Native/Expo는 OkHttpClientProvider에 DroidXRayOkHttp.interceptor()를 연결해 모든 JS fetch/axios를 라이브 Mock하고, KMP는 Ktor OkHttp 엔진에 1줄 추가합니다.",
        hash: "#react-native",
      },
      {
        name: "선택: Flutter Dart 상태를 MethodChannel로 연결",
        text: "MainActivity.kt에서 DroidXRay.registerCustomTool을 등록해 Riverpod, Bloc, Dio 상태를 MCP와 브라우저에 노출합니다.",
        hash: "#flutter",
      },
      {
        name: "데스크톱 브라우저 또는 AI 코딩 도구 연결",
        text: "adb forward tcp:18080 tcp:18080으로 http://localhost:18080을 열거나 droidxray-mcp-bridge를 연결합니다(Metro 8081과 포트 충돌 없음).",
        hash: "#connect",
      },
    ],
    h1: "React Native, Expo, Flutter, KMP, Capacitor Android 디버깅",
    lead: "크로스 플랫폼 Android 앱도 표준 Android 프로세스에서 실행되며 SQLite, <code>SharedPreferences</code>, MMKV, 샌드박스 파일, <code>OkHttp</code>를 공유합니다. <code>android/</code>에 추가해 <strong>&lt; 2 KB Release DEX</strong>로 브라우저·MCP 투시를 바로 활성화하세요.",
    matrixHeading: "프레임워크별 지원 기능 매트릭스",
    matrixCols: [
      "기능",
      "React Native (0.73+) & Expo",
      "Flutter (3.22+)",
      "Kotlin Multiplatform (KMP / CMP)",
      "Capacitor / Hybrid WebView",
    ],
    matrixRows: [
      [
        "<strong>SQLite 및 원클릭 <code>.db</code></strong>",
        "자동: AsyncStorage(<code>RKStorage</code>), <code>expo-sqlite</code>(<code>files/SQLite/</code>), WatermelonDB, quick-sqlite, op-sqlite",
        "자동: <code>sqflite</code>(<code>databases/</code>) 및 <code>drift</code>(<code>app_flutter/</code>)",
        "자동: Room KMP, SQLDelight(<code>AndroidSqliteDriver</code>)",
        "자동: <code>@capacitor-community/sqlite</code>",
      ],
      [
        "<strong>키-값(SP / DataStore / MMKV)</strong>",
        "자동 SP; <code>react-native-mmkv</code> v4는 1줄 Debug 초기화로 편집",
        "자동 <code>FlutterSharedPreferences</code> 및 <code>mmkv</code> 플러그인",
        "자동 <code>multiplatform-settings</code> 및 MMKV; DataStore 1줄 등록",
        "자동 <code>@capacitor/preferences</code>(<code>CapacitorStorage</code>)",
      ],
      [
        "<strong>샌드박스 파일</strong>",
        "자동 (<code>expo-file-system</code>, <code>react-native-fs</code>)",
        "자동 (<code>path_provider</code> 경로)",
        "자동",
        "자동 (<code>@capacitor/filesystem</code>)",
      ],
      [
        "<strong>네트워크 및 라이브 Mock</strong>",
        "<strong>4줄 <code>OkHttpClientProvider</code> 훅</strong>으로 모든 JS fetch/axios/XHR 캡처·Mock",
        "Dart VM 소켓은 <code>MethodChannel</code> 커스텀 도구로 Dio 로그 노출",
        "<strong>1줄 Ktor <code>OkHttp</code> 인터셉터</strong>로 모든 Ktor 호출 캡처·Mock",
        "WebView는 Chromium 스택, 네이티브 OkHttp 플러그인 지원",
      ],
      [
        "<strong>실시간 화면, UI 트리 및 액션</strong>",
        "실시간 화면 + Paper/Fabric View 트리(<code>testID</code> → <code>testTag</code>) + <code>ui_perform_action</code>",
        "실시간 <code>FlutterSurfaceView</code> 화면 + <strong>Flutter 시맨틱(<code>ui_dump_hierarchy</code>)</strong> + <code>ui_perform_action</code>",
        "실시간 화면 + <strong>100% 네이티브 Compose Multiplatform</strong> 트리 + <code>ui_perform_action</code>",
        "실시간 WebView 화면 + <code>ui_perform_action</code>, DOM은 <code>chrome://inspect</code>와 병행",
      ],
      [
        "<strong>로그 및 커스텀 AI 도구</strong>",
        "자동 (<code>ReactNativeJS</code> + 네이티브 크래시) + 커스텀 도구",
        "자동 (<code>flutter</code> 로그 + JNI 크래시) + MethodChannel 도구",
        "자동 + <code>registerCustomTool</code>",
        "자동 (Chromium 콘솔 로그) + 커스텀 도구",
      ],
    ],
    rnHeading: "1. React Native (0.73+ / New Arch) & Expo",
    rnLead:
      'React Native <code>0.77+</code>와 Expo SDK <code>53+</code>는 Kotlin <code>2.0.21+</code>을 기본 포함합니다. RN <code>0.73–0.76</code>은 <code>kotlinVersion = "2.0.21"</code>을 지정하세요.',
    rnHookLead:
      "<code>MainApplication.kt</code>에 4줄 <code>OkHttpClientProvider</code> 팩토리를 설정하면 쿠키 저장소와 10 MB 캐시를 유지하면서 모든 JS <code>fetch()</code> / <code>axios</code> 요청을 캡처·라이브 Mock합니다.",
    rnNotes: [
      "<code>AsyncStorage</code>는 SQLite DB <code>RKStorage</code>(<code>catalystLocalStorage</code> 테이블)로 자동 표시됩니다.",
      "<code>react-native-mmkv</code> v4는 <code>if (BuildConfig.DEBUG) com.tencent.mmkv.MMKV.initialize(this)</code> 1줄로 실시간 편집이 열립니다.",
      "Metro(<code>8081</code>)와 DroidXRay(<code>18080</code>)는 포트가 분리되어 충돌이 없습니다.",
    ],
    flutterHeading: "2. Flutter (3.22+)",
    flutterLead:
      "Kotlin <code>2.0.21+</code>을 확인하고 <code>profile</code>과 <code>release</code> 모두 <code>droidxray-noop</code>에 매핑해 프로파일링 영향을 차단하세요.",
    flutterBridgeLead:
      "<code>sqflite</code>, <code>drift</code>(<code>app_flutter/</code>), <code>FlutterSharedPreferences</code>, <code>mmkv</code>, <code>path_provider</code>, 실시간 화면, <strong>Flutter 시맨틱(<code>ui_dump_hierarchy</code>)</strong>, 프로세스 내 <code>ui_perform_action</code>, Dart 로그가 즉시 동작하며 필요 시 <code>MethodChannel</code>로 Riverpod/Bloc/Dio 상태를 연결할 수 있습니다.",
    kmpHeading: "3. Kotlin Multiplatform (KMP & Compose Multiplatform)",
    kmpLead:
      "KMP와 Compose Multiplatform은 Kotlin 2.0+, <code>AndroidComposeView</code>, Room KMP, SQLDelight, Ktor <code>OkHttp</code>와 네이티브로 호환됩니다.",
    capHeading: "4. Capacitor & 하이브리드 WebView",
    capLead:
      "Capacitor Android는 Kotlin 플러그인 추가 없이도 <code>android/app/build.gradle</code>에 2줄만 넣으면 <code>@capacitor/preferences</code>, <code>@capacitor-community/sqlite</code>, <code>@capacitor/filesystem</code>, 실시간 WebView 화면, Chromium 콘솔 오류를 검사할 수 있습니다.",
    connectHeading: "5. 브라우저 및 AI 코딩 도구 연결",
  },
  benchmarks: {
    title: "검증된 용량·지연 및 Release 제로 영향 벤치마크 — DroidXRay",
    description:
      "DroidXRay v0.1.3 실측 산출물 바이트(116,443 B 웹 UI, +392 B / 0 B Release DEX), CI 강제 예산, 런타임 SLO 및 로컬 재현 명령을 공개합니다.",
    ogImageAlt:
      "DroidXRay v0.1.3 검증 벤치마크: 113.7 KiB 웹 UI, +392 B / 0 B Release DEX 및 CI 런타임 SLO",
    breadcrumb: "벤치마크 및 예산",
    aboutTopics: [
      "DroidXRay v0.1.3 실측 산출물 크기",
      "Android R8 Release 제로 풋프린트 검증",
      "내장 웹 콘솔 Gzip 용량 예산",
      "Android 메인 스레드 시작 SLO",
      "MCP 32 KB 응답 절단 보호",
    ],
    h1: "검증된 용량·지연 및 Release 제로 영향 벤치마크",
    lead: "이 페이지는 <strong>v0.1.3 빌드에서 직접 실측한 바이트 수</strong>와 <strong>CI 강제 Gradle 예산 및 아키텍처 SLO</strong>를 명확히 구분하며, 모든 수치는 로컬 명령으로 재현할 수 있습니다.",
    measuredHeading: "1. 실측 산출물 크기 (v0.1.3 워크스페이스 빌드)",
    measuredCols: ["산출물", "실측 크기", "하드 예산", "여유분 / 의존성 프로필"],
    measuredRows: [
      [
        "<code>web-console/dist/index.html.gz</code> (AAR <code>assets/droidxray/index.html.gzip</code>)",
        "<strong>116,443 B</strong> (113.71 KiB)",
        "&le; 184,320 B (180 KiB)",
        '<span class="pill">여유 67,877 B</span> (예산의 63.2%, gzip 매직 <code>1f 8b</code> 검증)',
      ],
      [
        "<code>web-console/dist/index.html</code> (비압축 단일 HTML)",
        "<strong>399,185 B</strong> (389.83 KiB)",
        "단일 파일 번들",
        "외부 CDN 요청 0건; 7개 탭·8개 언어·라이트/다크 테마 내장",
      ],
      [
        "<code>tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs</code>",
        "<strong>23,266 B</strong> (22.72 KiB)",
        "npm 런타임 의존성 0",
        '<span class="pill">의존성 0</span> (<code>node:*</code> 내장 모듈만 사용, Node &ge; 22.12.0)',
      ],
      [
        "<code>io.github.xuehua-s:droidxray:0.1.3</code> Debug AAR",
        "<strong>353,370 B</strong> (345.1 KiB)",
        "&le; 358,400 B (350 KiB)",
        "<code>kotlin-stdlib</code> + <code>startup-runtime</code>만 의존; 선택 SDK는 <code>compileOnly</code>",
      ],
      [
        "<code>io.github.xuehua-s:droidxray-noop:0.1.3</code> Release AAR",
        "<strong>8,345 B</strong> (8.1 KiB)",
        "제로 풋프린트 게이트",
        "R8 적용 후 <code>:sample-app</code> <code>+392 B</code>, <code>:sample-barebone</code> <code>0 B</code>",
      ],
    ],
    ciHeading: "2. CI 강제 하드 예산 및 Release 제로 풋프린트 게이트",
    ciLead:
      "모든 PR과 릴리스에서 R8 활성화된 <code>:sample-app</code>과 <code>:sample-barebone</code>에 대해 <code>VerifyReleaseZeroFootprintTask</code>, <code>VerifyWebConsoleSizeTask</code>, <code>VerifyNoopApiParityTask</code>, <code>VerifyMavenPomPurityTask</code>를 실행합니다.",
    ciCols: ["불변 조건", "CI 강제 임계값", "검증 게이트"],
    ciRows: [
      [
        "<strong>Release APK DEX 증분</strong> (통합판 vs 기준판)",
        "<strong>&lt; 2,048 B</strong> (실측 +392 B / 0 B)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_DEX_DELTA_BYTES</code>",
      ],
      [
        "<strong>Release 내부 클래스 누출</strong>",
        "<strong>0개 클래스</strong> (<code>io.droidxray.internal.*</code>)",
        "<code>dexdump</code> + R8 <code>mapping.txt</code> 감사",
      ],
      [
        "<strong>Release 매니페스트 순수성</strong>",
        "<strong>Provider 0 · 추가 INTERNET 권한 0</strong>",
        "<code>aapt2</code>로 <code>:sample-barebone</code> 병합 매니페스트 검증",
      ],
      [
        "<strong>Debug &amp; Release AAR 전체 크기</strong>",
        "<strong>&le; 358,400 B</strong> (&le; 350 KiB)",
        "<code>VerifyReleaseZeroFootprintTask.MAX_AAR_BYTES</code>",
      ],
      [
        "<strong>내장 웹 콘솔 Gzip 크기</strong>",
        "<strong>&le; 184,320 B</strong> (&le; 180 KiB)",
        "<code>VerifyWebConsoleSizeTask.MAX_WEB_CONSOLE_BYTES</code>",
      ],
      [
        "<strong>바이너리 공개 API 일치성</strong>",
        "<strong>100% 바이트 일치</strong>",
        "<code>./gradlew verifyNoopApiParity</code> (Binary Compatibility Validator)",
      ],
    ],
    sloHeading: "3. 런타임 지연·메모리 및 컨텍스트 보호 SLO",
    sloLead:
      "<code>docs/01-PRD-and-Scope.md</code>, <code>docs/04-Technical-Architecture.md</code>, <code>docs/07-Golden-Verification.md</code>에 정의되어 있습니다.",
    sloCols: ["런타임 항목", "상한 / 목표 SLO", "아키텍처 메커니즘"],
    sloRows: [
      [
        "<strong>콜드 스타트 메인 스레드 비용</strong>",
        "<strong>&lt; 3 ms</strong>",
        "<code>DroidXRayInitializer</code>가 첫 프레임 이후 백그라운드 풀로 비동기 시작",
      ],
      [
        "<strong>UI 계층 메인 스레드 점유</strong>",
        "목표 <strong>&lt; 8 ms</strong> / 상한 <strong>1,500 ms</strong>",
        "메인 스레드에서는 경량 스냅샷만 수집하고 JSON 직렬화는 백그라운드 실행",
      ],
      [
        "<strong>네트워크 링 버퍼 메모리 상한</strong>",
        "<strong>200건</strong> &amp; <strong>4 MB</strong> 상한",
        "본문당 <code>256 KB</code> 제한, 바이너리 미디어 및 SSE는 제로 카피 생략",
      ],
      [
        "<strong>부하 테스트 정상 상태 힙 증가</strong>",
        "<strong>&le; 8 MB</strong>",
        "200 KB HTTP 스트림 50동시 + 25 QPS 프로브 30초 부하 기준",
      ],
      [
        "<strong>크래시 스냅샷 동기 기록 시간</strong>",
        "<strong>&lt; 5 ms</strong> 동기 저장",
        "치명적 스택·단일 PID 로그 20건·실패 요청 12건 저장 후 기존 핸들러 위임",
      ],
      [
        "<strong>MCP 단일 도구 응답 상한</strong>",
        "<strong>&le; 32,768 UTF-8 B</strong> (32 KB)",
        "<code>McpOutputGuard</code>가 <code>truncated: true</code>와 페이지 커서로 안전 절단",
      ],
    ],
    reproHeading: "4. 로컬에서 모든 측정값 재현하기",
    reproLead:
      "필요 환경: <code>JDK 21</code>, <code>Android SDK 35</code>, <code>Node.js &gt;= 22.12.0</code>, <code>pnpm 10+</code>.",
  },
};
