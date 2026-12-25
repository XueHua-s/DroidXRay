#!/usr/bin/env node

import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  checkHeadersFile,
  startLocalSiteServer,
  testInteractiveDemo,
  testInteractiveLanding,
} from "./test-discovery-demo.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE_OUT = path.join(ROOT, "_site");
const HEADERS_FILE = path.join(ROOT, "site", "public", "_headers");
const CANONICAL_ORIGIN = "https://droidxray.pages.dev";
const DEFAULT_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FALLBACK_PLAYWRIGHT =
  "/Users/litlesnow/Desktop/Project/svg2lottie/node_modules/playwright-core/index.mjs";

const LOCALES = [
  { id: "en", prefix: "/", htmlLang: "en", hreflangs: ["en", "x-default"], ogLocale: "en_US" },
  {
    id: "zh-CN",
    prefix: "/zh/",
    htmlLang: "zh-CN",
    hreflangs: ["zh-CN", "zh-Hans"],
    ogLocale: "zh_CN",
  },
  {
    id: "zh-TW",
    prefix: "/zh-tw/",
    htmlLang: "zh-TW",
    hreflangs: ["zh-TW", "zh-Hant"],
    ogLocale: "zh_TW",
  },
  { id: "ja", prefix: "/ja/", htmlLang: "ja", hreflangs: ["ja"], ogLocale: "ja_JP" },
  { id: "ko", prefix: "/ko/", htmlLang: "ko", hreflangs: ["ko"], ogLocale: "ko_KR" },
  { id: "es", prefix: "/es/", htmlLang: "es", hreflangs: ["es"], ogLocale: "es_ES" },
  { id: "fr", prefix: "/fr/", htmlLang: "fr", hreflangs: ["fr"], ogLocale: "fr_FR" },
  { id: "de", prefix: "/de/", htmlLang: "de", hreflangs: ["de"], ogLocale: "de_DE" },
];

const PAGE_KINDS = [
  { kind: "overview", suffix: "" },
  { kind: "alternatives", suffix: "alternatives/" },
  { kind: "ai-agents", suffix: "guides/ai-agents/" },
  { kind: "cross-platform", suffix: "guides/cross-platform/" },
  { kind: "benchmarks", suffix: "benchmarks/" },
];

const AI_CRAWLERS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  "Claude-SearchBot",
  "Claude-User",
  "ClaudeBot",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
];

async function loadPlaywright() {
  const preferred = process.env.PLAYWRIGHT_MODULE_PATH || "playwright-core";
  try {
    return await import(preferred);
  } catch {
    return await import(pathToFileURL(FALLBACK_PLAYWRIGHT).href);
  }
}

function headingCountOutsideFences(markdown) {
  let inFence = false;
  let count = 0;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence && /^# /.test(line)) {
      count += 1;
    }
  }
  return count;
}

async function fetchChecked(page, origin, relPath, mimeRe) {
  const res = await page.request.get(origin + relPath);
  assert.equal(res.status(), 200, `${relPath} returned HTTP ${res.status()}`);
  assert.match(res.headers()["content-type"] ?? "", mimeRe, `${relPath} MIME mismatch`);
  return { headers: res.headers(), text: await res.text() };
}

async function checkDiscoveryEndpoints(page, origin) {
  const { text: robots } = await fetchChecked(page, origin, "/robots.txt", /^text\/plain/);
  assert.match(robots, /^User-agent: \*\r?\nAllow: \/$/m);
  assert.ok(robots.includes(`Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`));
  for (const bot of AI_CRAWLERS) {
    assert.ok(robots.includes(`User-agent: ${bot}`), `robots.txt missing ${bot}`);
  }

  const { text: xml } = await fetchChecked(page, origin, "/sitemap.xml", /xml/);
  const parsed = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, "application/xml");
    const urls = Array.from(doc.querySelectorAll("url"), (el) => ({
      loc: el.querySelector("loc")?.textContent ?? "",
      lastmod: el.querySelector("lastmod")?.textContent ?? "",
      alternates: Array.from(
        el.getElementsByTagNameNS("http://www.w3.org/1999/xhtml", "link"),
        (link) => ({
          hreflang: link.getAttribute("hreflang") ?? "",
          href: link.getAttribute("href") ?? "",
        }),
      ),
    }));
    return { parseErrors: doc.querySelectorAll("parsererror").length, urls };
  }, xml);
  assert.equal(parsed.parseErrors, 0, "sitemap.xml has XML parse errors");
  assert.equal(parsed.urls.length, 41, `expected 41 sitemap URLs, got ${parsed.urls.length}`);

  const expectedLocs = [
    ...LOCALES.flatMap((l) => PAGE_KINDS.map((p) => `${CANONICAL_ORIGIN}${l.prefix}${p.suffix}`)),
    `${CANONICAL_ORIGIN}/demo/`,
  ].sort();
  assert.deepEqual(parsed.urls.map((u) => u.loc).sort(), expectedLocs);
  for (const entry of parsed.urls) {
    assert.doesNotMatch(entry.loc, /\.(?:txt|json)$/i);
    assert.match(entry.lastmod, /^\d{4}-\d{2}-\d{2}/, `missing <lastmod> on ${entry.loc}`);
    if (entry.loc === `${CANONICAL_ORIGIN}/demo/`) {
      assert.ok(entry.alternates.some((a) => a.hreflang === "x-default" && a.href === entry.loc));
    } else {
      assert.equal(entry.alternates.length, 11, `expected 11 alternates on ${entry.loc}`);
    }
  }

  for (const [assetPath, mimeRe] of [
    ["/favicon.svg", /image\/svg\+xml/],
    ["/favicon.ico", /icon|octet-stream/],
    ["/apple-touch-icon.png", /image\/png/],
    ["/icon-192.png", /image\/png/],
    ["/icon-512.png", /image\/png/],
    ["/site.webmanifest", /manifest\+json|json/],
    ["/styles.css", /text\/css/],
    ["/assets/og-card.png", /image\/png/],
    ["/assets/icon.svg", /image\/svg\+xml/],
    ["/assets/demo.gif", /image\/gif/],
    ["/server.json", /application\/json/],
  ]) {
    await fetchChecked(page, origin, assetPath, mimeRe);
  }

  const catalogRes = await fetchChecked(page, origin, "/demo/catalog.json", /application\/json/);
  assert.match(catalogRes.headers["x-robots-tag"] ?? "", /noindex/i);
  assert.equal(catalogRes.headers["access-control-allow-origin"], "*");
  const catalog = JSON.parse(catalogRes.text);
  assert.equal(catalog.count, 4);
  for (const id of ["login-401", "room-dirty-data", "compose-inspector", "crash-forensics"]) {
    const s = catalog.scenarios.find((item) => item.id === id);
    assert.ok(s?.title?.en && s?.title?.zh && s?.summary?.en && s?.summary?.zh, `catalog ${id}`);
    assert.ok(s?.prompts?.en && s?.prompts?.zh && s?.mcpTools?.length > 0, `catalog ${id}`);
    assert.ok(s.url.endsWith(`/demo/#${id}`) && s.urlZh.includes(`#${id}`), `catalog url ${id}`);
  }

  const llms = await fetchChecked(page, origin, "/llms.txt", /^text\/plain/);
  const llmsFull = await fetchChecked(page, origin, "/llms-full.txt", /^text\/plain/);
  assert.equal(llms.headers["access-control-allow-origin"], "*");
  assert.equal(llmsFull.headers["access-control-allow-origin"], "*");
  assert.equal(headingCountOutsideFences(llms.text), 1, "llms.txt must have 1 H1");
  assert.equal(headingCountOutsideFences(llmsFull.text), 1, "llms-full.txt must have 1 H1");
  assert.ok(llmsFull.text.includes("## 中文概览"), "llms-full.txt missing ## 中文概览");
  for (const token of [
    `${CANONICAL_ORIGIN}/demo/`,
    `${CANONICAL_ORIGIN}/demo/catalog.json`,
    `${CANONICAL_ORIGIN}/zh/`,
    "#login-401",
    "#room-dirty-data",
    "#compose-inspector",
    "#crash-forensics",
  ]) {
    assert.ok(llms.text.includes(token), `llms.txt missing ${token}`);
    assert.ok(llmsFull.text.includes(token), `llms-full.txt missing ${token}`);
  }
}

function collectSchemasByType(schemas, targetType) {
  const flat = schemas.flatMap((s) => (Array.isArray(s["@graph"]) ? s["@graph"] : [s]));
  return flat.filter((item) => {
    const t = item?.["@type"];
    return Array.isArray(t) ? t.includes(targetType) : t === targetType;
  });
}

async function checkLocalizedPage(page, origin, locale, pageDef, enBaseline) {
  const relPath = `${locale.prefix}${pageDef.suffix}`;
  const res = await page.goto(origin + relPath, { waitUntil: "load" });
  assert.equal(res?.status(), 200, relPath);
  assert.doesNotMatch(res.headers()["x-robots-tag"] ?? "", /noindex/i, relPath);
  assert.equal(await page.locator("html").getAttribute("lang"), locale.htmlLang, relPath);
  assert.equal(await page.locator("h1").count(), 1, `${relPath} must have 1 <h1>`);
  assert.equal(await page.locator("meta[name=robots][content*=noindex]").count(), 0, relPath);
  assert.equal(
    await page.locator("link[rel=canonical]").getAttribute("href"),
    `${CANONICAL_ORIGIN}${relPath}`,
  );
  assert.equal(await page.locator("link[rel=describedby]").getAttribute("href"), "/llms.txt");
  assert.equal(
    await page.locator('link[rel=alternate][type="text/plain"][href="/llms-full.txt"]').count(),
    1,
  );
  const iconHrefs = await page
    .locator("link[rel=icon]")
    .evaluateAll((els) => els.map((el) => el.getAttribute("href") ?? ""));
  assert.ok(
    iconHrefs.length > 0 && iconHrefs.every((h) => h.startsWith("/") && !h.startsWith("data:")),
    `${relPath} icons must be root-absolute`,
  );

  for (const target of LOCALES) {
    for (const hl of target.hreflangs) {
      const actual = await page
        .locator(`link[rel=alternate][hreflang="${hl}"]`)
        .getAttribute("href");
      assert.equal(actual, `${CANONICAL_ORIGIN}${target.prefix}${pageDef.suffix}`, `${relPath}`);
    }
  }

  assert.equal(
    await page.locator('meta[property="og:locale"]').getAttribute("content"),
    locale.ogLocale,
  );
  const ogAlts = await page
    .locator('meta[property="og:locale:alternate"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute("content") ?? "").sort());
  const expectedAlts = LOCALES.filter((l) => l.id !== locale.id)
    .map((l) => l.ogLocale)
    .sort();
  assert.deepEqual(ogAlts, expectedAlts, `${relPath} og:locale:alternate mismatch`);
  for (const [prop, expected] of [
    ["og:image:type", "image/png"],
    ["og:image:width", "1280"],
    ["og:image:height", "640"],
  ]) {
    assert.equal(await page.locator(`meta[property="${prop}"]`).getAttribute("content"), expected);
  }
  const ogAlt = await page.locator('meta[property="og:image:alt"]').getAttribute("content");
  const twAlt = await page.locator('meta[name="twitter:image:alt"]').getAttribute("content");
  assert.ok(ogAlt && ogAlt === twAlt, `${relPath} og:image:alt must equal twitter:image:alt`);

  const imgMissingDims = await page
    .locator("img")
    .evaluateAll((imgs) =>
      imgs
        .filter((img) => !img.getAttribute("width") || !img.getAttribute("height"))
        .map((img) => img.getAttribute("src") ?? ""),
    );
  assert.deepEqual(imgMissingDims, [], `${relPath} <img> missing width/height`);

  const schemas = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((els) => els.map((el) => JSON.parse(el.textContent ?? "")));
  const allNodes = schemas.flatMap((s) => (Array.isArray(s["@graph"]) ? s["@graph"] : [s]));
  assert.ok(
    allNodes.some(
      (n) => typeof n["@id"] === "string" && n["@id"].startsWith(`${CANONICAL_ORIGIN}/`),
    ),
    `${relPath} JSON-LD missing @id`,
  );

  const faqSchemas = collectSchemasByType(schemas, "FAQPage");
  const visibleFaqCount = await page.locator(".faq-item").count();
  if (pageDef.kind === "overview" || pageDef.kind === "alternatives") {
    assert.equal(faqSchemas.length, 1, `${relPath} missing FAQPage`);
    assert.equal(faqSchemas[0].mainEntity.length, visibleFaqCount, `${relPath} FAQ count mismatch`);
    if (pageDef.kind === "overview") {
      assert.ok(visibleFaqCount >= 5, `${relPath} expected >= 5 FAQs`);
    }
  }

  if (pageDef.kind === "overview") {
    const appNode =
      collectSchemasByType(schemas, "WebApplication")[0] ??
      collectSchemasByType(schemas, "SoftwareApplication")[0];
    assert.ok(appNode, `${relPath} missing WebApplication JSON-LD`);
    const caption = appNode.image?.caption ?? appNode.screenshot?.caption ?? "";
    assert.equal(caption, ogAlt, `${relPath} ImageObject.caption must match og:image:alt`);
    const kw = String(appNode.keywords ?? "");
    const fl = JSON.stringify(appNode.featureList ?? []);
    if (locale.id === "en") {
      Object.assign(enBaseline, { kw, fl, caption });
    } else {
      assert.notEqual(kw, enBaseline.kw, `${relPath} English keywords`);
      assert.notEqual(fl, enBaseline.fl, `${relPath} English featureList`);
      assert.notEqual(caption, enBaseline.caption, `${relPath} English caption`);
      if (locale.id === "zh-CN") {
        assert.match(kw, /[\u4e00-\u9fff]/, "/zh/ keywords need Chinese");
        assert.ok(
          Array.isArray(appNode.featureList) &&
            appNode.featureList.every((item) => /[\u4e00-\u9fff]/.test(String(item))),
          "/zh/ featureList has English-only item",
        );
      }
    }
  }

  for (const vp of [
    { width: 1366, height: 860 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(vp);
    const dims = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(
      dims.scrollWidth <= dims.innerWidth,
      `${relPath} overflow at ${vp.width}px (${dims.scrollWidth} > ${dims.innerWidth})`,
    );
  }
  return ogAlt;
}

async function main() {
  checkHeadersFile(HEADERS_FILE);
  const remoteOrigin = process.env.SITE_ORIGIN?.replace(/\/+$/, "");
  const local = remoteOrigin ? null : await startLocalSiteServer(SITE_OUT, HEADERS_FILE);
  const origin = remoteOrigin || local.origin;

  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || DEFAULT_CHROME,
    headless: true,
  });

  try {
    const staticPage = await browser.newPage({ javaScriptEnabled: false });
    try {
      await checkDiscoveryEndpoints(staticPage, origin);
      const enBaseline = {};
      for (const locale of LOCALES) {
        const seenAlts = new Set();
        for (const pageDef of PAGE_KINDS) {
          seenAlts.add(await checkLocalizedPage(staticPage, origin, locale, pageDef, enBaseline));
        }
        assert.equal(seenAlts.size, PAGE_KINDS.length, `${locale.id} og:image:alt not distinct`);
      }

      const missing = await staticPage.request.get(`${origin}/unknown-discovery-page/`);
      assert.equal(missing.status(), 404, "unknown URL must return 404");
      const missingBody = await missing.text();
      assert.ok(
        /noindex/i.test(missing.headers()["x-robots-tag"] ?? "") ||
          /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(missingBody),
        "404 must declare noindex via header or meta robots",
      );
      const fourOhFourPage = await staticPage.request.get(`${origin}/404.html`, {
        maxRedirects: 0,
      });
      assert.match(
        fourOhFourPage.headers()["x-robots-tag"] ?? "",
        /noindex/i,
        "/404.html must carry X-Robots-Tag: noindex",
      );
    } finally {
      await staticPage.close();
    }

    await testInteractiveLanding(browser, origin);
    await testInteractiveDemo(browser, origin, CANONICAL_ORIGIN);
    console.log(
      `OK: verified discovery, _headers, robots.txt, sitemap.xml (41 URLs), 40 Astro+React localized pages (375px & 1366px + hydration), /demo/ E2E (4 scenarios, 7 panels, 0 errors), and 404 against ${origin}.`,
    );
  } finally {
    await browser.close();
    if (local) {
      await new Promise((resolve) => local.server.close(resolve));
    }
  }
}

main().catch((error) => {
  console.error(`Discovery test failed: ${error instanceof Error ? error.stack : String(error)}`);
  process.exit(1);
});
