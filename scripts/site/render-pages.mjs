import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CONTENT_BY_LOCALE } from "./content/index.mjs";
import {
  absoluteUrl,
  demoHref,
  LOCALES,
  MAVEN_URL,
  NPM_URL,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_URL,
  OG_IMAGE_WIDTH,
  ORIGIN,
  PAGE_KINDS,
  REPO_URL,
  routePath,
  VERSION,
} from "./locales-config.mjs";
import {
  renderAiAgentsBody,
  renderAlternativesBody,
  renderBenchmarksBody,
  renderCrossPlatformBody,
  renderInstallDialog,
  renderOverviewBody,
  STAR_SVG,
} from "./render-sections.mjs";
import { buildPageSchemas } from "./schema.mjs";
import { buildClientScript, esc } from "./shared-snippets.mjs";

const PAGE_PROP = {
  overview: "overview",
  alternatives: "alternatives",
  "ai-agents": "aiAgents",
  "cross-platform": "crossPlatform",
  benchmarks: "benchmarks",
};

const BODY_RENDERERS = {
  overview: renderOverviewBody,
  alternatives: renderAlternativesBody,
  "ai-agents": renderAiAgentsBody,
  "cross-platform": renderCrossPlatformBody,
  benchmarks: renderBenchmarksBody,
};

function safeJsonLd(obj) {
  return JSON.stringify(obj).replaceAll("</", "<\\/");
}

function renderHreflangLinks(pageKind, indent = "    ") {
  const lines = [];
  for (const loc of LOCALES) {
    const href = absoluteUrl(loc, pageKind);
    for (const tag of loc.hreflangs) {
      if (tag !== "x-default") {
        lines.push(`${indent}<link rel="alternate" hreflang="${tag}" href="${href}" />`);
      }
    }
  }
  lines.push(
    `${indent}<link rel="alternate" hreflang="x-default" href="${absoluteUrl("en", pageKind)}" />`,
  );
  return lines.join("\n");
}

function buildNavHtml(locale, pageKind, ui) {
  const navItems = [
    ["alternatives", ui.nav.alternatives],
    ["ai-agents", ui.nav.aiAgents],
    ["cross-platform", ui.nav.crossPlatform],
    ["benchmarks", ui.nav.benchmarks],
  ];
  return [
    `<a href="${routePath(locale, "overview")}" data-locale="${locale.id}"${pageKind === "overview" ? ' aria-current="page"' : ""}>${esc(ui.nav.overview)}</a>`,
    `<a class="nav-demo" href="${demoHref(locale)}" data-locale="${locale.id}">🚀 ${esc(ui.nav.liveDemo)}</a>`,
    ...navItems.map(
      ([kind, label]) =>
        `<a href="${routePath(locale, kind)}" data-locale="${locale.id}"${pageKind === kind ? ' aria-current="page"' : ""}>${esc(label)}</a>`,
    ),
  ].join("\n          ");
}

export function renderPageHtml(locale, pageKind) {
  const content = CONTENT_BY_LOCALE[locale.id];
  const { ui } = content;
  const page = content[PAGE_PROP[pageKind]];
  const url = absoluteUrl(locale, pageKind);
  const schemas = buildPageSchemas({ locale, pageKind, url, page, ui });
  const isRootOverview = locale.id === "en" && pageKind === "overview";

  const ogAlternates = LOCALES.filter((loc) => loc.id !== locale.id)
    .map((loc) => `    <meta property="og:locale:alternate" content="${loc.ogLocale}" />`)
    .join("\n");
  const articleTags =
    pageKind === "overview"
      ? ""
      : `\n${page.aboutTopics.map((tag) => `    <meta property="article:tag" content="${esc(tag)}" />`).join("\n")}`;
  const schemaScripts = schemas
    .map((s) => `    <script type="application/ld+json">${safeJsonLd(s)}</script>`)
    .join("\n");
  const langOptions = LOCALES.map(
    (loc) =>
      `<option value="${routePath(loc, pageKind)}" data-locale="${loc.id}"${loc.id === locale.id ? " selected" : ""}>${esc(loc.nativeLabel)}</option>`,
  ).join("");
  const footerLocales = LOCALES.map(
    (loc) =>
      `<a href="${routePath(loc, pageKind)}" lang="${loc.htmlLang}" hreflang="${loc.htmlLang}" data-locale="${loc.id}">${esc(loc.nativeLabel)}</a>`,
  ).join("\n          ");
  const bodyHtml = BODY_RENDERERS[pageKind](locale, content);

  const rootBanner = isRootOverview
    ? `    <div id="lang-banner" class="lang-banner" hidden>
      <div class="lang-banner-inner">
        <span data-banner-msg></span>
        <div class="lang-banner-actions">
          <a class="btn btn-primary" href="/zh/" data-banner-go>Switch language</a>
          <button type="button" class="btn" data-banner-close>Dismiss</button>
        </div>
      </div>
    </div>\n`
    : "";

  return `<!doctype html>
<html lang="${locale.htmlLang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#09090b" />
    <title>${esc(page.title)}</title>
    <meta name="description" content="${esc(page.description)}" />
    <link rel="canonical" href="${url}" />
${renderHreflangLinks(pageKind)}
    <link rel="describedby" href="/llms.txt" type="text/plain" />
    <link rel="alternate" type="text/plain" href="/llms-full.txt" title="${esc(ui.llmsFullTitle)}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
    <meta property="og:type" content="${pageKind === "overview" ? "website" : "article"}" />
    <meta property="og:site_name" content="DroidXRay" />
    <meta property="og:locale" content="${locale.ogLocale}" />
${ogAlternates}
    <meta property="og:title" content="${esc(page.title)}" />
    <meta property="og:description" content="${esc(page.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${OG_IMAGE_URL}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="${OG_IMAGE_WIDTH}" />
    <meta property="og:image:height" content="${OG_IMAGE_HEIGHT}" />
    <meta property="og:image:alt" content="${esc(page.ogImageAlt)}" />${articleTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(page.title)}" />
    <meta name="twitter:description" content="${esc(page.description)}" />
    <meta name="twitter:image" content="${OG_IMAGE_URL}" />
    <meta name="twitter:image:alt" content="${esc(page.ogImageAlt)}" />
    <link rel="stylesheet" href="/styles.css" />
${schemaScripts}
  </head>
  <body>
    <div class="beam-bar"></div>
${rootBanner}    <header class="site-header">
      <div class="nav-wrap">
        <a class="brand" href="${routePath(locale, "overview")}" data-locale="${locale.id}">
          <img src="/assets/icon.svg" width="28" height="28" alt="DroidXRay" />
          <span>DroidXRay</span>
          <span class="brand-ver">v${VERSION}</span>
        </a>
        <nav class="nav-links" aria-label="${esc(ui.primaryNavLabel)}">
          ${buildNavHtml(locale, pageKind, ui)}
        </nav>
        <div class="nav-tools">
          <select class="lang-select" aria-label="${esc(ui.languageLabel)}">${langOptions}</select>
          <a class="btn btn-star" href="${REPO_URL}" rel="noopener noreferrer">${STAR_SVG}<span>${esc(ui.starCta)}</span></a>
        </div>
      </div>
    </header>
    <main class="container">
${bodyHtml}
    </main>
    ${renderInstallDialog(ui)}
    <footer class="site-footer">
      <div class="footer-inner">
        <div class="footer-row">
          <div>${esc(ui.footerMeta)} <code>io.github.XueHua-s/droidxray</code></div>
          <div class="footer-links">
            <a href="${demoHref(locale)}" data-locale="${locale.id}">${esc(ui.nav.liveDemo)}</a>
            <a href="/llms.txt">llms.txt</a>
            <a href="/llms-full.txt">llms-full.txt</a>
            <a href="/server.json">server.json</a>
            <a href="${REPO_URL}" rel="noopener noreferrer">GitHub</a>
            <a href="${MAVEN_URL}" rel="noopener noreferrer">Maven Central</a>
            <a href="${NPM_URL}" rel="noopener noreferrer">npm</a>
          </div>
        </div>
        <nav class="footer-locales" aria-label="${esc(ui.languagesFooterLabel)}">
          ${footerLocales}
        </nav>
      </div>
    </footer>
    <script>${buildClientScript(locale.id, isRootOverview)}</script>
  </body>
</html>
`;
}

function gitLastmod(repoDir) {
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cI"], {
      cwd: repoDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(out)) {
      return out;
    }
  } catch {
    // Fallback below if git is unavailable.
  }
  return new Date().toISOString();
}

export function buildSitemapXml(lastmod) {
  const entries = [];
  for (const pageKind of PAGE_KINDS) {
    const altLines = [];
    for (const loc of LOCALES) {
      const href = absoluteUrl(loc, pageKind);
      for (const tag of loc.hreflangs) {
        if (tag !== "x-default") {
          altLines.push(`    <xhtml:link rel="alternate" hreflang="${tag}" href="${href}" />`);
        }
      }
    }
    altLines.push(
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${absoluteUrl("en", pageKind)}" />`,
    );
    for (const loc of LOCALES) {
      entries.push(
        [
          "  <url>",
          `    <loc>${absoluteUrl(loc, pageKind)}</loc>`,
          `    <lastmod>${lastmod}</lastmod>`,
          ...altLines,
          "  </url>",
        ].join("\n"),
      );
    }
  }
  entries.push(
    [
      "  <url>",
      `    <loc>${ORIGIN}/demo/</loc>`,
      `    <lastmod>${lastmod}</lastmod>`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/demo/" />`,
      "  </url>",
    ].join("\n"),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    "</urlset>\n",
  ].join("\n");
}

function writePageFile(baseDir, route, html) {
  const relDir = route.replace(/^\/+/, "");
  const outPath = path.join(baseDir, relDir, "index.html");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, "utf8");
  return outPath;
}

export function generateAllLocalizedPages(outDir, siteSrcDir) {
  const generated = [];
  for (const locale of LOCALES) {
    for (const pageKind of PAGE_KINDS) {
      const html = renderPageHtml(locale, pageKind);
      const route = routePath(locale, pageKind);
      generated.push(writePageFile(outDir, route, html));
      if (siteSrcDir && locale.id === "en") {
        writePageFile(siteSrcDir, route, html);
      }
    }
  }
  const lastmod = gitLastmod(siteSrcDir ? path.dirname(siteSrcDir) : process.cwd());
  const sitemapXml = buildSitemapXml(lastmod);
  fs.writeFileSync(path.join(outDir, "sitemap.xml"), sitemapXml, "utf8");
  if (siteSrcDir) {
    fs.writeFileSync(path.join(siteSrcDir, "sitemap.xml"), sitemapXml, "utf8");
  }
  return { count: generated.length, sitemapUrls: generated.length + 1 };
}
