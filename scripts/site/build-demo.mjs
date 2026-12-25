import fs from "node:fs";
import path from "node:path";
import {
  buildDemoCatalogJson,
  buildDemoJsonLd,
  DEMO_SCENARIOS,
  DEMO_VERSION,
  REPO_URL,
  SANDBOX_LOCALE_UI,
  SITE_ORIGIN,
} from "./demo-catalog.mjs";
import { buildMockTransportScript } from "./demo-mock-transport.mjs";

const DEMO_TITLE = "DroidXRay Live Interactive Sandbox — Inspect Android Without a Phone";
const DEMO_DESCRIPTION =
  "Try DroidXRay's 15 in-process Android MCP tools and 7-tab browser debugger right in your browser without a phone: live OkHttp 401 mocking, Room/SQLite inline editing, DataStore/MMKV, View/Compose/Flutter UI inspection & actions, and post-crash forensics.";
const DEMO_IMAGE_ALT =
  "DroidXRay Live Interactive Sandbox showing OkHttp 401 mocking, Room/SQLite editing, Compose UI inspection, and crash forensics";
const OG_ALT_LOCALES = ["zh_CN", "zh_TW", "ja_JP", "ko_KR", "es_ES", "fr_FR", "de_DE"];
const INSTALL_SNIPPETS = {
  gradle: `dependencies {\n  debugImplementation("io.github.xuehua-s:droidxray:${DEMO_VERSION}")\n  releaseImplementation("io.github.xuehua-s:droidxray-noop:${DEMO_VERSION}")\n}`,
  mcp: "claude mcp add droidxray -- npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp",
  skill: "npx skills add XueHua-s/DroidXRay\nadb forward tcp:18080 tcp:18080",
};

const escHtml = (t) =>
  String(t)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const escScript = (js) => js.replace(/<\/script/gi, "<\\/script");

function buildSeoHeadBlock() {
  const jsonLd = escScript(JSON.stringify(buildDemoJsonLd(), null, 2));
  const imgUrl = `${SITE_ORIGIN}/assets/og-card.png`;
  const metas = [
    ["name", "description", DEMO_DESCRIPTION],
    ["property", "og:site_name", "DroidXRay"],
    ["property", "og:type", "website"],
    ["property", "og:title", DEMO_TITLE],
    ["property", "og:description", DEMO_DESCRIPTION],
    ["property", "og:url", `${SITE_ORIGIN}/demo/`],
    ["property", "og:locale", "en_US"],
    ...OG_ALT_LOCALES.map((loc) => ["property", "og:locale:alternate", loc]),
    ["property", "og:image", imgUrl],
    ["property", "og:image:type", "image/png"],
    ["property", "og:image:width", "1280"],
    ["property", "og:image:height", "640"],
    ["property", "og:image:alt", DEMO_IMAGE_ALT],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", DEMO_TITLE],
    ["name", "twitter:description", DEMO_DESCRIPTION],
    ["name", "twitter:image", imgUrl],
    ["name", "twitter:image:alt", DEMO_IMAGE_ALT],
  ].map(([attr, key, val]) => `    <meta ${attr}="${key}" content="${escHtml(val)}" />`);

  return [
    `    <title>${escHtml(DEMO_TITLE)}</title>`,
    `    <link rel="canonical" href="${SITE_ORIGIN}/demo/" />`,
    '    <link rel="describedby" href="/llms.txt" type="text/plain" />',
    '    <link rel="alternate" type="text/plain" href="/llms-full.txt" title="Full plain-text documentation" />',
    '    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
    '    <link rel="icon" href="/favicon.ico" sizes="any" />',
    '    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
    '    <link rel="manifest" href="/site.webmanifest" />',
    ...metas,
    '    <script type="application/ld+json">',
    jsonLd,
    "    </script>",
  ].join("\n");
}

function buildSandboxStyles() {
  return `    <style id="dx-sandbox-style">
      :root { --dx-sandbox-bar-h: 42px; }
      html, body { max-width: 100%; overflow-x: hidden; }
      body.dx-sandbox-page { display: flex; flex-direction: column; height: 100vh; height: 100dvh; overflow: hidden; }
      body.dx-sandbox-page #app { flex: 1 1 0%; min-height: 0; height: auto !important; width: 100%; max-width: 100%; overflow: hidden; }
      body.dx-sandbox-page .dm-app.h-screen { height: 100% !important; max-height: calc(100vh - var(--dx-sandbox-bar-h)); max-height: calc(100dvh - var(--dx-sandbox-bar-h)); width: 100%; max-width: 100%; overflow: hidden; }
      .dx-sb { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: var(--dx-sandbox-bar-h); width: 100%; max-width: 100%; padding: 5px 12px; box-sizing: border-box; flex-shrink: 0; border-bottom: 1px solid var(--dm-border, #27272a); background: var(--dm-subtle, #111114); color: var(--dm-text, #f4f4f5); font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; font-size: 12px; overflow: hidden; }
      .dx-sb-left, .dx-sb-actions { display: flex; align-items: center; gap: 6px; min-width: 0; flex-shrink: 0; }
      .dx-sb-title { margin: 0; font-size: 12px; font-weight: 700; letter-spacing: -0.01em; white-space: nowrap; color: var(--dm-text, #f4f4f5); }
      .dx-sb-pill-badge { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 600; background: rgba(37, 99, 235, 0.16); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.35); white-space: nowrap; }
      .dx-sb-scenarios { display: flex; align-items: center; gap: 4px; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 1px 0; }
      .dx-sb-scenarios::-webkit-scrollbar { display: none; }
      .dx-sb-btn, .dx-sb-link { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 9px; border-radius: 6px; border: 1px solid var(--dm-border, #27272a); background: var(--dm-surface, #18181b); color: var(--dm-text-secondary, #d4d4d8); font-size: 11px; font-weight: 500; text-decoration: none; white-space: nowrap; cursor: pointer; flex-shrink: 0; transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease; }
      .dx-sb-btn:hover, .dx-sb-link:hover { background: var(--dm-hover, #27272a); color: var(--dm-text, #ffffff); }
      .dx-sb-tab { height: 26px; padding: 0 8px; font-size: 11px; }
      .dx-sb-tab.is-active, .dx-sb-btn-accent { background: #2563eb; border-color: #3b82f6; color: #ffffff; font-weight: 600; }
      .dx-sb-btn-accent:hover { background: #1d4ed8; color: #ffffff; }
      .dx-sb-btn-star { background: rgba(245, 158, 11, 0.14); border-color: rgba(245, 158, 11, 0.4); color: #fbbf24; font-weight: 600; }
      .dx-sb-btn-star:hover { background: rgba(245, 158, 11, 0.24); color: #fde68a; }
      html:not(.dark) .dx-sb-pill-badge { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
      html:not(.dark) .dx-sb-btn-star { background: #fffbeb; border-color: #fcd34d; color: #b45309; }
      .dx-sb-dialog { max-width: min(560px, calc(100vw - 24px)); width: 100%; border: 1px solid var(--dm-border, #27272a); border-radius: 12px; padding: 0; background: var(--dm-surface, #18181b); color: var(--dm-text, #f4f4f5); box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45); }
      .dx-sb-dialog::backdrop { background: rgba(0, 0, 0, 0.62); backdrop-filter: blur(2px); }
      .dx-sb-dlg-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--dm-border, #27272a); }
      .dx-sb-dlg-head h2 { margin: 0; font-size: 15px; font-weight: 700; }
      .dx-sb-dlg-head p { margin: 4px 0 0; font-size: 12px; color: var(--dm-text-muted, #a1a1aa); }
      .dx-sb-dlg-body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 12px; }
      .dx-sb-step-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 5px; font-size: 11px; font-weight: 600; color: var(--dm-text-secondary, #d4d4d8); }
      .dx-sb-code { margin: 0; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--dm-border, #27272a); background: var(--dm-subtle, #09090b); color: var(--dm-text, #e4e4e7); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; line-height: 1.5; overflow-x: auto; white-space: pre; }
      .dx-sb-noscript { padding: 20px; max-width: 720px; margin: 16px auto; font-size: 13px; line-height: 1.6; }
      @media (max-width: 1024px) { .dx-sb-pill-badge { display: none; } }
      @media (max-width: 768px) { .dx-sb { flex-wrap: wrap; row-gap: 5px; padding: 5px 8px; } .dx-sb-left { flex: 1 1 auto; } .dx-sb-title { font-size: 11px; } .dx-sb-scenarios { order: 3; flex: 1 0 100%; } .dx-sb-btn, .dx-sb-link { height: 25px; padding: 0 7px; font-size: 10px; } .dx-sb-hide-sm { display: none; } }
    </style>`;
}

function buildSandboxMarkup() {
  const en = SANDBOX_LOCALE_UI.en;
  const scenarioLinks = DEMO_SCENARIOS.map(
    (s, idx) =>
      `        <a href="#${s.id}" class="dx-sb-link dx-sb-tab${idx === 0 ? " is-active" : ""}" data-dx-scenario="${s.id}"${idx === 0 ? ' aria-current="true"' : ""}>${escHtml(en.scenarios[s.id])}</a>`,
  ).join("\n");
  const noscriptItems = DEMO_SCENARIOS.map(
    (s) => `<li><strong>${escHtml(s.title.en)}</strong> — ${escHtml(s.summary.en)}</li>`,
  ).join("");
  const stepBlock = (id, label, key) =>
    `        <div><div class="dx-sb-step-head"><span id="${id}">${escHtml(label)}</span><button type="button" class="dx-sb-btn" data-dx-copy="${key}">${escHtml(en.copyBtn)}</button></div><pre class="dx-sb-code"><code>${escHtml(INSTALL_SNIPPETS[key])}</code></pre></div>`;

  return [
    '    <div class="dx-sb" id="dx-sandbox-bar" role="region" aria-label="DroidXRay Live Sandbox Controls">',
    '      <div class="dx-sb-left">',
    '        <a href="/" id="dx-sb-docs-link" class="dx-sb-link">&larr; <span id="dx-sb-docs-label">Docs</span></a>',
    `        <h1 id="dx-sb-title" class="dx-sb-title">${escHtml(en.title)}</h1>`,
    `        <span id="dx-sb-badge" class="dx-sb-pill-badge">${escHtml(en.badge)}</span>`,
    "      </div>",
    `      <nav class="dx-sb-scenarios" aria-label="Debug scenarios">\n${scenarioLinks}\n      </nav>`,
    '      <div class="dx-sb-actions">',
    `        <button type="button" id="dx-sb-copy-prompt" class="dx-sb-btn dx-sb-btn-accent">${escHtml(en.copyPrompt)}</button>`,
    `        <button type="button" id="dx-sb-open-install" class="dx-sb-btn">${escHtml(en.install)}</button>`,
    `        <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" id="dx-sb-star-link" class="dx-sb-link dx-sb-btn-star">&#11088; <span id="dx-sb-star-label" class="dx-sb-hide-sm">${escHtml(en.star)}</span></a>`,
    "      </div>",
    "    </div>",
    '    <dialog id="dx-install-dialog" class="dx-sb-dialog" aria-labelledby="dx-dlg-title">',
    `      <div class="dx-sb-dlg-head"><div><h2 id="dx-dlg-title">${escHtml(en.installTitle)}</h2><p id="dx-dlg-subtitle">${escHtml(en.installSubtitle)}</p></div><button type="button" id="dx-dlg-close" class="dx-sb-btn">${escHtml(en.close)}</button></div>`,
    '      <div class="dx-sb-dlg-body">',
    stepBlock("dx-dlg-s1", en.stepGradle, "gradle"),
    stepBlock("dx-dlg-s2", en.stepMcp, "mcp"),
    stepBlock("dx-dlg-s3", en.stepSkill, "skill"),
    "      </div>",
    "    </dialog>",
    `    <noscript><div class="dx-sb-noscript"><p>Enable JavaScript to run the interactive DroidXRay 7-tab debugger. Machine-readable catalog: <a href="/demo/catalog.json">/demo/catalog.json</a>.</p><ul>${noscriptItems}</ul></div></noscript>`,
  ].join("\n");
}

function initDemoSandboxShell(config) {
  const { scenarios, localeUi: uiMap, snippets } = config;
  const scenarioById = new Map(scenarios.map((s) => [s.id, s]));
  let activeScenarioId = "login-401";
  let copyResetTimer = null;

  const currentLocale = () => {
    const raw = (document.documentElement.lang || "en").trim();
    return uiMap[raw] ? raw : "en";
  };
  const fallbackCopy = (text) => {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };
  const copyText = (text) =>
    navigator.clipboard?.writeText
      ? navigator.clipboard.writeText(text).then(
          () => true,
          () => fallbackCopy(text),
        )
      : Promise.resolve(fallbackCopy(text));
  const syncBarHeight = () => {
    const bar = document.getElementById("dx-sandbox-bar");
    if (bar) {
      document.documentElement.style.setProperty(
        "--dx-sandbox-bar-h",
        `${Math.ceil(bar.getBoundingClientRect().height)}px`,
      );
    }
  };

  const applyLocaleUi = () => {
    const copy = uiMap[currentLocale()] || uiMap.en;
    const map = [
      ["dx-sb-docs-label", copy.docsLabel],
      ["dx-sb-title", copy.title],
      ["dx-sb-badge", copy.badge],
      ["dx-sb-open-install", copy.install],
      ["dx-sb-star-label", copy.star],
      ["dx-dlg-title", copy.installTitle],
      ["dx-dlg-subtitle", copy.installSubtitle],
      ["dx-dlg-close", copy.close],
      ["dx-dlg-s1", copy.stepGradle],
      ["dx-dlg-s2", copy.stepMcp],
      ["dx-dlg-s3", copy.stepSkill],
    ];
    document.getElementById("dx-sb-docs-link")?.setAttribute("href", copy.docsHref);
    for (const [id, val] of map) {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    }
    if (!copyResetTimer) {
      const promptEl = document.getElementById("dx-sb-copy-prompt");
      if (promptEl) promptEl.textContent = copy.copyPrompt;
    }
    for (const tab of document.querySelectorAll("[data-dx-scenario]")) {
      const id = tab.getAttribute("data-dx-scenario");
      if (id && copy.scenarios[id]) tab.textContent = copy.scenarios[id];
    }
    for (const btn of document.querySelectorAll("[data-dx-copy]")) {
      if (!btn.dataset.copied) btn.textContent = copy.copyBtn;
    }
    syncBarHeight();
  };

  let focusTimer = null;

  const waitForConsoleReady = (callback) => {
    const ready = () => document.querySelectorAll("#app aside nav button").length >= 7;
    if (ready()) {
      callback();
      return;
    }
    let fired = false;
    const finish = () => {
      if (fired) return;
      fired = true;
      obs.disconnect();
      clearTimeout(fallbackTimer);
      callback();
    };
    const obs = new MutationObserver(() => {
      if (ready()) finish();
    });
    const fallbackTimer = setTimeout(() => {
      obs.disconnect();
      if (ready()) finish();
    }, 3000);
    obs.observe(document.getElementById("app") || document.body, {
      childList: true,
      subtree: true,
    });
  };

  const focusScenarioDetails = (scenarioId) => {
    if (focusTimer) clearTimeout(focusTimer);
    focusTimer = setTimeout(() => {
      focusTimer = null;
      if (activeScenarioId !== scenarioId) return;
      if (scenarioId === "room-dirty-data") {
        Array.from(document.querySelectorAll("#app main button"))
          .find((b) => b.getAttribute("title") === "checkout_orders")
          ?.click();
      } else if (scenarioId === "login-401") {
        document.querySelector("#app main tbody tr")?.click();
      } else if (scenarioId === "compose-inspector") {
        Array.from(document.querySelectorAll('#app main [role="treeitem"] button'))
          .find((b) => b.textContent?.includes("#btn_pay_now"))
          ?.click();
      } else if (scenarioId === "crash-forensics") {
        const toggle = document.querySelector("#app main .dm-callout-danger button");
        if (toggle && !document.querySelector("#app main .dm-callout-danger pre")) toggle.click();
      }
    }, 280);
  };

  const activateScenario = (rawId, shouldSwitchPanel) => {
    const id = scenarioById.has(rawId) ? rawId : "login-401";
    activeScenarioId = id;
    const scenario = scenarioById.get(id);
    window.__DROIDXRAY_SANDBOX__?.setScenario(id);
    for (const tab of document.querySelectorAll("[data-dx-scenario]")) {
      const match = tab.getAttribute("data-dx-scenario") === id;
      tab.classList.toggle("is-active", match);
      if (match) tab.setAttribute("aria-current", "true");
      else tab.removeAttribute("aria-current");
    }
    if (!shouldSwitchPanel || !scenario) return;
    waitForConsoleReady(() => {
      const navBtns = document.querySelectorAll("#app aside nav button");
      const idx = Number(scenario.shortcut) - 1;
      if (navBtns[idx]) navBtns[idx].click();
      else {
        window.dispatchEvent(
          new KeyboardEvent("keydown", { key: scenario.shortcut, bubbles: true }),
        );
      }
      focusScenarioDetails(id);
    });
  };

  const copyPromptBtn = document.getElementById("dx-sb-copy-prompt");
  copyPromptBtn?.addEventListener("click", () => {
    const loc = currentLocale();
    const copy = uiMap[loc] || uiMap.en;
    const scenario = scenarioById.get(activeScenarioId) || scenarios[0];
    const prompt = loc.startsWith("zh") ? scenario.prompts.zh : scenario.prompts.en;
    copyText(prompt).then(() => {
      copyPromptBtn.textContent = `\u2713 ${copy.copied}`;
      if (copyResetTimer) clearTimeout(copyResetTimer);
      copyResetTimer = setTimeout(() => {
        copyResetTimer = null;
        copyPromptBtn.textContent = (uiMap[currentLocale()] || uiMap.en).copyPrompt;
      }, 1800);
    });
  });

  const dialog = document.getElementById("dx-install-dialog");
  document.getElementById("dx-sb-open-install")?.addEventListener("click", () => {
    if (dialog && typeof dialog.showModal === "function") dialog.showModal();
    else dialog?.setAttribute("open", "true");
  });
  document.getElementById("dx-dlg-close")?.addEventListener("click", () => {
    if (dialog && typeof dialog.close === "function") dialog.close();
    else dialog?.removeAttribute("open");
  });
  dialog?.addEventListener("click", (evt) => {
    if (evt.target === dialog && typeof dialog.close === "function") dialog.close();
  });

  for (const btn of document.querySelectorAll("[data-dx-copy]")) {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-dx-copy");
      if (!key || !snippets[key]) return;
      const copy = uiMap[currentLocale()] || uiMap.en;
      copyText(snippets[key]).then(() => {
        btn.dataset.copied = "1";
        btn.textContent = `\u2713 ${copy.copied}`;
        setTimeout(() => {
          btn.dataset.copied = "";
          btn.textContent = (uiMap[currentLocale()] || uiMap.en).copyBtn;
        }, 1600);
      });
    });
  }

  for (const tab of document.querySelectorAll("[data-dx-scenario]")) {
    tab.addEventListener("click", (evt) => {
      evt.preventDefault();
      const id = tab.getAttribute("data-dx-scenario");
      if (!id) return;
      if (window.location.hash !== `#${id}`) window.location.hash = id;
      else activateScenario(id, true);
    });
  }

  window.addEventListener("hashchange", () => {
    const hashId = window.location.hash.replace(/^#/, "");
    if (scenarioById.has(hashId)) activateScenario(hashId, true);
  });
  new MutationObserver(() => applyLocaleUi()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });
  window.addEventListener("resize", syncBarHeight);

  applyLocaleUi();
  const initialHash = window.location.hash.replace(/^#/, "");
  activateScenario(
    scenarioById.has(initialHash) ? initialHash : "login-401",
    scenarioById.has(initialHash),
  );
}

export function buildDemoSite(rootDir, outDir) {
  const sourceHtmlPath = path.join(rootDir, "web-console", "dist", "index.html");
  if (!fs.existsSync(sourceHtmlPath)) {
    throw new Error(`Missing built web-console artifact: ${sourceHtmlPath}`);
  }

  let html = fs.readFileSync(sourceHtmlPath, "utf8");
  const iconRe = /<link\s+rel="icon"[\s\S]*?\/>/i;
  const titleRe = /<title>[\s\S]*?<\/title>/i;
  if (!iconRe.test(html) || !titleRe.test(html)) {
    throw new Error('web-console/dist/index.html missing expected <link rel="icon"> or <title>');
  }

  html = html.replace(iconRe, "");
  html = html.replace(titleRe, buildSeoHeadBlock());

  const mockTransportScript = escScript(buildMockTransportScript(DEMO_SCENARIOS));
  const moduleIdx = html.indexOf('<script type="module"');
  if (moduleIdx === -1)
    throw new Error('web-console/dist/index.html missing <script type="module">');
  html = `${html.slice(0, moduleIdx)}<script id="dx-demo-mock-transport">\n${mockTransportScript}\n</script>\n    ${html.slice(moduleIdx)}`;

  const headCloseIdx = html.indexOf("</head>");
  if (headCloseIdx === -1) throw new Error("web-console/dist/index.html missing </head>");
  html = `${html.slice(0, headCloseIdx)}${buildSandboxStyles()}\n  ${html.slice(headCloseIdx)}`;

  const bodyTag = '<body class="antialiased">';
  if (!html.includes(bodyTag))
    throw new Error('web-console/dist/index.html missing <body class="antialiased">');
  const shellBootstrap = escScript(
    `(${initDemoSandboxShell.toString()})(${JSON.stringify({
      scenarios: DEMO_SCENARIOS,
      localeUi: SANDBOX_LOCALE_UI,
      snippets: INSTALL_SNIPPETS,
    })});`,
  );
  html = html.replace(
    bodyTag,
    `<body class="antialiased dx-sandbox-page">\n${buildSandboxMarkup()}`,
  );
  html = html.replace(
    "</body>",
    `    <script id="dx-sandbox-shell">\n${shellBootstrap}\n    </script>\n  </body>`,
  );

  const demoDir = path.join(outDir, "demo");
  fs.mkdirSync(demoDir, { recursive: true });
  const demoHtmlPath = path.join(demoDir, "index.html");
  const catalogPath = path.join(demoDir, "catalog.json");
  fs.writeFileSync(demoHtmlPath, html, "utf8");
  fs.writeFileSync(catalogPath, `${JSON.stringify(buildDemoCatalogJson(), null, 2)}\n`, "utf8");

  return { demoHtmlPath, catalogPath, scenarioCount: DEMO_SCENARIOS.length };
}
