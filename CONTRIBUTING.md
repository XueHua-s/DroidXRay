# Contributing to DroidXRay

Thank you for your interest in contributing to **DroidXRay**!

DroidXRay is built under a **Spec-Driven Single Source of Truth (SSOT)** architecture so that in-process Android debugging stays fast, zero-dependency in Debug builds, and strictly zero-footprint in Release builds. Before opening an issue or pull request, please review:

- [AGENTS.md](AGENTS.md) — Global architectural charter and the 5 non-negotiable engineering red lines
- [docs/README.md](docs/README.md) — Index of Spec-Driven Architecture & Contract documents (`docs/01`–`08`)
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — Community participation standards
- [SECURITY.md](SECURITY.md) — Security model and private vulnerability disclosure process

### Issue Routing & Triage Policy

| Report Type | Where It Goes | Guidance |
| :--- | :--- | :--- |
| **Suspected security vulnerability** | [Private reporting (`SECURITY.md`)](SECURITY.md#reporting-a-vulnerability) | Never post reproductions or exploit details in a public issue, discussion, or PR. |
| **Code of Conduct concern** | [Enforcement contact (`CODE_OF_CONDUCT.md`)](CODE_OF_CONDUCT.md#enforcement) | Report confidentially via email; do not post personal incident details in the issue tracker. |
| **Reproducible bug or regression** | [Bug Report form](.github/ISSUE_TEMPLATE/bug_report.yml) | Include version/SHA, affected probe layer, Android API/ROM, MCP client/browser, and redacted reproduction steps. |
| **New MCP tool, probe, or DX proposal** | [Feature Request form](.github/ISSUE_TEMPLATE/feature_request.yml) | Check [docs/01-PRD-and-Scope.md](docs/01-PRD-and-Scope.md) Non-Goals and `DroidXRay.registerCustomTool(...)` first, and note AAR / Release DEX footprint impact. |
| **Usage question or custom tool showcase** | [README](README.md) & [GitHub Discussions](https://github.com/XueHua-s/DroidXRay/discussions) | Search existing docs and Discussions first; open a documentation issue only when a specification needs correction. |

> **Maintainer review & triage note**: Maintainers review scope, architectural boundaries, test coverage, and actual verification results before merging. Passing CI is required input, not automatic approval, and this guide does not imply guaranteed response timelines. All contributor PRs must target **`develop`** (`main` is strictly protected for verified release merges).

---

## 1. Prerequisites

| Tool | Required Version | Notes |
| :--- | :--- | :--- |
| **JDK** | **JDK 21** (17–21 supported by Gradle) | CI runs Temurin `21`. Export `JAVA_HOME` to JDK 21 before running Gradle or Git hooks. |
| **Android SDK** | **API 35** (`platforms;android-35`, `build-tools;35.0.0`, `platform-tools`) | Export `ANDROID_HOME` (or `ANDROID_SDK_ROOT`) or create an untracked `local.properties` with `sdk.dir=...`. |
| **Node.js** | **`>= 22.12.0`** | `.node-version` pins Node `26` for workspace tooling; `droidxray-mcp-bridge` targets Node `>= 22.12.0`. |
| **pnpm** | **`10.34+`** (`pnpm@10.34.10`) | Enable via Corepack: `corepack enable && corepack prepare pnpm@10.34.10 --activate`. |
| **Python 3** | **`>= 3.9`** | Used by the atomic file line-limit checker (`.agents/skills/atomic-development/scripts/check_file_lines.py`). |

Initial workspace bootstrap:

```bash
# Install JS workspace dependencies (web-console + mcp-stdio-bridge) and configure Lefthook Git hooks
pnpm install --frozen-lockfile
```

---

## 2. Monorepo Overview

DroidXRay combines an Android Gradle build and a `pnpm` workspace in a single repository:

| Path | Module / Package | Responsibility |
| :--- | :--- | :--- |
| `droidxray/` | `:droidxray` | Debug-only in-process Android runtime: `ServerSocket` HTTP/1.1 + SSE micro-kernel, `SecurityGuard`, MCP JSON-RPC 2.0 router, 6 probe domains (14 built-in tools + custom tool registry), crash-surviving forensics, and embedded `assets/droidxray/index.html.gzip` (copied from `web-console/dist/index.html.gz` so AGP does not auto-gunzip `.gz`). |
| `droidxray-noop/` | `:droidxray-noop` | Inert Release companion artifact mirroring `:droidxray`'s public `.api` binary signatures 100% byte-for-byte with zero runtime behavior and `< 2 KB` R8 DEX impact. |
| `web-console/` | `@droidxray/web-console` | Preact + Tailwind CSS v4 + Vite (`vite-plugin-singlefile`) single-file 7-panel browser workbench (`dist/index.html.gz <= 180 KB`). |
| `tools/mcp-stdio-bridge/` | `droidxray-mcp-bridge` | Zero-dependency ESM CLI (`dist/droidxray-bridge.mjs`, built from `src/*.ts` via `tsdown`) bridging `stdio` MCP clients to `/mcp` with auto `adb forward` and crash/relaunch session re-handshake. |
| `sample-app/` | `:sample-app` | Full-stack showcase app integrating OkHttp, Room/SQLite, DataStore, MMKV, SharedPreferences, View + Compose UI, and `integratedRelease` vs `baselineRelease` R8 comparison flavors. |
| `sample-barebone/` | `:sample-barebone` | Minimal Android app with **zero** optional third-party libraries (`okhttp`, `datastore`, `sqlite`, `mmkv`, `compose` omitted) verifying 100% crash-free `UNAVAILABLE` probe degradation and baseline R8 footprint. |
| `build-logic/` | `io.droidxray.buildlogic` | Composite Gradle convention plugins (`droidxray.android.library`, `droidxray.android.application`, `droidxray.quality`, Maven publishing) and custom verification tasks (`verifyNoopApiParity`, `verifyReleaseZeroFootprint`, `verifyMavenPomPurity`, `verifyWebConsoleSize`). |
| `docs/` | Spec-Driven Docs | Canonical product scope, public API contract, technical architecture, ADRs, MCP tool JSON Schemas, golden test matrix, and release runbook. |

> **Web Console -> Android Asset Pipeline**: `:droidxray` packages the built single-file bundle from `web-console/`. Run `pnpm --filter @droidxray/web-console build` (or full `pnpm check`) when iterating on `web-console/`, and run `./gradlew :sample-app:installIntegratedDebug` to verify live on an emulator or USB device.

---

## 3. Local Verification Gates

Run the full verification suite from the repository root before opening a pull request:

| Command | What It Verifies |
| :--- | :--- |
| `pnpm release:bump:check` | Verifies cross-manifest version and `mcpName` lockstep parity across `gradle.properties`, `tools/mcp-stdio-bridge`, `server.json`, `.claude-plugin/`, runtime defaults, and docs (also enforced by CI). |
| `pnpm check` | Runs `biome check .` (format + lint), `pnpm -r typecheck` (`tsc`), `pnpm -r build` (Vite single-file Web Console + `tsdown` stdio bridge), and `pnpm -r verify` (`index.html.gz <= 180 KB` bundle budget + bridge unit/integration tests). |
| `./gradlew check` | Compiles Kotlin with `explicitApi()` strict mode, runs Spotless (`ktlint`), Detekt, all JVM unit & golden test suites (`G-MCP`, `G-SEC`, `G-SQL`, `G-MASK`), Binary Compatibility Validator `apiCheck`, and `verifyNoopApiParity`. |
| `./gradlew verifyReleaseZeroFootprint` | Builds `integratedRelease` and `baselineRelease` R8 APKs for `:sample-app` and `:sample-barebone`, asserting `< 2048 B` (`< 2 KB`) DEX delta, zero `io.droidxray.internal.*` classes in Release mappings/DEX, clean merged `AndroidManifest.xml`, and AAR sizes `<= 350 KB`. |
| `./gradlew publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity` | Stages `:droidxray` and `:droidxray-noop` Maven artifacts locally under `build/maven-staging/` and asserts published POMs contain zero leaked `compileOnly` dependencies. |
| `python3 .agents/skills/atomic-development/scripts/check_file_lines.py` | Fails if any production business source file (`.kt`, `.java`, `.ts`, `.tsx`, `.js`, `.mjs`, `.css`) exceeds **`500` physical lines** (warns at `400` LOC). |

One-liner pre-PR preflight:

```bash
pnpm release:bump:check && \
  pnpm check && \
  python3 .agents/skills/atomic-development/scripts/check_file_lines.py && \
  ./gradlew check verifyReleaseZeroFootprint publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity
```

---

## 4. Non-Negotiable Architectural Invariants

Every pull request is gated against the **5 Engineering Red Lines** in [AGENTS.md](AGENTS.md) plus our atomic deep-module file budget:

### 1. Zero Production Footprint (`< 2 KB` Release DEX & 100% `.api` Parity)
- `:droidxray-noop` **must never** open sockets, use reflection, touch disk I/O, spawn threads, declare `AndroidManifest` permissions/components/providers, or add runtime dependencies beyond `kotlin-stdlib`.
- `:droidxray/api/droidxray.api` and `:droidxray-noop/api/droidxray-noop.api` must stay **100% byte-identical**. Whenever you intentionally update a public signature (after updating `docs/02-Public-API-and-DX.md`), mirror the no-op implementation and run `./gradlew apiDump verifyNoopApiParity`.
- In `droidxray-noop/consumer-rules.pro`, only apply `-assumenosideeffects` to `Unit` (`void`) configuration/registration methods — never to methods returning values (`interceptor()`, `isRunning`, `activePort`), which rely on constant return folding.

### 2. Host Crash Immunity & `compileOnly` Physical Isolation
- Optional ecosystem libraries (**OkHttp**, **Room / AndroidX SQLite**, **Jetpack DataStore**, **Tencent MMKV**, **Jetpack Compose UI**) must always remain `compileOnly` at conservative minimum binary-compatible baseline versions (`gradle/libs.versions.toml`).
- `DroidXRay` and `DroidXRayConfig` **must never** reference third-party types in method signatures. Optional integrations belong exclusively in physically isolated facades (`DroidXRayOkHttp`, `DroidXRayDataStore`, `DroidXRaySqlite`).
- Inside `io.droidxray.internal`, probes must pre-check classpath availability via `ClassPresenceGate` before loading bridge classes and wrap optional invocations in `SafeCatcher.runIsolated` / `SafeCatcher.runIsolatedOrNull`.
- **Never** write raw `catch (e: Throwable)` (blocked by Detekt), **never** swallow `CancellationException`, and **never** catch fatal JVM `Error`s (only `LinkageError` subclasses such as `NoClassDefFoundError` / `NoSuchMethodError` are isolated and degraded to `UNAVAILABLE`).

### 3. Zero Mandatory Third-Party Runtime Dependencies
- `:droidxray` runtime `implementation` dependencies are strictly restricted to `org.jetbrains.kotlin:kotlin-stdlib` and `androidx.startup:startup-runtime` (verified by `verifyMavenPomPurity`).
- Do **not** introduce Ktor, Netty, OkHttp, Gson, Jackson, Moshi, or `kotlinx-serialization` into `:droidxray`. All HTTP/SSE framing uses `java.net.ServerSocket`, and all JSON encoding/decoding uses Android's built-in `org.json.*`.

### 4. Loopback Binding, DNS-Rebinding Defense & Opt-In LAN Bearer Auth
- By default (`allowLanAccess = false`), bind strictly to `127.0.0.1` (`18080..18099` auto-fallback) and reject any request whose `Host` or browser `Origin` header is outside `{"127.0.0.1", "localhost", "[::1]"}` with `403 Forbidden`.
- Bind `0.0.0.0` **only** when `allowLanAccess = true`, and enforce constant-time (`MessageDigest.isEqual`) verification of the per-process 128-bit `SecureRandom` Bearer token on every non-loopback API/MCP request (`401 Unauthorized`).

### 5. `<= 32 KB` LLM Context Guard, Concurrency & Size Budgets
- **MCP output cap**: Every MCP `tools/call` text payload must pass through `McpOutputGuard` (`<= 32_768` UTF-8 bytes by default), returning structured truncation metadata (`truncated = true` + pagination hint/cursor) when exceeded.
- **Thread discipline**: All socket, file, and database work runs on `DroidXRayDispatchers.io` (4-thread background daemon pool). Only UI hierarchy capture switches briefly to the main thread (`< 8 ms` target, `1500 ms` hard timeout, **zero** main-thread JSON serialization). Cold-start main-thread cost must stay `< 3 ms`.
- **Artifact & memory caps**: `:droidxray` AAR `<= 350 KB`; embedded `assets/droidxray/index.html.gzip` (from `web-console/dist/index.html.gz`) `<= 180 KB`; OkHttp capture ring buffer `<= 4 MB` (streaming/binary media bodies are skipped, never buffered in full).

### 6. Atomic Deep-Module Source Files (`<= 500 LOC`)
- Every production business source file must stay **`<= 500` physical lines** (including blank lines and comments).
- Follow John Ousterhout's *deep modules* principle: each module should hide meaningful internal complexity behind a small, clear interface. When a file approaches `400–500` LOC, split along genuine domain knowledge boundaries (e.g., wire codec vs. security guard vs. router) — **never** create shallow pass-through wrappers or move production code under test/ignored directories just to satisfy the line counter.

---

## 5. Branching Strategy, Git Hooks, Commit Conventions & Pull Requests

### Plan A Branching Model & Target Branches

DroidXRay uses a **stable-`main` / integration-`develop`** branching workflow so `main` always matches the latest released stable version:

| Branch | Role | Contributor Workflow |
| :--- | :--- | :--- |
| **`develop`** | **Default integration branch** for daily development and automated Dependabot updates. | **Branch off `develop` and target `develop`** for all normal `feat/*`, `fix/*`, `docs/*`, `refactor/*`, `test/*`, and `chore/*` pull requests. |
| **`main`** | **Strictly protected, release-only stable branch.** | Reserved exclusively for verified Release PRs merged from `develop` by maintainers (using **Merge Commit**, never Squash). **Do not** open feature or bugfix PRs against `main`. |
| **`release/0.x`** | **On-demand maintenance branches** created from a past `v0.x.y` tag. | Used only when backporting critical security or compatibility fixes to an older minor release line after `develop` has moved on. |

Quick contributor branch setup:

```bash
git checkout develop && git pull --ff-only
git checkout -b feat/short-topic-name
# ... implement, verify locally, commit with Conventional Commits, and open your PR targeting `develop`
```

### Lefthook Git Hooks (`lefthook.yml`)
`pnpm install` automatically installs three fast local hooks (bypassable only in emergencies; CI re-runs every check):
1. **`pre-commit`** *(parallel)*:
   - `biome check` on staged `.ts`, `.tsx`, `.js`, `.mjs`, `.json`, `.css` files
   - `./gradlew spotlessCheck` on staged `.kt` and `.kts` files (run `./gradlew spotlessApply` or `pnpm format` to auto-fix formatting)
   - `check_file_lines.py --changed-only` (`<= 500 LOC` enforcement)
2. **`commit-msg`**:
   - `commitlint` validating the commit message against `@commitlint/config-conventional`
3. **`pre-push`** *(parallel)*:
   - `pnpm typecheck` and `./gradlew verifyNoopApiParity`

### Conventional Commits
Both commit messages and **Pull Request titles** must follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):

```text
<type>(<scope>): <concise imperative summary>
```

- **Allowed types**: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `revert`
- **Recommended scopes**:
  - Android runtime & probes: `runtime`, `noop`, `mcp`, `security`, `network`, `sqlite`, `kv`, `files`, `ui`, `forensics`
  - Web & CLI: `web-console`, `bridge`
  - Samples & repo: `sample`, `build`, `ci`, `docs`, `community`, `release`, `deps`
- **Examples**:
  - `feat(sqlite): add passive WAL checkpoint before .db download`
  - `fix(web-console): preserve split-pane ratio on viewport resize`
  - `docs(community): add GitHub community health files, templates, and dependabot`

### Pull Request Checklist
1. **Target `develop`**: Branch from up-to-date `develop` and set your PR base branch to **`develop`** (never `main`; see the branching table above).
2. **Contract-first**: If you change public Kotlin signatures, HTTP routes, or MCP tool schemas, update [docs/02-Public-API-and-DX.md](docs/02-Public-API-and-DX.md) or [docs/06-Domain-Contracts-Spec.md](docs/06-Domain-Contracts-Spec.md) first (and add an ADR in [docs/05-ADR-Log.md](docs/05-ADR-Log.md) if amending an architectural decision).
3. **Focused diff**: Keep each PR scoped to one logical vertical slice. Do not commit `local.properties`, `.gradle/`, `build/`, `dist/`, `node_modules/`, tarballs, or real credentials/device tokens.
4. **Regression coverage**: Cover bug fixes and new probe/MCP behaviors with deterministic JUnit 4 tests (`droidxray/src/test/`), bridge tests (`tools/mcp-stdio-bridge/test/`), or bundle assertions (`web-console/scripts/`), and test optional-dependency absence against `:sample-barebone` when touching `compileOnly` bridges.
5. **Documentation & Changelog**: Update `README.md`, `README.zh-CN.md` (keeping English and Simplified Chinese in parity), and `CHANGELOG.md` under `## [Unreleased]` for user-visible changes.
6. **Complete the PR template**: Record the exact verification commands you ran (and clearly note any device/emulator checks skipped or run manually). Do not request credentials, bump release versions, push git tags, publish packages, or change remote repository/registry settings in contributor PRs — see [docs/releasing.md](docs/releasing.md) for maintainer release procedures.
