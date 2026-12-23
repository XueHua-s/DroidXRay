#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE_SRC = path.join(ROOT, "site");
const OUT_DIR = path.join(ROOT, "_site");

const REQUIRED_FILES = [
  "index.html",
  "alternatives/index.html",
  "guides/ai-agents/index.html",
  "guides/cross-platform/index.html",
  "benchmarks/index.html",
  "styles.css",
  "_headers",
  "llms.txt",
  "llms-full.txt",
  "server.json",
  "robots.txt",
  "sitemap.xml",
  "assets/demo.gif",
  "assets/icon.svg",
  "assets/og-card.png",
];

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SKIP_PROTOCOLS = [
  "http://",
  "https://",
  "mailto:",
  "tel:",
  "#",
  "data:",
  "javascript:",
  "//",
];

function assembleSite() {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT_DIR, "assets"), { recursive: true });
  fs.cpSync(SITE_SRC, OUT_DIR, { recursive: true });

  for (const rootFile of ["llms.txt", "llms-full.txt", "server.json"]) {
    fs.copyFileSync(path.join(ROOT, rootFile), path.join(OUT_DIR, rootFile));
  }
  for (const asset of ["icon.svg", "demo.gif"]) {
    fs.copyFileSync(path.join(ROOT, "docs", "assets", asset), path.join(OUT_DIR, "assets", asset));
  }
}

function collectHtmlFiles(dir, result = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectHtmlFiles(fullPath, result);
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      result.push(fullPath);
    }
  }
  return result.sort();
}

function validateRequiredFiles() {
  const missing = [];
  for (const rel of REQUIRED_FILES) {
    const full = path.join(OUT_DIR, rel);
    if (!fs.existsSync(full)) {
      missing.push(rel);
      continue;
    }
    const stat = fs.statSync(full);
    if (!stat.isFile() || stat.size === 0) {
      missing.push(rel);
    }
  }
  if (missing.length > 0) {
    throw new Error(`Missing or empty required _site files: ${missing.join(", ")}`);
  }
}

function validateOgCard() {
  const buf = fs.readFileSync(path.join(OUT_DIR, "assets", "og-card.png"));
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_MAGIC)) {
    throw new Error("assets/og-card.png is not a valid PNG file");
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width !== 1280 || height !== 640) {
    throw new Error(`assets/og-card.png dimensions must be 1280x640, got ${width}x${height}`);
  }
}

function validateServerJson() {
  const raw = fs.readFileSync(path.join(OUT_DIR, "server.json"), "utf8");
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("server.json must be a JSON object");
  }
  if (typeof parsed.name !== "string" || !parsed.name) {
    throw new Error("server.json is missing a non-empty name field");
  }
  if (typeof parsed.version !== "string" || !parsed.version) {
    throw new Error("server.json is missing a non-empty version field");
  }
}

function validateJsonLd(pagePath, html) {
  const relPage = path.relative(OUT_DIR, pagePath);
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let count = 0;

  for (const match of html.matchAll(scriptRe)) {
    const attrs = match[1] ?? "";
    if (!/\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')/i.test(attrs)) {
      continue;
    }
    count += 1;
    const raw = (match[2] ?? "").trim();
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Invalid JSON-LD block #${count} in ${relPage}: ${msg}`);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !("@context" in parsed)) {
      throw new Error(`JSON-LD block #${count} in ${relPage} must be an object with @context`);
    }
  }

  if (count === 0) {
    throw new Error(`No JSON-LD script blocks found in ${relPage}`);
  }
  return count;
}

function validateLocalLinks(pagePath, html) {
  const relPage = path.relative(OUT_DIR, pagePath);
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");

  const tagRe = /<[a-zA-Z][a-zA-Z0-9:-]*\b([^>]*)>/g;
  const attrRe = /\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let checked = 0;

  for (const tagMatch of stripped.matchAll(tagRe)) {
    const attrs = tagMatch[1] ?? "";
    for (const attrMatch of attrs.matchAll(attrRe)) {
      const ref = (attrMatch[1] ?? attrMatch[2] ?? "").trim();
      if (!ref || SKIP_PROTOCOLS.some((prefix) => ref.startsWith(prefix))) {
        continue;
      }
      const cleanPath = ref.split(/[?#]/, 1)[0];
      if (!cleanPath) {
        continue;
      }
      const decoded = decodeURIComponent(cleanPath);
      const resolved = decoded.startsWith("/")
        ? path.resolve(OUT_DIR, decoded.slice(1))
        : path.resolve(path.dirname(pagePath), decoded);

      if (resolved !== OUT_DIR && !resolved.startsWith(`${OUT_DIR}${path.sep}`)) {
        throw new Error(`Local link escapes _site root in ${relPage}: ${ref}`);
      }

      let target = resolved;
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
        target = path.join(target, "index.html");
      }
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        throw new Error(`Broken local link in ${relPage}: ${ref} -> ${target}`);
      }
      checked += 1;
    }
  }
  return checked;
}

function main() {
  assembleSite();
  validateRequiredFiles();
  validateOgCard();
  validateServerJson();

  const htmlFiles = collectHtmlFiles(OUT_DIR);
  if (htmlFiles.length < 5) {
    throw new Error(`Expected at least 5 HTML pages in _site/, found ${htmlFiles.length}`);
  }

  let totalJsonLd = 0;
  let totalLinks = 0;
  for (const pagePath of htmlFiles) {
    const html = fs.readFileSync(pagePath, "utf8");
    totalJsonLd += validateJsonLd(pagePath, html);
    totalLinks += validateLocalLinks(pagePath, html);
  }

  console.log(
    `OK: built _site/ and validated ${htmlFiles.length} HTML pages, ${totalJsonLd} JSON-LD blocks, ${totalLinks} local links, og-card.png (1280x640), server.json, and _headers.`,
  );
}

try {
  main();
} catch (error) {
  console.error(`Site build failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
