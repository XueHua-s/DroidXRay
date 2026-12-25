import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const MIME_BY_EXT = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
};

function parseHeadersRules(raw) {
  const rules = [];
  let current = null;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) {
      continue;
    }
    if (!/^\s/.test(line)) {
      current = { pattern: line.trim(), headers: [] };
      rules.push(current);
      continue;
    }
    const colon = line.indexOf(":");
    if (current && colon > 0) {
      current.headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
    }
  }
  return rules;
}

function matchesHeaderPattern(pattern, pathname) {
  if (pattern === "/*") {
    return true;
  }
  if (pattern.endsWith("/*")) {
    return pathname.startsWith(pattern.slice(0, -1));
  }
  return pathname === pattern;
}

function headerBlock(rawHeaders, route) {
  const block = rawHeaders.split(/\r?\n\r?\n+/).find((b) => b.split(/\r?\n/)[0]?.trim() === route);
  assert.ok(block, `missing _headers block for ${route}`);
  return block;
}

export function checkHeadersFile(headersFile) {
  const raw = fs.readFileSync(headersFile, "utf8");
  const root = headerBlock(raw, "/*");
  for (const re of [
    /Strict-Transport-Security:/,
    /X-Content-Type-Options:\s*nosniff/,
    /Referrer-Policy:/,
    /X-Frame-Options:\s*DENY/,
    /Permissions-Policy:/,
    /Content-Security-Policy:/,
  ]) {
    assert.match(root, re, `/* missing ${re}`);
  }
  for (const route of ["/llms.txt", "/llms-full.txt"]) {
    const block = headerBlock(raw, route);
    assert.match(block, /Content-Type:\s*text\/plain;\s*charset=utf-8/);
    assert.match(block, /Access-Control-Allow-Origin:\s*\*/);
  }
  const catalogBlock = headerBlock(raw, "/demo/catalog.json");
  assert.match(catalogBlock, /X-Robots-Tag:\s*noindex/);
  assert.match(catalogBlock, /Access-Control-Allow-Origin:\s*\*/);
  assert.match(headerBlock(raw, "/404.html"), /X-Robots-Tag:\s*noindex/);
  for (const route of [
    "/favicon.svg",
    "/favicon.ico",
    "/apple-touch-icon.png",
    "/icon-192.png",
    "/icon-512.png",
    "/assets/*",
    "/styles.css",
  ]) {
    assert.match(headerBlock(raw, route), /Cache-Control:\s*public,\s*max-age=/);
  }
  assert.match(
    headerBlock(raw, "/_astro/*"),
    /Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/,
  );
}

export function startLocalSiteServer(siteOut, headersFile) {
  const rules = parseHeadersRules(fs.readFileSync(headersFile, "utf8"));
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(reqUrl.pathname);
    let filePath = path.join(siteOut, pathname.replace(/^\/+/, ""));
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }

    let status = 200;
    let headerRoute = pathname;
    const missing =
      !filePath.startsWith(siteOut) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile();
    if (missing) {
      status = 404;
      filePath = path.join(siteOut, "404.html");
      headerRoute = "/404.html";
    }

    const ext = path.extname(filePath).toLowerCase();
    const outHeaders = { "Content-Type": MIME_BY_EXT[ext] ?? "application/octet-stream" };
    for (const rule of rules) {
      if (matchesHeaderPattern(rule.pattern, headerRoute)) {
        for (const [k, v] of rule.headers) {
          outHeaders[k] = v;
        }
      }
    }
    res.writeHead(status, outHeaders);
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      assert.ok(addr && typeof addr === "object");
      resolve({ server, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function checkDemoStaticSeo(browser, origin, canonicalOrigin) {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    const res = await page.goto(`${origin}/demo/`, { waitUntil: "domcontentloaded" });
    assert.equal(res?.status(), 200, "/demo/ must return HTTP 200");
    assert.equal(await page.locator("h1").count(), 1, "/demo/ must have exactly 1 <h1>");
    assert.equal(
      await page.locator("link[rel=canonical]").getAttribute("href"),
      `${canonicalOrigin}/demo/`,
    );
    assert.equal(await page.locator("link[rel=describedby]").getAttribute("href"), "/llms.txt");
    assert.equal(
      await page.locator('link[rel=alternate][type="text/plain"][href="/llms-full.txt"]').count(),
      1,
    );
    const icons = await page
      .locator("link[rel=icon]")
      .evaluateAll((els) => els.map((el) => el.getAttribute("href") ?? ""));
    assert.ok(
      icons.length > 0 && icons.every((h) => h.startsWith("/") && !h.startsWith("data:")),
      "/demo/ icons must be root-absolute without data:",
    );
    const ogAlt = await page.locator('meta[property="og:image:alt"]').getAttribute("content");
    const twAlt = await page.locator('meta[name="twitter:image:alt"]').getAttribute("content");
    assert.ok(ogAlt && ogAlt === twAlt, "/demo/ og:image:alt must match twitter:image:alt");
    assert.equal(
      await page.locator('meta[property="og:image:type"]').getAttribute("content"),
      "image/png",
    );
    assert.equal(
      await page.locator('meta[property="og:image:width"]').getAttribute("content"),
      "1280",
    );
    assert.equal(
      await page.locator('meta[property="og:image:height"]').getAttribute("content"),
      "640",
    );
    const schemas = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) => els.map((el) => JSON.parse(el.textContent ?? "")));
    assert.ok(schemas.length >= 1, "/demo/ missing JSON-LD");
  } finally {
    await page.close();
  }
}

async function waitForPanelActive(page, shortcut) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.keyboard.press(shortcut);
  await page.waitForTimeout(250);
}

async function assertZeroOverflow(page, label) {
  for (const vp of [
    { width: 1366, height: 860 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(150);
    const dims = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(
      dims.scrollWidth <= dims.innerWidth,
      `/demo/ (${label}) overflow at ${vp.width}px (${dims.scrollWidth} > ${dims.innerWidth})`,
    );
  }
  await page.setViewportSize({ width: 1366, height: 860 });
}

export async function testInteractiveDemo(browser, origin, canonicalOrigin) {
  await checkDemoStaticSeo(browser, origin, canonicalOrigin);

  const context = await browser.newContext({
    viewport: { width: 1366, height: 860 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });

  try {
    await page.goto(`${origin}/demo/?lang=zh-CN#login-401`, { waitUntil: "networkidle" });
    await page.waitForSelector(".dm-app header .dm-badge-success", { timeout: 8000 });

    const storedLocale = await page.evaluate(() => localStorage.getItem("droidxray.locale"));
    assert.equal(storedLocale, "zh-CN", "droidxray.locale should sync from ?lang=zh-CN");
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    assert.equal(await page.locator("h1").count(), 1, "/demo/ must keep single <h1>");

    // Verify Network panel (loaded via #login-401) + open request detail + inspect/create mock
    await page.waitForSelector("main table tbody tr", { timeout: 5000 });
    await page.locator("main table tbody tr").first().click();
    await page.waitForTimeout(200);
    const mockTabBtn = page.locator("main .dm-segmented button").nth(1);
    await mockTabBtn.click();
    await page.waitForTimeout(250);
    const newMockBtn = page.locator("main button.dm-btn-primary").first();
    if ((await newMockBtn.count()) > 0 && (await newMockBtn.isVisible())) {
      await newMockBtn.click();
      await page.waitForTimeout(200);
      const submitBtn = page
        .locator('main button[type="submit"], [role="dialog"] button.dm-btn-primary')
        .first();
      if ((await submitBtn.count()) > 0 && (await submitBtn.isVisible())) {
        await submitBtn.click();
        await page.waitForTimeout(300);
      }
    }

    // Visit Overview (1)
    await waitForPanelActive(page, "1");
    await page.waitForFunction(
      () => (document.body.textContent ?? "").includes("com.acme.shop.debug"),
      undefined,
      { timeout: 5000 },
    );

    // Scenario #room-dirty-data -> SQLite panel (3)
    await page.evaluate(() => {
      window.location.hash = "#room-dirty-data";
    });
    await page.waitForTimeout(350);
    await waitForPanelActive(page, "3");
    await page.waitForFunction(
      () => (document.body.textContent ?? "").includes("shop_room.db"),
      undefined,
      { timeout: 5000 },
    );
    const tableBtn = page.locator("main button", { hasText: "checkout_orders" }).first();
    if ((await tableBtn.count()) > 0) {
      await tableBtn.click();
      await page.waitForTimeout(300);
    }

    // Visit KV Store (4)
    await waitForPanelActive(page, "4");
    await page.waitForFunction(
      () => {
        const text = document.body.textContent ?? "";
        return text.includes("auth_prefs") || text.includes("mmkv.default");
      },
      undefined,
      { timeout: 5000 },
    );
    const mmkvTab = page.locator("main .dm-segmented button", { hasText: /MMKV/i }).first();
    if ((await mmkvTab.count()) > 0) {
      await mmkvTab.click();
      await page.waitForTimeout(300);
    }

    // Visit Sandbox Files (5) & open first text file
    await waitForPanelActive(page, "5");
    await page.waitForSelector("main table tbody tr", { timeout: 5000 });
    const fileRows = page.locator("main table tbody tr");
    const rowCount = await fileRows.count();
    for (let i = 0; i < Math.min(rowCount, 5); i += 1) {
      const row = fileRows.nth(i);
      const text = (await row.textContent()) ?? "";
      if (/\.(json|log|txt|xml|cfg)/i.test(text)) {
        await row.click();
        await page.waitForTimeout(250);
        break;
      }
    }

    // Scenario #compose-inspector -> UI Inspector panel (6) + verify live screenshot Blob
    await page.evaluate(() => {
      window.location.hash = "#compose-inspector";
    });
    await page.waitForTimeout(350);
    await waitForPanelActive(page, "6");
    await page.waitForSelector('main svg image[href^="blob:"]', { timeout: 8000 });
    const shotDims = await page.evaluate(async () => {
      const href = document.querySelector('main svg image[href^="blob:"]')?.getAttribute("href");
      if (!href) {
        return { width: 0, height: 0 };
      }
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => resolve({ width: 0, height: 0 });
        img.src = href;
      });
    });
    assert.ok(
      shotDims.width > 0 && shotDims.height > 0,
      `UI Inspector screenshot Blob failed to decode (${shotDims.width}x${shotDims.height})`,
    );
    await page.waitForFunction(
      () => (document.body.textContent ?? "").includes("btn_pay_now"),
      undefined,
      { timeout: 5000 },
    );

    // Scenario #crash-forensics -> Logs panel (7) + verify crash snapshot
    await page.evaluate(() => {
      window.location.hash = "#crash-forensics";
    });
    await page.waitForTimeout(350);
    await waitForPanelActive(page, "7");
    await page.waitForFunction(
      () => (document.body.textContent ?? "").includes("IllegalStateException"),
      undefined,
      { timeout: 5000 },
    );

    // Click Copy AI Prompt button in sandbox bar and verify copied feedback
    const copyPromptBtn = page.locator("#dx-sb-copy-prompt");
    assert.equal(await copyPromptBtn.count(), 1, "Sandbox bar missing #dx-sb-copy-prompt button");
    await copyPromptBtn.click();
    await page.waitForFunction(
      () => (document.getElementById("dx-sb-copy-prompt")?.textContent ?? "").includes("\u2713"),
      undefined,
      { timeout: 3000 },
    );

    // Verify 30s Install modal opens and closes cleanly
    await page.locator("#dx-sb-open-install").click();
    await page.waitForSelector("#dx-install-dialog[open]", { timeout: 3000 });
    await page.locator("#dx-dlg-close").click();
    await page.waitForTimeout(150);

    await assertZeroOverflow(page, "crash-forensics");

    assert.deepEqual(pageErrors, [], `Uncaught page errors in /demo/: ${pageErrors.join("; ")}`);
    assert.deepEqual(consoleErrors, [], `Console errors in /demo/: ${consoleErrors.join("; ")}`);
  } finally {
    await context.close();
  }
}

export async function testInteractiveLanding(browser, origin) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 860 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });

  try {
    await page.goto(`${origin}/`, { waitUntil: "networkidle" });
    await page.waitForSelector("astro-island:not([ssr])", { timeout: 8000 });
    assert.ok(
      (await page.locator("astro-island").count()) >= 3,
      "Expected hydrated Astro+React islands on /",
    );

    // Test Quick Install React dialog + React CodeBlock copy feedback
    await page.locator("[data-open-install]").first().click();
    await page.waitForSelector("#quick-install-dialog[open]", { timeout: 4000 });
    const dialogCopy = page.locator("#quick-install-dialog .copy-btn").first();
    await dialogCopy.click();
    await page.waitForSelector('#quick-install-dialog .copy-btn[data-copied="true"]', {
      timeout: 3000,
    });
    await page.locator("#quick-install-dialog [data-close-install]").click();
    await page.waitForSelector("#quick-install-dialog:not([open])", {
      state: "attached",
      timeout: 3000,
    });

    // Test React language switcher navigation & localStorage sync to /zh/
    await Promise.all([
      page.waitForURL("**/zh/", { timeout: 8000 }),
      page.locator(".lang-select").selectOption("/zh/"),
    ]);
    await page.waitForSelector("astro-island:not([ssr])", { timeout: 8000 });
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    const syncedLocale = await page.evaluate(() => localStorage.getItem("droidxray.locale"));
    assert.equal(syncedLocale, "zh-CN", "Language switcher must sync droidxray.locale");

    assert.deepEqual(pageErrors, [], `Uncaught landing page errors: ${pageErrors.join("; ")}`);
    assert.deepEqual(consoleErrors, [], `Landing console errors: ${consoleErrors.join("; ")}`);
  } finally {
    await context.close();
  }
}
