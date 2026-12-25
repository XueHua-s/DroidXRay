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

export function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderCodeBlock(snippetKey, copyLabel, copiedLabel) {
  const item = SNIPPETS[snippetKey];
  if (!item) {
    throw new Error(`Unknown snippet key: ${snippetKey}`);
  }
  return `<div class="code-block">
  <div class="code-head">
    <span>${esc(item.lang)}</span>
    <button type="button" class="copy-btn" data-copy-btn data-copy-label="${esc(copyLabel)}" data-copied-label="✓ ${esc(copiedLabel)}">${esc(copyLabel)}</button>
  </div>
  <pre><code>${esc(item.code)}</code></pre>
</div>`;
}

export function renderTable(cols, rows, monoCols = []) {
  const head = cols.map((col) => `<th scope="col">${col}</th>`).join("");
  const body = rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell, idx) => `<td${monoCols.includes(idx) ? ' class="mono"' : ""}>${cell}</td>`)
          .join("")}</tr>`,
    )
    .join("\n");
  return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

export function renderFaqSection(heading, items) {
  const list = items
    .map(
      (item, idx) =>
        `<details class="faq-item"${idx === 0 ? " open" : ""}><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`,
    )
    .join("\n");
  return `<section id="faq"><h2>${esc(heading)}</h2><div class="faq-list">${list}</div></section>`;
}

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

export function buildClientScript(localeId, isRootOverview) {
  const bannerScript = isRootOverview
    ? `
  const SUGGEST = ${JSON.stringify(LANG_SUGGESTIONS)};
  const detectLocale = () => {
    const list = navigator.languages?.length ? navigator.languages : [navigator.language || ""];
    for (const raw of list) {
      const tag = String(raw || "").toLowerCase();
      if (!tag) continue;
      if (tag.startsWith("en")) return "";
      if (
        tag.startsWith("zh-tw") ||
        tag.startsWith("zh-hk") ||
        tag.startsWith("zh-mo") ||
        tag.startsWith("zh-hant")
      ) {
        return "zh-TW";
      }
      if (tag.startsWith("zh")) return "zh-CN";
      if (tag.startsWith("ja")) return "ja";
      if (tag.startsWith("ko")) return "ko";
      if (tag.startsWith("es")) return "es";
      if (tag.startsWith("fr")) return "fr";
      if (tag.startsWith("de")) return "de";
    }
    return "";
  };
  const banner = document.getElementById("lang-banner");
  if (banner) {
    let dismissed = "";
    try {
      dismissed = sessionStorage.getItem("droidxray.langBannerDismissed") || "";
    } catch {}
    const target = dismissed ? "" : detectLocale();
    const info = target ? SUGGEST[target] : null;
    if (info) {
      const msgEl = banner.querySelector("[data-banner-msg]");
      const goEl = banner.querySelector("[data-banner-go]");
      const closeEl = banner.querySelector("[data-banner-close]");
      if (msgEl) msgEl.textContent = info.msg;
      if (goEl) {
        goEl.textContent = info.cta;
        goEl.setAttribute("href", info.href);
        goEl.setAttribute("data-locale", target);
      }
      if (closeEl) {
        closeEl.textContent = info.dismiss;
        closeEl.addEventListener("click", () => {
          banner.hidden = true;
          try {
            sessionStorage.setItem("droidxray.langBannerDismissed", "1");
          } catch {}
        });
      }
      banner.hidden = false;
    }
  }`
    : "";

  return `(() => {
  const CURRENT = ${JSON.stringify(localeId)};
  const saveLocale = (id) => {
    try {
      if (id) localStorage.setItem("droidxray.locale", id);
    } catch {}
  };
  const sel = document.querySelector(".lang-select");
  if (sel) {
    sel.addEventListener("change", () => {
      const opt = sel.options[sel.selectedIndex];
      saveLocale(opt?.dataset?.locale || CURRENT);
      if (sel.value) window.location.href = sel.value;
    });
  }
  document.addEventListener("click", (e) => {
    const link = e.target?.closest?.("a[data-locale],a[href^='/demo/']");
    if (link) saveLocale(link.getAttribute("data-locale") || CURRENT);
    const btn = e.target?.closest?.("[data-copy-btn]");
    if (btn) {
      const code = btn.closest(".code-block")?.querySelector("pre code");
      if (code) {
        const txt = code.textContent || "";
        const done = () => {
          btn.textContent = btn.dataset.copiedLabel || "✓ Copied";
          btn.dataset.copied = "true";
          setTimeout(() => {
            btn.textContent = btn.dataset.copyLabel || "Copy";
            btn.dataset.copied = "false";
          }, 1800);
        };
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(txt).catch(() => {});
          done();
        } else {
          const ta = document.createElement("textarea");
          ta.value = txt;
          document.body.appendChild(ta);
          ta.select();
          try {
            document.execCommand("copy");
          } catch {}
          document.body.removeChild(ta);
          done();
        }
      }
    }
    const openBtn = e.target?.closest?.("[data-open-install]");
    if (openBtn) document.getElementById("quick-install-dialog")?.showModal?.();
    const closeBtn = e.target?.closest?.("[data-close-install]");
    if (closeBtn) document.getElementById("quick-install-dialog")?.close?.();
  });
  const dlg = document.getElementById("quick-install-dialog");
  if (dlg) {
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
  }${bannerScript}
})();`;
}
