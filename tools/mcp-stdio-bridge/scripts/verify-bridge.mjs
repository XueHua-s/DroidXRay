import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const pkgRoot = resolve(import.meta.dirname, "..");
const pkgJsonPath = resolve(pkgRoot, "package.json");
const distPath = resolve(pkgRoot, "dist/droidxray-bridge.mjs");

function fail(message) {
  console.error(`verify-bridge FAILED: ${message}`);
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
  fail(
    `package.json must have zero runtime dependencies, found: ${Object.keys(pkg.dependencies).join(", ")}`,
  );
}

if (!existsSync(distPath)) {
  fail(`Missing built bridge at ${distPath}`);
}

const mode = statSync(distPath).mode;
if ((mode & 0o111) === 0) {
  fail(`${distPath} is not marked executable`);
}

const source = readFileSync(distPath, "utf8");
const firstLine = source.split(/\r?\n/, 1)[0];
if (firstLine !== "#!/usr/bin/env node") {
  fail(`First line must be "#!/usr/bin/env node", got: ${JSON.stringify(firstLine)}`);
}

if (/\brequire\s*\(/.test(source)) {
  fail("Bridge output must not contain CommonJS require() calls");
}

const importSpecifiers = new Set();
const staticImportRe = /\b(?:import|export)\b[^"']*?\bfrom\s*["']([^"']+)["']/g;
const sideEffectImportRe = /\bimport\s*["']([^"']+)["']/g;
const dynamicImportRe = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;

for (const re of [staticImportRe, sideEffectImportRe, dynamicImportRe]) {
  for (const match of source.matchAll(re)) {
    if (match[1]) {
      importSpecifiers.add(match[1]);
    }
  }
}

const invalidImports = [...importSpecifiers].filter((spec) => !spec.startsWith("node:"));
if (invalidImports.length > 0) {
  fail(`Bridge imports non-builtin modules: ${invalidImports.join(", ")}`);
}

const helpOutput = execFileSync(process.execPath, [distPath, "--help"], {
  encoding: "utf8",
});
for (const flag of ["--url", "--token", "--no-adb", "--serial", "--retry-window-ms", "--adb-bin"]) {
  if (!helpOutput.includes("droidxray-bridge") || !helpOutput.includes(flag)) {
    fail(`Unexpected --help output (missing ${flag}):\n${helpOutput}`);
  }
}

console.log(
  `verify-bridge OK: ${Buffer.byteLength(source, "utf8")} B, imports=[${[...importSpecifiers].join(", ")}], --help passed`,
);
