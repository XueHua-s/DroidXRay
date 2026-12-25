#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEMVER_RE = /^[0-9]+\.[0-9]+\.[0-9]+(?:-(?:alpha|beta|rc)(?:\.[0-9]+)?)?$/;

const FILES = {
  gradleProps: "gradle.properties",
  bridgePkg: "tools/mcp-stdio-bridge/package.json",
  bridgeConfig: "tools/mcp-stdio-bridge/src/config.ts",
  webPkg: "web-console/package.json",
  serverJson: "server.json",
  pluginJson: ".claude-plugin/plugin.json",
  marketplaceJson: ".claude-plugin/marketplace.json",
  mcpEngineKt: "droidxray/src/main/kotlin/io/droidxray/internal/mcp/McpJsonRpcEngine.kt",
  mcpConfigKt: "droidxray/src/main/kotlin/io/droidxray/internal/server/McpServerConfig.kt",
  mavenPluginKt:
    "build-logic/convention/src/main/kotlin/io/droidxray/buildlogic/DroidXRayMavenPublishPlugin.kt",
  skillMd: "skills/droidxray-debug/SKILL.md",
  changelog: "CHANGELOG.md",
};

// Docs, GEO, site, and issue-template files kept in lockstep (excludes SECURITY.md & releasing.md).
const SITE_CONTENT_LOCALES = ["en", "zh-cn", "zh-tw", "ja", "ko", "es", "fr", "de"];
const LOCKSTEP_DOC_FILES = [
  "skills/droidxray-debug/references/tool-cheatsheet.md",
  "tools/mcp-stdio-bridge/README.md",
  "context7.json",
  "README.md",
  "README.zh-CN.md",
  "llms.txt",
  "llms-full.txt",
  "docs/benchmarks.md",
  "docs/cross-platform.md",
  "docs/cross-platform.zh-CN.md",
  "scripts/site/locales-config.mjs",
  "scripts/site/demo-catalog.mjs",
  "scripts/site/shared-snippets.mjs",
  ...SITE_CONTENT_LOCALES.flatMap((loc) => [
    `scripts/site/content/${loc}/home.mjs`,
    `scripts/site/content/${loc}/compare-agents.mjs`,
    `scripts/site/content/${loc}/platform-bench.mjs`,
  ]),
  "site/index.html",
  "site/alternatives/index.html",
  "site/benchmarks/index.html",
  "site/guides/ai-agents/index.html",
  "site/guides/cross-platform/index.html",
  ".github/ISSUE_TEMPLATE/bug_report.yml",
];

const absPath = (rel) => path.join(ROOT, rel);
const readText = (rel) => fs.readFileSync(absPath(rel), "utf8");
const escapeRe = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function readGradleProp(content, key) {
  const m = content.match(new RegExp(`^${escapeRe(key)}=(.*)$`, "m"));
  return m ? m[1].trim() : "";
}

function replaceExact(content, regex, replacement, expectedCount, label) {
  const gFlags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  const count = [...content.matchAll(new RegExp(regex.source, gFlags))].length;
  if (count !== expectedCount) {
    throw new Error(`Expected ${expectedCount} match(es) for ${label}, found ${count}`);
  }
  return content.replace(regex, replacement);
}

function validateParity(overrides = new Map()) {
  const errors = [];
  const get = (rel) => overrides.get(rel) ?? readText(rel);
  const gradle = get(FILES.gradleProps);
  const expected = readGradleProp(gradle, "VERSION_NAME");
  const groupId = readGradleProp(gradle, "POM_GROUP_ID") || "io.github.xuehua-s";

  if (!expected) {
    return {
      expected,
      groupId,
      mcpName: "",
      errors: [`${FILES.gradleProps}: missing VERSION_NAME`],
    };
  }
  if (!SEMVER_RE.test(expected)) {
    errors.push(`${FILES.gradleProps}: invalid SemVer VERSION_NAME="${expected}"`);
  }

  const expectEq = (label, actual, target = expected) => {
    if (actual !== target) {
      errors.push(`${label}: expected "${target}", found "${actual ?? "<missing>"}"`);
    }
  };

  const bridgePkg = JSON.parse(get(FILES.bridgePkg));
  const webPkg = JSON.parse(get(FILES.webPkg));
  const serverJson = JSON.parse(get(FILES.serverJson));
  const pluginJson = JSON.parse(get(FILES.pluginJson));
  const marketplaceJson = JSON.parse(get(FILES.marketplaceJson));
  const artifacts =
    serverJson._meta?.["io.modelcontextprotocol.registry/publisher-provided"]?.androidArtifacts;

  expectEq(`${FILES.bridgePkg} (.version)`, bridgePkg.version);
  expectEq(`${FILES.webPkg} (.version)`, webPkg.version);
  expectEq(`${FILES.serverJson} (.version)`, serverJson.version);
  expectEq(`${FILES.serverJson} (.packages[0].version)`, serverJson.packages?.[0]?.version);
  expectEq(
    `${FILES.serverJson} (androidArtifacts.debug)`,
    artifacts?.debug,
    `${groupId}:droidxray:${expected}`,
  );
  expectEq(
    `${FILES.serverJson} (androidArtifacts.releaseNoop)`,
    artifacts?.releaseNoop,
    `${groupId}:droidxray-noop:${expected}`,
  );
  expectEq(`${FILES.pluginJson} (.version)`, pluginJson.version);
  expectEq(`${FILES.marketplaceJson} (.metadata.version)`, marketplaceJson.metadata?.version);
  expectEq(`${FILES.marketplaceJson} (.plugins[0].version)`, marketplaceJson.plugins?.[0]?.version);

  if (!bridgePkg.mcpName || !serverJson.name || bridgePkg.mcpName !== serverJson.name) {
    errors.push(
      `MCP name mismatch: ${FILES.bridgePkg}:mcpName="${bridgePkg.mcpName ?? ""}" vs ${FILES.serverJson}:name="${serverJson.name ?? ""}"`,
    );
  }
  if (typeof serverJson.description === "string" && serverJson.description.length > 100) {
    errors.push(
      `${FILES.serverJson}: description (${serverJson.description.length} chars) exceeds 100-char limit`,
    );
  }

  const regexChecks = [
    [FILES.bridgeConfig, /export const BRIDGE_VERSION\s*=\s*"([^"]+)"/, "BRIDGE_VERSION"],
    [
      FILES.mcpEngineKt,
      /const val DEFAULT_SERVER_VERSION:\s*String\s*=\s*"([^"]+)"/,
      "DEFAULT_SERVER_VERSION",
    ],
    [
      FILES.mcpConfigKt,
      /const val DEFAULT_SERVER_VERSION:\s*String\s*=\s*"([^"]+)"/,
      "DEFAULT_SERVER_VERSION",
    ],
    [FILES.mavenPluginKt, /const val DEFAULT_VERSION:\s*String\s*=\s*"([^"]+)"/, "DEFAULT_VERSION"],
    [FILES.skillMd, /^ {2}version:\s*"([^"]+)"$/m, "metadata.version"],
    [FILES.skillMd, new RegExp(`${escapeRe(groupId)}:droidxray:([^\\s)]+)`), "compatibility coord"],
  ];
  for (const [file, regex, label] of regexChecks) {
    expectEq(`${file} (${label})`, get(file).match(regex)?.[1]);
  }

  return { expected, groupId, mcpName: serverJson.name ?? "", errors };
}

function updateChangelog(content, oldVersion, newVersion, repoUrl, releaseDate) {
  const base = repoUrl.replace(/\/+$/, "");
  const headerRe = new RegExp(`^##\\s+\\[?v?${escapeRe(newVersion)}\\]?(?:\\s+[-—–].*|\\s*)$`, "m");
  let next = content;
  let emptyNewSection = false;

  if (!headerRe.test(next)) {
    const m = /^## \[Unreleased\]\r?\n/m.exec(next);
    if (!m) {
      throw new Error(`${FILES.changelog}: missing "## [Unreleased]" heading`);
    }
    const pos = m.index + m[0].length;
    const rest = next.slice(pos);
    const nextIdx = rest.search(/^## \[/m);
    const body = (nextIdx === -1 ? rest : rest.slice(0, nextIdx)).trim();
    const tail = nextIdx === -1 ? "" : rest.slice(nextIdx);
    emptyNewSection = body.length === 0;
    const block = emptyNewSection
      ? `\n## [${newVersion}] - ${releaseDate}\n\n`
      : `\n## [${newVersion}] - ${releaseDate}\n\n${body}\n\n`;
    next = `${next.slice(0, pos)}${block}${tail}`;
  }

  const unreleasedLinkRe = new RegExp(
    `^\\[Unreleased\\]:\\s+${escapeRe(base)}/compare/v${escapeRe(oldVersion)}\\.\\.\\.HEAD$`,
    "m",
  );
  const newLinkRe = new RegExp(`^\\[${escapeRe(newVersion)}\\]:\\s+`, "m");
  if (unreleasedLinkRe.test(next)) {
    const repl = newLinkRe.test(next)
      ? `[Unreleased]: ${base}/compare/v${newVersion}...HEAD`
      : `[Unreleased]: ${base}/compare/v${newVersion}...HEAD\n[${newVersion}]: ${base}/compare/v${oldVersion}...v${newVersion}`;
    next = next.replace(unreleasedLinkRe, repl);
  } else if (!newLinkRe.test(next)) {
    next = `${next}${next.endsWith("\n") ? "" : "\n"}[${newVersion}]: ${base}/compare/v${oldVersion}...v${newVersion}\n`;
  }
  return { content: next, emptyNewSection };
}

function buildBumpPlan(newVersion) {
  const gradle = readText(FILES.gradleProps);
  const oldVersion = readGradleProp(gradle, "VERSION_NAME");
  const groupId = readGradleProp(gradle, "POM_GROUP_ID") || "io.github.xuehua-s";
  const repoUrl = readGradleProp(gradle, "POM_URL") || "https://github.com/XueHua-s/DroidXRay";

  if (!oldVersion || !SEMVER_RE.test(oldVersion)) {
    throw new Error(`${FILES.gradleProps}: invalid current VERSION_NAME="${oldVersion}"`);
  }
  if (oldVersion === newVersion) {
    throw new Error(
      `Current VERSION_NAME is already ${newVersion}; pass a different target version or run --check.`,
    );
  }

  const oldEsc = escapeRe(oldVersion);
  const groupEsc = escapeRe(groupId);
  const updated = new Map();
  const applyRule = (file, regex, repl, count, label) => {
    const base = updated.get(file) ?? readText(file);
    updated.set(file, replaceExact(base, regex, repl, count, `${file} ${label}`));
  };

  applyRule(
    FILES.gradleProps,
    /^VERSION_NAME=.*$/m,
    `VERSION_NAME=${newVersion}`,
    1,
    "VERSION_NAME",
  );
  for (const f of [FILES.bridgePkg, FILES.webPkg, FILES.pluginJson]) {
    applyRule(f, /^(\s*"version":\s*")[^"]+(")/m, `$1${newVersion}$2`, 1, ".version");
  }
  applyRule(
    FILES.marketplaceJson,
    new RegExp(`^(\\s*"version":\\s*")${oldEsc}(")`, "gm"),
    `$1${newVersion}$2`,
    2,
    "metadata/plugin versions",
  );
  applyRule(
    FILES.serverJson,
    new RegExp(`^(\\s*"version":\\s*")${oldEsc}(")`, "gm"),
    `$1${newVersion}$2`,
    2,
    "version fields",
  );
  applyRule(
    FILES.serverJson,
    new RegExp(`("${groupEsc}:droidxray(?:-noop)?:)${oldEsc}(")`, "g"),
    `$1${newVersion}$2`,
    2,
    "androidArtifacts",
  );
  applyRule(
    FILES.bridgeConfig,
    /(export const BRIDGE_VERSION\s*=\s*")[^"]+(")/,
    `$1${newVersion}$2`,
    1,
    "BRIDGE_VERSION",
  );
  for (const kt of [FILES.mcpEngineKt, FILES.mcpConfigKt]) {
    applyRule(
      kt,
      /(const val DEFAULT_SERVER_VERSION:\s*String\s*=\s*")[^"]+(")/,
      `$1${newVersion}$2`,
      1,
      "DEFAULT_SERVER_VERSION",
    );
  }
  applyRule(
    FILES.mavenPluginKt,
    /(const val DEFAULT_VERSION:\s*String\s*=\s*")[^"]+(")/,
    `$1${newVersion}$2`,
    1,
    "DEFAULT_VERSION",
  );
  applyRule(FILES.skillMd, /^( {2}version:\s*")[^"]+(")$/m, `$1${newVersion}$2`, 1, "version");
  applyRule(
    FILES.skillMd,
    new RegExp(`(${groupEsc}:droidxray:)[^\\s)]+`),
    `$1${newVersion}`,
    1,
    "compatibility coord",
  );

  const tokenRe = new RegExp(
    `(?<=^|[^0-9A-Za-z.]|(?<![0-9A-Za-z])v)${oldEsc}(?![0-9A-Za-z-]|\\.[0-9])`,
    "g",
  );
  for (const docFile of LOCKSTEP_DOC_FILES) {
    const orig = readText(docFile);
    const next = orig.replace(tokenRe, newVersion);
    if (next !== orig) {
      updated.set(docFile, next);
    }
  }

  const origChangelog = readText(FILES.changelog);
  const changelog = updateChangelog(
    origChangelog,
    oldVersion,
    newVersion,
    repoUrl,
    new Date().toISOString().slice(0, 10),
  );
  if (changelog.content !== origChangelog) {
    updated.set(FILES.changelog, changelog.content);
  }

  const check = validateParity(updated);
  if (check.errors.length > 0) {
    throw new Error(`Planned bump failed parity self-check:\n- ${check.errors.join("\n- ")}`);
  }
  return { oldVersion, updated, emptyNewSection: changelog.emptyNewSection };
}

function printUsage() {
  console.log(`Usage:
  node scripts/bump-version.mjs --check
  node scripts/bump-version.mjs <new-version> [--dry-run]`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    printUsage();
    process.exit(args.length === 0 ? 1 : 0);
  }

  if (args.includes("--check")) {
    if (args.length !== 1) {
      throw new Error("--check cannot be combined with other arguments.");
    }
    const { expected, mcpName, errors } = validateParity();
    if (errors.length > 0) {
      console.error(`Version parity check FAILED (${errors.length} issue(s)):`);
      for (const err of errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }
    console.log(
      `OK: lockstep version parity verified at ${expected} across 11 manifests/sources (mcpName: ${mcpName}).`,
    );
    return;
  }

  let dryRun = false;
  let targetVersion = "";
  for (const arg of args) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option "${arg}".`);
    } else if (!targetVersion) {
      targetVersion = arg.trim();
    } else {
      throw new Error(`Unexpected extra argument "${arg}".`);
    }
  }

  if (!targetVersion || !SEMVER_RE.test(targetVersion)) {
    throw new Error(
      `Invalid SemVer target version "${targetVersion}". Expected X.Y.Z or X.Y.Z-(alpha|beta|rc)[.N].`,
    );
  }

  const { oldVersion, updated, emptyNewSection } = buildBumpPlan(targetVersion);
  const changedFiles = [...updated.keys()].sort();
  if (!dryRun) {
    for (const rel of changedFiles) {
      fs.writeFileSync(absPath(rel), updated.get(rel), "utf8");
    }
  }

  console.log(
    `${dryRun ? "Dry-run plan" : "Updated"}: ${oldVersion} -> ${targetVersion} (${changedFiles.length} file(s)):`,
  );
  for (const rel of changedFiles) {
    console.log(`  - ${rel}`);
  }
  if (dryRun) {
    console.log("Dry-run complete: 0 files modified.");
  }
  if (emptyNewSection) {
    console.log(
      `Note: ${FILES.changelog} section [${targetVersion}] has no entries yet — add release notes before merging the release PR.`,
    );
  }
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
