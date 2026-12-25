export const COMPARE_AGENTS = {
  alternatives: {
    title: "DroidXRay vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor & ADB MCP",
    description:
      "MCP 지원, OkHttp 라이브 Mock, Room/MMKV/DataStore, Release DEX 기준으로 DroidXRay와 주요 Android 디버깅 도구 6종을 객관 비교합니다.",
    ogImageAlt:
      "DroidXRay와 Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor, ADB MCP 기능 비교 매트릭스",
    breadcrumb: "대안 및 비교",
    aboutTopics: [
      "Android 디버거 비교",
      "Android-Debug-Database 대안",
      "Flipper 및 Stetho 대체 도구",
      "OkHttp 라이브 API 모킹",
      "Android 프로세스 내 MCP 서버",
    ],
    h1: "DroidXRay vs Android-Debug-Database, Flipper, Chucker, Stetho, WormaCeptor & 외부 ADB MCP",
    lead: "Android 디버깅 도구는 기기 내 QA 오버레이, 데스크톱 IDE 인스펙터, 외부 UI 클릭 자동화, 프로세스 내 AI/브라우저 검사 등 각기 다른 문제를 해결합니다. 객관적인 비교표와 선택 가이드를 확인하세요.",
    matrixHeading: "기능별 나란히 비교 매트릭스",
    matrixCols: [
      "기능",
      "DroidXRay (v0.1.3)",
      "외부 ADB MCP",
      "WormaCeptor",
      "Android-Debug-DB",
      "Chucker",
      "Flipper",
      "Stetho",
    ],
    matrixRows: [
      [
        "<strong>AI MCP 서버</strong>",
        '<span class="pill">15개 프로세스 내 도구</span>(<code>ui_perform_action</code> 포함) + 자동 adb 포워딩·재연결',
        "앱 외부 탭·스크린샷·Logcat 전용",
        "내장 MCP 없음",
        "없음",
        "없음",
        "없음",
        "없음",
      ],
      [
        "<strong>네트워크 및 라이브 Mock</strong>",
        "OkHttp 전체 페이로드 + <strong>무재빌드 라이브 Mock</strong>",
        "프로세스 내 HTTP 확인 불가",
        "기기 내 OkHttp 캡처",
        "없음",
        "기기 내 캡처(읽기 전용)",
        "데스크톱 플러그인(읽기 전용)",
        "Chrome DevTools(보관됨)",
      ],
      [
        "<strong>SQLite / Room / SQLCipher</strong>",
        "자동 검색(<code>databases/</code>, <code>files/</code>, <code>app_flutter/</code>) + SQLCipher + 인라인 편집 + <code>.db</code> 내보내기",
        "루팅 또는 불안정한 셸 필요",
        "기기 내 DB 인스펙터",
        "비암호화 SQLite 전용(중단됨)",
        "없음",
        "데스크톱 DB 플러그인",
        "DevTools 비암호화 SQLite",
      ],
      [
        "<strong>키-값 스토리지</strong>",
        "SharedPreferences + DataStore + <strong>Tencent MMKV</strong>",
        "없음",
        "SP / DataStore",
        "SharedPreferences 전용",
        "없음",
        "SharedPreferences 플러그인",
        "SharedPreferences 전용",
      ],
      [
        "<strong>실시간 화면, UI 트리 및 액션</strong>",
        "WebP 실시간 화면 + View·<strong>Compose·Flutter</strong> 시맨틱 + <code>ui_perform_action</code>",
        "느린 uiautomator XML, Compose/Flutter 누락",
        "기기 내 Compose 오버레이",
        "없음",
        "없음",
        "레이아웃 플러그인(RN 중단)",
        "구형 View 트리 전용",
      ],
      [
        "<strong>크래시 후 단서</strong>",
        "치명적 스택·단일 PID 로그 20건·실패 요청 12건 저장",
        "전체 시스템 Logcat에 묻힘",
        "기기 내 크래시 뷰어",
        "없음",
        "예외 알림 기록",
        "크래시 시 연결 종료",
        "크래시 시 연결 종료",
      ],
      [
        "<strong>UI / 데스크톱 요구사항</strong>",
        "<strong>113.7 KiB 브라우저 워크벤치</strong> (무설치, 8개 언어)",
        "CLI / AI 호스트 전용",
        "폰 화면 오버레이 UI",
        "구형 브라우저 UI",
        "폰 알림 + 전용 Activity",
        "무거운 Electron 데스크톱 앱",
        "구형 chrome://inspect",
      ],
      [
        "<strong>의존성 및 Release 영향</strong>",
        "kotlin-stdlib + startup 전용 · <strong>Release &lt; 2 KB</strong>",
        "앱 의존성 0",
        "Debug Compose 의존성(no-op 지원)",
        "Debug 전용 AAR",
        "Debug Room/UI 의존성(no-op 지원)",
        "SoLoader / C++ 네이티브 의존성",
        "2021년 보관 종료",
      ],
    ],
    decisionHeading: "언제 어떤 도구를 선택할까 (솔직한 결정 가이드)",
    decisionCards: [
      {
        title: "DroidXRay를 선택할 때",
        items: [
          "데스크톱 앱 설치 없이 113 KB 브라우저 워크벤치로 Android-Debug-Database, Stetho, Flipper를 대체하고 싶을 때.",
          "Claude Code, Cursor, Windsurf, Codex가 401/500 패킷, Room/SQLCipher, MMKV/DataStore, Compose 태그를 직접 읽게 하고 싶을 때.",
          "재빌드 없는 OkHttp 라이브 Mock과 의존성 충돌 제로, CI 검증 Release DEX 2 KB 미만이 필요할 때.",
        ],
      },
      {
        title: "외부 ADB MCP와 병행할 때",
        items: [
          "OS 권한 대화상자, 시스템 설정, 알림창, 멀티 앱 APK 설치 등 앱 창 밖의 시스템 수준 자동화가 필요할 때.",
          "최적 조합: 앱 내부에서는 DroidXRay 프로브와 ui_perform_action을 쓰고, OS 다이얼로그나 멀티 앱 흐름에만 외부 ADB를 병행합니다.",
        ],
      },
      {
        title: "Chucker 또는 WormaCeptor가 적합한 경우",
        items: [
          "Chucker: 노트북 없이 QA 테스터가 폰 알림만으로 빠르게 HTTP 로그를 공유해야 할 때.",
          "WormaCeptor: 데스크톱 브라우저나 MCP보다 휴대폰 화면 내 Compose 오버레이 UI를 선호할 때.",
        ],
      },
      {
        title: "팀들이 구형 도구에서 마이그레이션하는 이유",
        items: [
          "Android-Debug-Database와 Stetho는 수년간 유지보수가 중단되어 DataStore, MMKV, Compose, SQLCipher, Mock, MCP를 지원하지 않습니다.",
          "Flipper는 별도 Electron 데스크톱 앱과 C++/SoLoader 네이티브 의존성 관리가 무겁고 최신 Android/RN 빌드와 자주 충돌합니다.",
        ],
      },
    ],
    faqHeading: "비교 관련 자주 묻는 질문",
    faq: [
      {
        q: "Android-Debug-Database와 Stetho의 가장 좋은 현대적 대체 도구는 무엇인가요?",
        a: "DroidXRay입니다. http://localhost:18080에 113 KB 데스크톱 브라우저 워크벤치를 내장하여 Room/SQLite, SQLCipher, 원클릭 .db 내보내기, SharedPreferences, Jetpack DataStore, Tencent MMKV, OkHttp 라이브 Mock, View/Compose/Flutter UI, 15개 MCP 도구를 2 KB 미만 Release DEX 영향으로 제공합니다.",
      },
      {
        q: "Flipper나 Chucker 대신 DroidXRay를 써야 할까요?",
        a: "AI 코딩 에이전트 MCP 연동, 무재빌드 OkHttp 라이브 Mock, Room/DataStore/MMKV 통합 검사, Electron·C++ 없는 브라우저 워크벤치가 필요하다면 DroidXRay가 적합합니다. PC 없이 기기 알림으로만 요청을 공유하는 QA 환경에서는 Chucker를 유지할 수 있습니다.",
      },
      {
        q: "WormaCeptor 및 외부 ADB MCP와는 어떻게 다른가요?",
        a: "WormaCeptor는 기기 내 Compose 디버그 오버레이에 집중하는 반면, DroidXRay는 UI/SQLite 전이 의존성 없는 데스크톱 브라우저 워크벤치와 15개 MCP 도구(라이브 Mock, MMKV, SQLCipher, Flutter 시맨틱, 프로세스 내 ui_perform_action)를 제공합니다. 외부 ADB MCP는 OS 권한 대화상자와 앱 간 자동화에 함께 쓰면 좋습니다.",
      },
    ],
    ctaCallout: "실기기 없이 바로 확인하려면 라이브 데모를 열거나 AI 에이전트 가이드를 살펴보세요.",
  },
  aiAgents: {
    title: "Claude Code, Cursor, Windsurf, Codex, Claude Desktop Android 디버깅 — DroidXRay",
    description:
      "MCP로 Claude Code, Cursor, Windsurf, OpenAI Codex, Claude Desktop을 DroidXRay에 연결하는 설정, Agent Skill, OkHttp 401/Room/MMKV/크래시 플레이북을 안내합니다.",
    ogImageAlt:
      "DroidXRay AI 에이전트 가이드: Claude Code, Cursor, Windsurf, Codex용 MCP 설정 및 플레이북",
    breadcrumb: "AI 에이전트 가이드",
    aboutTopics: [
      "Claude Code Android MCP 연결",
      "Cursor Android 프로세스 내 디버깅",
      "droidxray-mcp-bridge 구성",
      "OkHttp 401 분석 및 라이브 Mock 플레이북",
      "크래시 후 포렌식 복구",
    ],
    howToName:
      "Claude Code, Cursor, Windsurf, Codex, Claude Desktop으로 실행 중 Android 앱 디버깅하기",
    howToSteps: [
      {
        name: "Android Debug 빌드에 DroidXRay 추가",
        text: 'app/build.gradle.kts에 debugImplementation("io.github.xuehua-s:droidxray:0.1.3")와 releaseImplementation("io.github.xuehua-s:droidxray-noop:0.1.3")를 추가하고 OkHttpClient.Builder에 DroidXRayOkHttp.interceptor()를 연결합니다.',
        hash: "#client-setup",
      },
      {
        name: "AI 코딩 호스트에 droidxray-mcp-bridge 등록",
        text: "Claude Code에서는 claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp를 실행하고, Cursor/Windsurf/Claude Desktop은 mcp.json, Codex는 ~/.codex/config.toml에 등록합니다.",
        hash: "#client-setup",
      },
      {
        name: "공식 droidxray-debug Agent Skill 설치",
        text: "npx skills add XueHua-s/DroidXRay를 실행해 에이전트가 app_get_overview부터 시작하고 WHERE SQL 안전 규칙과 Mock 정리 절차를 자동으로 따르게 합니다.",
        hash: "#agent-skill",
      },
      {
        name: "실시간 상태 진단 및 무재빌드 라이브 Mock 검증",
        text: "network_list_recent(onlyErrors=true), network_get_detail, kv_list_stores_and_keys, db_execute_query, network_upsert_mock_rule, logs_query_recent(includeLastCrash=true)로 즉시 원인을 찾고 수정 결과를 검증합니다.",
        hash: "#playbooks",
      },
    ],
    h1: "Claude Code, Cursor, Windsurf, OpenAI Codex, Claude Desktop으로 Android 디버깅하기",
    lead: "<code>droidxray-mcp-bridge@0.1.3</code>(<code>Node.js &gt;= 22.12.0</code>, 런타임 의존성 0)로 AI 코딩 어시스턴트를 DroidXRay 내장 MCP Streamable HTTP 서버(<code>http://127.0.0.1:18080/mcp</code>)에 연결하세요. <code>adb forward</code>와 앱 크래시·재설치 후 세션 복구를 자동 처리합니다.",
    setupHeading: "1. MCP 클라이언트 설정 스니펫",
    setupBlocks: [
      {
        title: "Claude Code (CLI)",
        snippetKey: "claudeCode",
      },
      {
        title: "Cursor (.cursor/mcp.json), Windsurf & Claude Desktop",
        snippetKey: "cursorJson",
      },
      {
        title: "OpenAI Codex CLI (~/.codex/config.toml)",
        snippetKey: "codexToml",
      },
      {
        title: "멀티 기기 USB (--serial) 및 Wi-Fi / LAN 인증 (--token)",
        snippetKey: "multiDevice",
      },
    ],
    skillHeading: "2. 공식 droidxray-debug Agent Skill 설치",
    skillLead:
      "공식 Agent Skill(<code>skills/droidxray-debug/SKILL.md</code>)을 설치하면 Claude Code, Cursor, Codex, Antigravity가 최적의 도구 순서, SQL 안전 규칙, Mock 정리 절차를 자동으로 따릅니다.",
    skillCallout:
      "<strong>Skill이 가르치는 작업 규율:</strong> 항상 <code>app_get_overview</code>로 현황을 확인하고, <code>network_list_recent(onlyErrors=true)</code>로 오류를 먼저 좁히며, <code>db_inspect_schema</code> 확인 후 <code>WHERE</code> 조건으로만 수정하고, 끝나면 <code>network_remove_mock_rules</code>로 정리합니다.",
    playbooksHeading: "3. 실전 디버깅 플레이북",
    playbooks: [
      {
        title: "플레이북 A: OkHttp 401 분석 및 무재빌드 라이브 Mock",
        meta: '프롬프트 예: "로그인 버튼을 눌러도 반응이 없어. DroidXRay로 원인 찾고 고쳐줘."',
        steps: [
          "<code>app_get_overview</code>로 포그라운드 Activity와 활성 프로브 확인.",
          "<code>network_list_recent(onlyErrors=true)</code>로 <code>/api/v1/profile</code>의 <code>401</code> 탐지.",
          "<code>network_get_detail(requestId)</code>로 마스킹된 헤더와 <code>TOKEN_EXPIRED</code> JSON 확인.",
          '<code>kv_list_stores_and_keys(engine="MMKV")</code>로 빈 <code>refresh_token</code> 발견.',
          "<code>network_upsert_mock_rule</code>로 즉시 <code>200 OK</code>를 주입해 재빌드 없이 UI 복구 검증.",
          "Kotlin 수정 후 <code>network_remove_mock_rules(clearAll=true)</code>로 임시 규칙 정리.",
        ],
      },
      {
        title: "플레이북 B: Room, SQLite, SQLCipher 검사",
        meta: '설정: 일반 DB는 자동 검색, 암호화 DB는 DroidXRaySqlite.register("cipher_db", db) 1줄 등록.',
        steps: [
          "<code>db_inspect_schema()</code>로 발견·등록된 모든 DB 목록 조회.",
          '<code>db_inspect_schema(dbName="app.db")</code>로 테이블·컬럼·기본 키·인덱스 확인.',
          "<code>db_execute_query</code>로 매개변수화된 읽기 전용 <code>SELECT</code> 실행(쓰기 구문 차단).",
          "<code>db_execute_mutation</code>으로 트랜잭션 내 복구 수행(<code>WHERE</code> 없는 전체 수정 자동 거부).",
        ],
      },
      {
        title: "플레이북 C: SharedPreferences, DataStore, MMKV",
        meta: '설정: SP와 초기화된 MMKV는 자동 검색, DataStore는 DroidXRayDataStore.register("user_prefs", dataStore) 등록.',
        steps: [
          "<code>kv_list_stores_and_keys()</code>로 전체 SP·DATASTORE·MMKV 저장소 열거.",
          '<code>kv_list_stores_and_keys(engine="DATASTORE", storeName="user_prefs", keyContains="flag")</code>로 플래그 검색.',
          "<code>kv_mutate_entry</code>로 타입 안전하게 값 변경·삭제하여 프로세스 내 Flow/리스너 즉시 반영.",
        ],
      },
      {
        title: "플레이북 D: 크래시 후 자동 복구 및 포렌식 리플레이",
        meta: "크래시 순간 5 ms 이내에 cacheDir/droidxray_last_crash.json을 동기 저장하고 기존 핸들러에 위임합니다.",
        steps: [
          "앱 재실행 시 <code>droidxray-mcp-bridge</code>가 <code>adb forward</code>와 MCP 초기화를 자동 복구.",
          "<code>logs_query_recent(includeLastCrash=true)</code>로 치명적 스택, 마지막 20개 단일 PID 로그, 실패 요청 12건 조회.",
          "<code>ui_dump_hierarchy</code>와 <code>ui_perform_action</code>으로 패치 후 화면 계층과 동작을 최종 검증.",
        ],
      },
    ],
    ctaCallout:
      "React Native, Expo, Flutter, KMP, Capacitor를 사용 중이라면 크로스 플랫폼 가이드를, 15개 도구 스키마는 llms-full.txt를 확인하세요.",
  },
};
