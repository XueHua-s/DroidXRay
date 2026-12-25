export const HOME = {
  ui: {
    siteDesc:
      "Android Debug 프로세스 안에 15개 MCP 도구와 113 KB 브라우저 디버거를 내장하는 경량 런타임. Release 빌드 잔여물 0.",
    appAltName: "Android 프로세스 내 MCP 서버 및 로컬 웹 인스펙터",
    appSubCategory: "Android 디버깅 및 MCP 개발 도구",
    browserReq: "최신 데스크톱 브라우저(Chrome, Safari, Edge, Firefox)",
    llmsFullTitle: "AI 에이전트용 전체 일반 텍스트 문서",
    primaryNavLabel: "기본 탐색",
    breadcrumbLabel: "이동 경로",
    languageLabel: "언어 전환",
    languagesFooterLabel: "지원 언어",
    nav: {
      overview: "개요",
      liveDemo: "라이브 데모",
      alternatives: "대안 비교",
      aiAgents: "AI 에이전트",
      crossPlatform: "크로스 플랫폼",
      benchmarks: "벤치마크",
    },
    starCta: "GitHub 스타 누르기",
    tryDemoCta: "라이브 데모 체험",
    quickInstallCta: "30초 빠른 설치",
    copyLabel: "복사",
    copiedLabel: "복사됨",
    closeLabel: "닫기",
    modalTitle: "30초 빠른 설치",
    modalSub:
      "Android 앱에 Gradle 2줄만 추가하면 브라우저와 AI 코딩 에이전트로 실행 중 상태를 즉시 검사합니다.",
    modalSteps: [
      "1. Gradle 의존성 추가 (app/build.gradle.kts)",
      "2. Claude Code, Cursor 또는 직접 MCP HTTP 연결",
      "3. 선택: 공식 droidxray-debug Agent Skill 설치",
      "4. 내장 데스크톱 브라우저 대시보드 열기",
    ],
    footerMeta: "DroidXRay v0.1.3 · Apache-2.0 라이선스 · MCP ID",
    datasetName: "DroidXRay 라이브 샌드박스 시나리오 카탈로그",
    datasetDesc:
      "실기기 없이 체험하는 4가지 Android 디버깅 시나리오(401 라이브 Mock, Room SQLite 복구, Compose UI 분석, 크래시 포렌식)와 AI 프롬프트 카탈로그.",
    helpLabels: [
      "AI용 요약 문서 색인 (llms.txt)",
      "전체 일반 텍스트 기술 문서 (llms-full.txt)",
      "MCP Registry 매니페스트 (server.json)",
    ],
  },
  scenarios: [
    {
      id: "login-401",
      label: "로그인 401 라이브 Mock",
      hint: "OkHttp + MMKV",
    },
    {
      id: "room-dirty-data",
      label: "Room/SQLite 데이터 복구",
      hint: "인라인 SQL 편집",
    },
    {
      id: "compose-inspector",
      label: "Compose UI 인스펙터",
      hint: "실시간 화면 + 영역",
    },
    {
      id: "crash-forensics",
      label: "크래시 포렌식 분석",
      hint: "스택 + 실패 요청 복원",
    },
  ],
  overview: {
    title: "DroidXRay — Android 프로세스 내 MCP 서버 및 로컬 웹 인스펙터",
    description:
      "debugImplementation 1줄로 15개 MCP 도구와 113 KB 브라우저 인스펙터를 Android Debug 앱에 내장합니다. OkHttp 라이브 Mock, Room/SQLite/SQLCipher, DataStore/MMKV, View/Compose/Flutter UI 검사 및 액션을 지원하며 Release DEX 증가는 2 KB 미만입니다.",
    ogImageAlt:
      "DroidXRay 개요: 15개 Android 프로세스 내 MCP 도구와 내장 데스크톱 브라우저 디버그 워크벤치",
    keywords:
      "Android MCP 서버, Android 브라우저 디버거, OkHttp 라이브 Mock, Room SQLite 뷰어, SQLCipher 검사기, DataStore MMKV 편집기, Jetpack Compose Flutter 시맨틱 인스펙터, Claude Code Android 디버깅, Cursor Android MCP",
    featureList: [
      "Claude Code, Cursor, Windsurf, Codex, Claude Desktop에 바로 연결되는 15개 내장 MCP Streamable HTTP 도구(프로세스 내 ui_perform_action 포함)",
      "Android-Debug-Database, Stetho, Chucker, Flipper를 대체하는 113.7 KiB 단일 파일 브라우저 인스펙터",
      "재빌드 없이 OkHttp 401/500 페이로드 확인과 상태 코드·본문·지연 라이브 Mock 주입 지원",
      "Room, SQLite(databases/·files/·app_flutter/ 자동 검색), SQLCipher SQL 실행, 인라인 셀 편집 및 원클릭 .db 내보내기",
      "SharedPreferences, Jetpack DataStore, Tencent MMKV 통합 검색 및 실시간 키-값 수정",
      "PixelCopy 실시간 화면에 View·Jetpack Compose·Flutter 시맨틱 트리를 겹쳐 표시하고 프로세스 내 UI 조작 및 크래시 스냅샷 영구 저장",
    ],
    eyebrow: "MCP Streamable HTTP · 내장 브라우저 인스펙터 · Apache-2.0",
    h1: "Android 프로세스 내 MCP 서버 및 로컬 웹 인스펙터",
    lead: "<strong>데스크톱 브라우저</strong> 단독으로도, <strong>Claude Code·Cursor·Windsurf·Codex</strong> 같은 AI 코딩 에이전트와 함께도 실행 중인 Android Debug 앱 내부를 루팅 없이 투시하세요. OkHttp <code>401/500</code> 패킷 확인과 무재빌드 라이브 Mock, Room/SQLite/SQLCipher 및 <code>SharedPreferences</code>/DataStore/MMKV 편집, 실시간 화면과 View·Compose·Flutter UI 검사·조작을 지원하며 Release DEX 증가는 <code>&lt; 2 KB</code>입니다.",
    bookmarkMicro:
      "지금 연결된 Android 기기가 없으신가요? 위 버튼으로 3초 만에 실기기 없는 샌드박스를 체험하거나 GitHub에 Star를 눌러 두세요.",
    stats: [
      {
        value: "15개 도구 · 7개 탭",
        label: "단일 포트에서 /mcp와 브라우저 대시보드 동시 제공",
      },
      {
        value: "113.7 KiB",
        label: "실측 Gzip 단일 파일 웹 UI (상한 <= 180 KiB)",
      },
      {
        value: "< 2 KB DEX",
        label: "CI 검증 Release 증분 (+392 B / 0 B, 내부 클래스 0)",
      },
      {
        value: "API 23+ · Kotlin 2.0+",
        label: "외부 HTTP·JSON·C++/NDK 전이 의존성 0",
      },
    ],
    demoAlt:
      "DroidXRay 브라우저 워크벤치 데모: OkHttp 401 라이브 Mock, Room SQLite 편집, MMKV 키 편집 및 Compose 화면 검사",
    demoCaption:
      "미리보기 이미지나 아래 시나리오 칩을 클릭하면 실기기 없이 즉시 라이브 샌드박스가 열립니다.",
    goalsHeading: "목표별 빠른 시작 안내",
    goalsLead:
      "MCP를 쓰지 않는 기존 Android 개발자와 AI 코딩 에이전트 사용자 모두에게 가장 빠른 경로를 제공합니다.",
    goalsCols: ["목표", "추천 시작 경로"],
    goalsRows: [
      [
        "<strong>AI/MCP 없이 브라우저만으로 Android-Debug-Database·Stetho·Chucker·Flipper 대체하기</strong>",
        "Gradle 2줄 추가 후 <code>adb forward tcp:18080 tcp:18080</code>을 실행하고 <code>http://localhost:18080</code>을 열면 DB·MMKV·네트워크 Mock·파일·화면·로그를 바로 다룰 수 있습니다.",
      ],
      [
        "<strong>Claude Code, Cursor, Windsurf, Codex가 실행 중 앱 상태를 직접 보고 버그 수정하게 하기</strong>",
        "<code>droidxray-mcp-bridge</code>(자동 포트 포워딩 + 크래시 재연결)를 연결하고 <code>npx skills add XueHua-s/DroidXRay</code>를 설치하세요.",
      ],
      [
        "<strong>React Native, Expo, Flutter, KMP, Capacitor의 Android 빌드 디버깅하기</strong>",
        "<code>android/</code>에 추가하면 AsyncStorage/<code>expo-sqlite</code>/<code>sqflite</code>/<code>drift</code>/SQLDelight 자동 검색, Flutter 시맨틱 및 <code>ui_perform_action</code>, MMKV, RN <code>OkHttpClientProvider</code> 요청을 즉시 검사할 수 있습니다.",
      ],
      [
        "<strong>기기가 없을 때 3초 만에 7개 탭과 MCP 도구를 모두 체험하기</strong>",
        "실기기 없는 <strong>라이브 데모</strong>에서 401 로그인 Mock, Room 데이터 복구, Compose 검사, 크래시 포렌식 4가지 시나리오를 바로 눌러 보세요.",
      ],
      [
        "<strong>운영 저장소 도입 전 Release 제로 풋프린트와 R8 결과 확인하기</strong>",
        "벤치마크 페이지에서 v0.1.3 실측 바이트(<code>+392 B</code> / <code>0 B</code> Release DEX, <code>345 KB</code> Debug AAR)와 재현 명령을 확인하세요.",
      ],
    ],
    quickHeading: "30초 빠른 시작",
    quickLead:
      "Android 6.0+(<code>API 23+</code>) 및 Kotlin <code>2.0+</code>을 지원합니다. AndroidX <code>App Startup</code>이 첫 프레임 이후 <code>127.0.0.1:18080</code>에서 비동기 자동 시작합니다(충돌 시 <code>18081..18099</code> 자동 이동).",
    quickSteps: [
      {
        title: "1. Gradle 의존성 2줄 및 선택적 OkHttp 인터셉터 추가",
        body: "Debug에 <code>droidxray</code>, Release에 100% 바이너리 동일 API의 <code>droidxray-noop</code>을 사용해 운영 부담을 제거합니다.",
        snippetKey: "gradle",
      },
      {
        title: "2. Claude Code, Cursor, Windsurf, Codex 연결 (선택)",
        body: "<code>droidxray-mcp-bridge@0.1.3</code>(런타임 의존성 0, Node &gt;= 22.12.0)가 <code>adb forward</code>와 크래시 후 세션 복구를 자동 처리합니다.",
        snippetKey: "mcpQuick",
      },
      {
        title: "3. 내장 데스크톱 브라우저 워크벤치 열기",
        body: "AI 도구 없이도 단독 실행됩니다. Chrome, Safari, Edge, Firefox에서 네트워크·DB·KV·파일·UI·로그를 바로 확인하세요.",
        snippetKey: "browser",
      },
    ],
    capHeading: "15개 내장 MCP 도구 및 7개 브라우저 탭",
    capLead:
      "브라우저 워크벤치와 AI 에이전트가 동일한 실시간 프로세스 상태를 공유하며, <code>DroidXRay.registerCustomTool(...)</code>로 앱 전용 도구도 추가할 수 있습니다.",
    capCols: ["영역", "브라우저 탭 (localhost:18080)", "내장 MCP 도구 (POST /mcp)"],
    capRows: [
      [
        "<strong>개요 및 커스텀 도구</strong>",
        "PID, 포그라운드 Activity, 힙 게이지, 프로브 상태, 커스텀 실행기",
        "<code>app_get_overview</code> + <code>registerCustomTool</code>",
      ],
      [
        "<strong>네트워크 및 라이브 Mock</strong>",
        "실시간 SSE 폭포수, JSON 뷰어, 상태/본문/지연 즉시 재정의 규칙",
        "<code>network_list_recent</code>, <code>network_get_detail</code>, <code>network_upsert_mock_rule</code>, <code>network_remove_mock_rules</code>",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "자동 검색(<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>), DDL 뷰어, SQL 콘솔, 인라인 수정, 원클릭 <code>.db</code> 내보내기",
        "<code>db_inspect_schema</code>, <code>db_execute_query</code>, <code>db_execute_mutation</code>",
      ],
      [
        "<strong>키-값 스토리지</strong>",
        "SharedPreferences, Jetpack DataStore, Tencent MMKV 통합 검색 및 실시간 편집",
        "<code>kv_list_stores_and_keys</code>, <code>kv_mutate_entry</code>",
      ],
      [
        "<strong>샌드박스 파일</strong>",
        "<code>filesDir</code>/<code>cacheDir</code> 탐색, 미리보기, 다운로드, 32 MB 드래그 업로드",
        "<code>fs_list_or_read</code>, <code>fs_write_or_delete</code>",
      ],
      [
        "<strong>실시간 화면, UI 계층 및 액션</strong>",
        "PixelCopy WebP 실시간 화면과 대화형 View·Compose·Flutter 시맨틱 및 프로세스 내 액션",
        "<code>ui_dump_hierarchy</code>, <code>ui_perform_action</code>",
      ],
      [
        "<strong>앱 로그 및 크래시 단서</strong>",
        "단일 PID 로그와 영구 저장된 치명적 스택 추적 및 최근 실패 요청 12건",
        "<code>logs_query_recent</code> (<code>includeLastCrash = true</code>)",
      ],
    ],
    cmpHeading: "주요 도구 핵심 비교",
    cmpLead:
      "Android-Debug-Database와 Stetho의 무설치 현대적 계승자이자 AI 에이전트용 프로세스 내 MCP 서버입니다.",
    cmpCols: [
      "비교 항목",
      "DroidXRay v0.1.3",
      "Android-Debug-DB / Stetho / Flipper",
      "외부 ADB MCP",
    ],
    cmpRows: [
      [
        "<strong>브라우저 워크벤치</strong>",
        "113.7 KiB 내장 UI (데스크톱 설치 0, 8개 언어)",
        "유지보수 중단 또는 무거운 Electron + C++ 의존성",
        "CLI/대화 전용 (시각적 DB/네트워크 패널 없음)",
      ],
      [
        "<strong>AI MCP 및 라이브 Mock</strong>",
        "15개 프로세스 내 도구(UI 액션 포함) + 무재빌드 OkHttp Mock",
        "MCP 미지원, 네트워크는 읽기 전용",
        "앱 외부 탭·스크린샷만 가능, HTTP 본문/Mock 불가",
      ],
      [
        "<strong>Room, SQLCipher, MMKV</strong>",
        "Room/SQLite + SQLCipher + DataStore + MMKV 통합",
        "비암호화 SQLite 및 SharedPreferences만 지원",
        "루팅 또는 불안정한 셸 우회 필요",
      ],
      [
        "<strong>Release APK 영향</strong>",
        "R8 후 실측 +392 B / 0 B DEX (droidxray-noop)",
        "SoLoader/C++ 네이티브 또는 구형 Debug 라이브러리",
        "APK 바이트 0 (DroidXRay와 병행 사용 적합)",
      ],
    ],
    cmpLinkText: "7종 도구 전체 비교 및 객관적 선택 가이드 보기 →",
    safetyHeading: "보안·격리 및 용량 보장",
    safetyCards: [
      {
        title: "프로덕션 제로 풋프린트",
        body: "<code>droidxray-noop:0.1.3</code>는 소켓·스레드·리플렉션·권한 없이 100% 동일한 Kotlin API를 제공하며 CI에서 R8 후 Release DEX <code>&lt; 2 KB</code>를 강제합니다.",
      },
      {
        title: "의존성 충돌 제로",
        body: "런타임 의존성은 <code>kotlin-stdlib</code>과 <code>startup-runtime</code>뿐입니다. HTTP/SSE는 기본 <code>ServerSocket</code>과 <code>org.json</code>으로 동작하며 선택 모듈은 <code>compileOnly</code>로 격리됩니다.",
      },
      {
        title: "루프백 보안 및 민감 정보 마스킹",
        body: "기본 <code>127.0.0.1</code> 전용 바인딩과 <code>Host</code>/<code>Origin</code> DNS 리바인딩 차단(<code>403</code>), LAN 선택 시 128비트 Bearer 인증 및 저장 전 인증 헤더 마스킹을 적용합니다.",
      },
      {
        title: "LLM 컨텍스트 및 메인 스레드 보호",
        body: "첫 프레임 후 비동기 시작(<code>&lt; 3 ms</code> SLO), 네트워크 링 버퍼 <code>4 MB</code> 상한, MCP 응답 <code>&lt;= 32 KB</code> 구조적 페이지네이션 절단으로 속도를 보장합니다.",
      },
    ],
    guidesHeading: "문서 및 실전 가이드",
    guidesCards: [
      {
        kind: "alternatives",
        title: "도구 비교 및 대안 가이드 →",
        body: "Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor, 외부 ADB MCP와의 객관적 비교.",
      },
      {
        kind: "ai-agents",
        title: "AI 코딩 에이전트 설정 및 플레이북 →",
        body: "Claude Code, Cursor, Windsurf, Codex, Claude Desktop 설정과 401/Room/크래시 대응 시나리오.",
      },
      {
        kind: "cross-platform",
        title: "크로스 플랫폼 Android 디버깅 →",
        body: "React Native, Expo, Flutter, Kotlin Multiplatform(KMP/CMP), Capacitor 기능 표와 적용 레시피.",
      },
      {
        kind: "benchmarks",
        title: "검증된 벤치마크 및 CI 예산 →",
        body: "v0.1.3 실측 산출물 바이트, Release 제로 풋프린트 CI 검증, 런타임 SLO 및 재현 명령.",
      },
    ],
    machineCallout:
      '<strong>AI 에이전트·RAG 파이프라인용 기계 판독 문서:</strong> <a href="/llms.txt"><code>llms.txt</code></a> · <a href="/llms-full.txt"><code>llms-full.txt</code></a> · <a href="/server.json"><code>server.json</code></a> · <a href="/demo/catalog.json"><code>/demo/catalog.json</code></a>.',
    faqHeading: "자주 묻는 질문",
    faq: [
      {
        q: "Claude Code나 MCP 없이 순수 브라우저 디버거로만 사용할 수 있나요?",
        a: "네. 데스크톱 앱 설치 없이 Android-Debug-Database, Stetho, Chucker, Flipper를 대체하는 현대적 브라우저 디버거로 단독 사용할 수 있습니다. Gradle 2줄을 추가하고 adb forward tcp:18080 tcp:18080 실행 후 http://localhost:18080을 열면 7개 탭을 모두 쓸 수 있습니다.",
      },
      {
        q: "외부 adb MCP 서버와 DroidXRay는 무엇이 다른가요?",
        a: "외부 adb MCP는 앱 바깥에서 스크린샷, uiautomator XML, 전체 시스템 Logcat으로 추측합니다. DroidXRay는 Android Debug 프로세스 내부에서 동작해 OkHttp 401/500 JSON 본문 확인, 무재빌드 라이브 Mock, databases/·files/·app_flutter/ 포함 Room/SQLite/SQLCipher·DataStore/MMKV 조작, View·Compose·Flutter 시맨틱, 프로세스 내 ui_perform_action, 크래시 스냅샷 조회를 직접 수행합니다.",
      },
      {
        q: "Release APK 용량이 늘어나거나 의존성 충돌이 생기지 않나요?",
        a: "아닙니다. Release 빌드에는 io.github.xuehua-s:droidxray-noop:0.1.3를 사용해 소켓·스레드·리플렉션·권한 없이 동일한 API를 유지하며, R8 후 sample-app +392 B, sample-barebone 0 B가 실측되었습니다. Debug AAR도 kotlin-stdlib와 startup-runtime만 의존합니다.",
      },
      {
        q: "React Native, Expo, Flutter, KMP, Capacitor에서도 동작하나요?",
        a: "네. 크로스 플랫폼 Android 앱도 표준 Android 프로세스에서 실행되므로 AsyncStorage(RKStorage), files/SQLite/의 expo-sqlite, sqflite, app_flutter/의 drift, SQLDelight, SharedPreferences/MMKV, 파일, 로그, Flutter 시맨틱(ui_dump_hierarchy), 프로세스 내 ui_perform_action이 즉시 동작합니다. React Native는 4줄 OkHttpClientProvider 훅으로 JS fetch/axios Mock까지 지원합니다.",
      },
      {
        q: "로컬 및 LAN 디버깅 보안은 어떻게 보장하나요?",
        a: "기본적으로 127.0.0.1에만 바인딩되며 Host/Origin 검증으로 DNS 리바인딩 공격을 HTTP 403으로 차단합니다. LAN 접근은 allowLanAccess = true를 명시해야 열리며 비루프백 요청마다 128비트 랜덤 Bearer 토큰을 검증하고 민감 헤더는 저장 전 마스킹합니다.",
      },
    ],
  },
};
