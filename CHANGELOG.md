# Changelog

All notable changes to **DroidXRay** are documented in this file. Before `1.0.0`, minor versions may introduce new MCP tools, probe capabilities, or configuration refinements while maintaining binary parity between `:droidxray` and `:droidxray-noop`.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.3] - 2026-12-26

### Added

- **In-Process UI Interaction Tool (`ui_perform_action`, 15th Built-In MCP Tool)**:
  - Added non-blocking main-thread gesture, text input, and key-event dispatcher (`UiActionExecutor`) supporting `tap`, `long_press`, `swipe`, `input_text`, and `key_event` by `nodeId` (from the latest `ui_dump_hierarchy` snapshot) or screen pixel coordinates across Android `View`, Jetpack Compose, and Flutter without external `adb` (`Fixes #5`).
- **Flutter Semantics Hierarchy Inspection (`FlutterSemanticsBridge`)**:
  - Added reflection-isolated `AccessibilityBridge` semantics capture fusing Flutter widget nodes (`flutter_<id>`, labels, values, `identifier`, bounds, action/state flags, and top-level `flutterDetected`) into `ui_dump_hierarchy` and the Web Console UI Layout Inspector, with automatic cold-start semantics activation (`Fixes #5`).
- **Extended Cross-Platform SQLite Auto-Discovery (`SqliteFileDiscovery`)**:
  - Extended SQLite database auto-discovery with `SQLite format 3\0` header verification across `files/` (e.g., `expo-sqlite` under `files/SQLite/`) and `app_flutter/` (e.g., Flutter `drift`) alongside `context.databaseList()`.
- **8-Locale Discovery Site & Zero-Phone Interactive Browser Sandbox (`https://droidxray.pages.dev/demo/`)**:
  - Expanded the static documentation site across 8 crawlable locales (`en`, `zh-CN`, `zh-TW`, `ja`, `ko`, `es`, `fr`, `de`), bidirectional `hreflang` `sitemap.xml`, localized Schema.org `@graph` JSON-LD, BEO discovery headers (`robots.txt`, `_headers`, `llms.txt`, `llms-full.txt`), and a zero-phone interactive 7-panel `/demo/` sandbox with 4 troubleshooting scenarios and machine-readable `/demo/catalog.json`.
  - Added automated Chromium discovery gate (`scripts/test-discovery.mjs`) and local adoption metrics tracker (`scripts/review-adoption.mjs`).

### Changed

- **Fail-Fast Maven Central Release Preflight (`#9`)**:
  - Hardened `.github/workflows/release.yml` to verify Maven Central Portal publishing configuration before creating release tags or publishing downstream registries.
- Updated runtime MCP `serverInfo.version`, `droidxray-mcp-bridge`, Maven coordinates, plugin manifests, verified benchmarks, and 8-locale website sources to `0.1.3`.

### Fixed

- **Flutter UI Hierarchy Capture & In-Process Interaction (`#5`)**:
  - Resolved `ui_dump_hierarchy` returning only a leaf `FlutterView`/`FlutterSurfaceView` on Flutter Android apps and added in-process UI action execution (`ui_perform_action`).
- **Startup Budget Test Stability (`#10`)**:
  - Deflaked the cold-start main-thread latency budget unit test under shared CI runner load.

## [0.1.2] - 2026-12-23

### Added

- **Standalone Cloudflare Pages Documentation Site (`https://droidxray.pages.dev/`)**:
  - Added zero-dependency static site builder (`scripts/build-site.mjs`, wired to `pnpm site:build`) assembling `_site/` from single sources of truth (`site/`, root `llms.txt`, `llms-full.txt`, `server.json`, and `docs/assets/{icon.svg,demo.gif}`) with built-in PNG dimension, JSON-LD, `server.json`, and local-link validation.
  - Added Cloudflare Pages `site/_headers` serving root `/llms.txt` and `/llms-full.txt` as `text/plain; charset=utf-8` (`Cache-Control: public, max-age=3600`) and `/server.json` as `application/json; charset=utf-8` with CORS (`Access-Control-Allow-Origin: *`).
- **Plan A `develop` / `main` Auto-Release CI/CD Pipeline & Lockstep Version Bumper**:
  - Upgraded `.github/workflows/release.yml` for zero-click releases when bumping `VERSION_NAME` on `main`, adding automated Sonatype Maven Central Portal REST API (`publish-maven-central`) and Official MCP Registry GitHub OIDC (`publish-mcp-registry`) publishing jobs alongside npm OIDC provenance and JitPack warm-up.
  - Added zero-dependency lockstep version bumper (`scripts/bump-version.mjs`, wired to `pnpm release:bump` and `pnpm release:bump:check`) keeping Gradle, npm, `server.json`, `.claude-plugin/`, Kotlin defaults, and docs strictly synchronized.

### Changed

- **Migrated Canonical Documentation URL to `https://droidxray.pages.dev/`**:
  - Updated all documentation, `site/` canonical/OG/JSON-LD/sitemap/robots metadata, `server.json`, `llms.txt`, `llms-full.txt`, READMEs, `droidxray-debug` skill, and Claude Code plugin manifests to `https://droidxray.pages.dev/`.
  - Converted legacy GitHub Pages workflow (`.github/workflows/pages.yml`) to deploy lightweight `<meta http-equiv="refresh">` + `<link rel="canonical">` redirect stubs plus root `llms.txt`, `llms-full.txt`, and `server.json` so existing external links continue working seamlessly.
- Updated runtime MCP `serverInfo.version`, `droidxray-mcp-bridge`, Maven coordinates, plugin manifests, and documentation to `0.1.2`.

### Fixed

- **Official MCP Registry Case-Sensitive Namespace (`io.github.XueHua-s/droidxray`)**:
  - Aligned `server.json` (`name`), `tools/mcp-stdio-bridge/package.json` (`mcpName`), CI/Release assertions, and docs to the exact GitHub username casing required by the Official MCP Registry (`io.github.XueHua-s/droidxray`) while keeping Maven Central coordinates (`io.github.xuehua-s:droidxray` / `droidxray-noop`) strictly lowercase.

## [0.1.1] - 2026-12-23

### Added

- **MCP `InitializeResult.instructions` Workflow Guidance (`:droidxray`)**:
  - Embedded concise server-level debugging instructions in `McpJsonRpcEngine` (`initialize` response) so Claude Code, Cursor, Windsurf, and Codex automatically orient with `app_get_overview`, inspect failed OkHttp calls (`network_list_recent(onlyErrors=true)` -> `network_get_detail`), inject live mocks, retrieve post-crash forensics (`logs_query_recent(includeLastCrash=true)`), inspect schemas before SQL queries, and inspect merged `View` + Compose hierarchies.
- **Official MCP Registry, Enriched Package Metadata & Multi-Module JitPack Support**:
  - Added `"mcpName": "io.github.xuehua-s/droidxray"` to `droidxray-mcp-bridge` (`package.json`), canonical `server.json` (schema `2025-12-11`), `glama.json`, and automated CI/Release version + `mcpName` parity enforcement.
  - Enriched npm package README/keywords and Maven Central POM descriptions for `:droidxray` and `:droidxray-noop`, and added root `jitpack.yml` with automatic `JITPACK=true` multi-module coordinate mapping.
- **Installable `droidxray-debug` Agent Skill & Claude Code Plugin Marketplace**:
  - Added `skills/droidxray-debug/SKILL.md` and `skills/droidxray-debug/references/tool-cheatsheet.md` (`npx skills add XueHua-s/DroidXRay`) covering auth `401` live-mock triage, post-crash forensics, Room/SQLite/SQLCipher safe queries, View + Compose UI verification, and cross-platform playbooks.
  - Added `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` bundling both the `droidxray-debug` skill and `droidxray-mcp-bridge` MCP server configuration.
- **GitHub Pages Documentation Site & AI/LLM Indexing Pack (`https://xhblog.top/DroidXRay/`)**:
  - Launched static GEO documentation site (`site/`, deployed via `.github/workflows/pages.yml`) publishing root `/llms.txt`, `/llms-full.txt`, `/server.json`, JSON-LD structured data, `sitemap.xml`, `robots.txt`, and `context7.json`.
- **Verified Benchmarks, Cross-Platform Guides & Comparison Docs**:
  - Added `docs/benchmarks.md` documenting reproducible artifact byte measurements, R8 Release APK zero-footprint DEX deltas, Maven POM purity, and runtime SLO guardrails.
  - Added bilingual cross-platform Android setup guides (`docs/cross-platform.md` & `docs/cross-platform.zh-CN.md`) for React Native, Expo, Flutter, Kotlin Multiplatform (KMP), and Capacitor, plus competitor comparisons and developer FAQ across READMEs and the docs site.

### Changed

- Updated runtime MCP `serverInfo.version` (`McpJsonRpcEngine` / `McpServerConfig`), `droidxray-mcp-bridge`, Maven coordinates, plugin manifests, and documentation to `0.1.1`.

## [0.1.0] - 2026-12-21

### Added

- **Zero-Dependency Embedded MCP Streamable HTTP & Web Micro-Kernel (`:droidxray`)**:
  - Custom HTTP/1.1 + SSE server built strictly on `java.net.ServerSocket` and Android's native `org.json.*` (`0` third-party transitive runtime dependencies beyond `kotlin-stdlib` and `androidx.startup:startup-runtime`).
  - Standard **MCP Streamable HTTP** transport (`POST /mcp`, `GET /mcp` SSE notifications, `DELETE /mcp` session teardown) supporting protocol versions `2025-03-26` and `2024-11-05`, JSON-RPC 2.0 single/batch requests, and `32 KB` (`32_768` UTF-8 bytes) structured context-window truncation (`McpOutputGuard`).
  - Zero-code initialization via AndroidX `App Startup` (`DroidXRayInitializer`), restricted to the main application process and deferred to the end of the first main-thread frame (`< 3 ms` cold-start main-thread overhead) so `DroidXRay.configure { ... }` in `Application.onCreate()` takes effect without socket rebinding.
  - Loopback-first binding (`127.0.0.1`, auto-fallback across `18080..18099`), mandatory `Host` and `Origin` DNS-rebinding / CSRF shield (`403 Forbidden`), and opt-in `allowLanAccess` mode protected by per-process 128-bit `SecureRandom` constant-time `Authorization: Bearer <token>` authentication (`401 Unauthorized`).
- **14 Built-in MCP Tools Across 6 In-Process Probe Domains + Custom Tool SDK**:
  - **Diagnostics & Single-PID Logs**: `app_get_overview` and `logs_query_recent` (current-process Logcat ring buffer isolated from global ADB noise).
  - **OkHttp Network & Live Runtime Mocking**: `network_list_recent`, `network_get_detail` (chunked `bodyOffset` reader + transparent Gzip preview decoding), `network_upsert_mock_rule` (substring or `regex:` URL matching, status/headers/body overrides, latency injection, and `times` countdown rules), and `network_remove_mock_rules`, backed by a dual-capped (`4 MB` hard ceiling) ring buffer and pre-storage header/JSON credential redaction (`NetworkMasker`).
  - **SQLite / Room Inspection**: `db_inspect_schema` (auto-discovers `context.databaseList()` plus encrypted/in-memory databases registered via `DroidXRaySqlite`), `db_execute_query` (read-only single-statement lexical guard with parameterized `bindArgs`), and `db_execute_mutation` (transactional `INSERT`/`UPDATE`/`DELETE` blocking full-table mutations without `WHERE` by default), plus 1-click passive-WAL-checkpointed `.db` binary export (`GET /api/v1/db/download`).
  - **Unified Key-Value Storage**: `kv_list_stores_and_keys` and `kv_mutate_entry` across `SharedPreferences`, Jetpack `Preferences DataStore` (`DroidXRayDataStore`), and Tencent `MMKV` with live in-process listener updates.
  - **Sandbox Filesystem**: `fs_list_or_read` and `fs_write_or_delete` across `filesDir`, `cacheDir`, and `externalFilesDir` with `canonicalPath` traversal prevention, protected system-directory guards (`databases`, `shared_prefs`), and streaming binary upload/download endpoints (`32 MB` upload cap).
  - **Merged View + Jetpack Compose UI Hierarchy**: `ui_dump_hierarchy` capturing foreground `DecorView` and `AndroidComposeView` Semantics (`testTag`, bounds, text, clickability, state) within a `< 8 ms` target (`1500 ms` hard timeout) and zero main-thread JSON serialization.
  - **Host-Extensible Custom Tools & Isolated `compileOnly` Facades**: `DroidXRay.registerCustomTool(...)` for exposing app-specific debug actions to AI agents and the Web Console, plus physically separated `DroidXRayOkHttp`, `DroidXRayDataStore`, and `DroidXRaySqlite` facades guarded by `ClassPresenceGate` and `SafeCatcher.runIsolated`.
- **Single-File `113 KB` 3-in-1 Browser Workbench (`web-console/`)**:
  - Embedded single-file Preact + Tailwind CSS bundle (`index.html.gz` at `~113 KB`, strictly enforced `<= 180 KB` budget) served directly from `http://localhost:18080` with zero desktop installation, resizable split-panes, deterministic Light/Dark theme switching, 8-language localization, and a zero-dependency `JsonEditor`.
  - **7 Dedicated Panels**: *Overview & MCP Live Node-Graph Topology*, *Network & Live Mock*, *SQLite Studio*, *Unified KV Inspector*, *Sandbox Files*, *Live Screen & UI Layout Inspector* (API 26+ `PixelCopy` WebP real-device screen frames via `GET /api/v1/ui/screenshot` paired with an interactive View/Compose Semantics overlay), and *Single-PID Logs & Crash Forensics*.
- **Zero-Footprint Release Companion (`:droidxray-noop`)**:
  - Inert no-op artifact with 100% byte-identical public `.api` binary signatures (`./gradlew verifyNoopApiParity`), zero sockets/threads/reflection/disk I/O/Manifest components, conservative `-assumenosideeffects` R8 consumer rules, and `< 2 KB` Release DEX delta verified against baseline APKs (`./gradlew verifyReleaseZeroFootprint verifyMavenPomPurity`).
- **Crash-Surviving Disk Forensics**:
  - Chained `UncaughtExceptionHandler` (`CrashSnapshotStore`) persisting the fatal stack trace and final 20 single-PID log lines (`droidxray_last_crash.json`) before delegating to the host's existing crash reporter.
  - Synchronous `< 3 ms` crash-hook flush of the last 12 pre-redacted failed OkHttp transactions (`droidxray_last_failed_network.json`, body-capped at `8 KB`), automatically reloaded on next launch with `fromPreviousProcess: true` and `previousPid`.
- **Auto-Reconnecting MCP Stdio Bridge CLI (`droidxray-mcp-bridge`)**:
  - Zero-dependency Node.js 22.12+ ESM CLI (`droidxray-bridge.mjs`) bridging `stdio`-only MCP hosts to `/mcp` with automatic `adb forward` refresh, LAN Bearer token forwarding (`--token` / `DROIDXRAY_TOKEN`), and transparent MCP session re-handshake across Android app restarts and crashes.

[Unreleased]: https://github.com/XueHua-s/DroidXRay/compare/v0.1.3...HEAD
[0.1.3]: https://github.com/XueHua-s/DroidXRay/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/XueHua-s/DroidXRay/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/XueHua-s/DroidXRay/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/XueHua-s/DroidXRay/releases/tag/v0.1.0
