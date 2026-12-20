import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const MAX_GZIP_BYTES = 184_320;
const distDir = resolve(import.meta.dirname, "../dist");
const htmlPath = resolve(distDir, "index.html");
const gzPath = resolve(distDir, "index.html.gz");

function fail(message) {
  console.error(`verify-bundle FAILED: ${message}`);
  process.exit(1);
}

if (!existsSync(htmlPath)) {
  fail(`Missing ${htmlPath}. Run build first.`);
}
if (!existsSync(gzPath)) {
  fail(`Missing ${gzPath}. Run build first.`);
}

const htmlBuf = readFileSync(htmlPath);
const gzBuf = readFileSync(gzPath);

if (gzBuf.byteLength === 0) {
  fail("index.html.gz is empty.");
}
if (gzBuf.byteLength > MAX_GZIP_BYTES) {
  fail(`index.html.gz is ${gzBuf.byteLength} bytes, exceeding hard cap ${MAX_GZIP_BYTES} bytes.`);
}

const inflated = gunzipSync(gzBuf);
if (!inflated.equals(htmlBuf)) {
  fail("index.html.gz does not match index.html after decompression.");
}

const html = htmlBuf.toString("utf8");

// Ensure no external <script src=...> or <link href=...> references remain.
const externalScriptPattern = /<script\b[^>]*\bsrc\s*=/i;
if (externalScriptPattern.test(html)) {
  fail("dist/index.html contains an external <script src=...> tag; must be single-file.");
}

const externalLinkPattern = /<link\b[^>]*\bhref\s*=\s*["'](?!data:)/i;
if (externalLinkPattern.test(html)) {
  fail("dist/index.html contains an external <link href=...> tag; must be single-file.");
}

const pct = ((gzBuf.byteLength / MAX_GZIP_BYTES) * 100).toFixed(1);
console.log(
  `verify-bundle OK: index.html=${htmlBuf.byteLength} B, index.html.gz=${gzBuf.byteLength} B (${pct}% of ${MAX_GZIP_BYTES} B cap)`,
);
