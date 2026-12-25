import { VERSION } from "./locales-config.mjs";

export const SNIPPETS = {
  gradle: {
    lang: "Kotlin (app/build.gradle.kts)",
    code: `dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:${VERSION}")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:${VERSION}")
}

// Optional: capture OkHttp payloads & live API mocking (no-op in Release)
val okHttpClient = OkHttpClient.Builder()
    .addInterceptor(DroidXRayOkHttp.interceptor())
    .build()`,
  },
  gradleTwoLines: {
    lang: "Gradle (Kotlin DSL)",
    code: `debugImplementation("io.github.xuehua-s:droidxray:${VERSION}")
releaseImplementation("io.github.xuehua-s:droidxray-noop:${VERSION}")`,
  },
  mcpQuick: {
    lang: "Shell / MCP JSON",
    code: `# Claude Code CLI (auto adb forward + crash-surviving reconnect)
claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp

# Direct Streamable HTTP (no Node.js needed after adb forward)
claude mcp add --transport http droidxray http://localhost:18080/mcp

# Optional: install the droidxray-debug Agent Skill
npx skills add XueHua-s/DroidXRay`,
  },
  browser: {
    lang: "Shell",
    code: `adb forward tcp:18080 tcp:18080
# Open http://localhost:18080 in Chrome, Safari, Edge, or Firefox`,
  },
  claudeCode: {
    lang: "Shell (Claude Code)",
    code: `# Recommended: auto adb forward + crash-surviving session recovery
claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp

# Direct Streamable HTTP (zero Node.js after adb forward tcp:18080 tcp:18080)
claude mcp add --transport http droidxray http://localhost:18080/mcp`,
  },
  cursorJson: {
    lang: "JSON (.cursor/mcp.json)",
    code: `{
  "mcpServers": {
    "droidxray": {
      "command": "npx",
      "args": ["-y", "droidxray-mcp-bridge", "--url", "http://127.0.0.1:18080/mcp"]
    }
  }
}`,
  },
  codexToml: {
    lang: "TOML (~/.codex/config.toml)",
    code: `[mcp_servers.droidxray]
command = "npx"
args = ["-y", "droidxray-mcp-bridge", "--url", "http://127.0.0.1:18080/mcp"]`,
  },
  multiDevice: {
    lang: "Shell (USB / LAN)",
    code: `# Target a specific USB device or emulator
npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp --serial emulator-5554

# Wi-Fi / LAN auth when DroidXRay.configure { allowLanAccess = true }
# Inspect token via: adb logcat -d -s DroidXRay
DROIDXRAY_TOKEN="<token-from-logcat>" npx -y droidxray-mcp-bridge --url http://192.168.1.42:18080/mcp`,
  },
  skillInstall: {
    lang: "Shell",
    code: "npx skills add XueHua-s/DroidXRay",
  },
  rnGradle: {
    lang: "Groovy (android/app/build.gradle)",
    code: `dependencies {
    debugImplementation "io.github.xuehua-s:droidxray:${VERSION}"
    releaseImplementation "io.github.xuehua-s:droidxray-noop:${VERSION}"
}`,
  },
  rnOkHttp: {
    lang: "Kotlin (MainApplication.kt)",
    code: `import com.facebook.react.modules.network.OkHttpClientProvider
import io.droidxray.DroidXRayOkHttp

OkHttpClientProvider.setOkHttpClientFactory {
    OkHttpClientProvider.createClientBuilder(this)
        .addInterceptor(DroidXRayOkHttp.interceptor())
        .build()
}`,
  },
  flutterGradle: {
    lang: "Kotlin (android/app/build.gradle.kts)",
    code: `dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:${VERSION}")
    "profileImplementation"("io.github.xuehua-s:droidxray-noop:${VERSION}")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:${VERSION}")
}`,
  },
  flutterChannel: {
    lang: "Kotlin (MainActivity.kt)",
    code: `DroidXRay.registerCustomTool("flutter_inspect_state", "Read live Dart state or Dio logs") { argsJson ->
    suspendCoroutine { cont ->
        runOnUiThread {
            channel.invokeMethod("inspectState", argsJson, object : MethodChannel.Result {
                override fun success(result: Any?) = cont.resume(result?.toString() ?: "{}")
                override fun error(code: String, msg: String?, details: Any?) =
                    cont.resume("""{"error":\${org.json.JSONObject.quote("$code: $msg")}}""")
                override fun notImplemented() = cont.resume("""{"error":"not_implemented"}""")
            })
        }
    }
}`,
  },
  kmpSetup: {
    lang: "Kotlin (composeApp / androidMain)",
    code: `// composeApp/build.gradle.kts
dependencies {
    debugImplementation("io.github.xuehua-s:droidxray:${VERSION}")
    releaseImplementation("io.github.xuehua-s:droidxray-noop:${VERSION}")
}

// androidMain Ktor OkHttp engine
actual fun createPlatformHttpClient(): HttpClient = HttpClient(OkHttp) {
    engine { addInterceptor(DroidXRayOkHttp.interceptor()) }
}`,
  },
  crossConnect: {
    lang: "Shell",
    code: `adb forward tcp:18080 tcp:18080   # Open http://localhost:18080
claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp`,
  },
  benchRepro: {
    lang: "Shell",
    code: `# 1. Build web-console + stdio bridge and run Biome, TypeScript & Node tests
pnpm install --frozen-lockfile && pnpm check

# 2. Verify exact byte sizes of JS build artifacts
wc -c web-console/dist/index.html.gz web-console/dist/index.html tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs

# 3. Run JVM unit tests, golden protocol/security fixtures, API parity,
#    R8 Release zero-footprint APK/AAR audit, and Maven POM purity
./gradlew check verifyReleaseZeroFootprint publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity --no-daemon

# 4. Enforce atomic <= 500 LOC ceiling
python3 .agents/skills/atomic-development/scripts/check_file_lines.py`,
  },
};

export const LANG_SUGGESTIONS = {
  "zh-CN": {
    href: "/zh/",
    msg: "检测到浏览器语言为简体中文",
    cta: "切换到简体中文",
    dismiss: "留在英文",
  },
  "zh-TW": {
    href: "/zh-tw/",
    msg: "偵測到瀏覽器語言為繁體中文",
    cta: "切換至繁體中文",
    dismiss: "留在英文",
  },
  ja: {
    href: "/ja/",
    msg: "日本語版のドキュメントがあります",
    cta: "日本語で表示",
    dismiss: "英語のまま",
  },
  ko: {
    href: "/ko/",
    msg: "한국어 문서가 준비되어 있습니다",
    cta: "한국어로 보기",
    dismiss: "영어 유지",
  },
  es: {
    href: "/es/",
    msg: "Documentación disponible en español",
    cta: "Ver en Español",
    dismiss: "Seguir en inglés",
  },
  fr: {
    href: "/fr/",
    msg: "Documentation disponible en français",
    cta: "Voir en Français",
    dismiss: "Rester en anglais",
  },
  de: {
    href: "/de/",
    msg: "Dokumentation auf Deutsch verfügbar",
    cta: "Auf Deutsch lesen",
    dismiss: "Englisch behalten",
  },
};
