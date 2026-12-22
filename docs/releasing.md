# Releasing DroidXRay

This runbook documents how maintainers verify, tag, and publish **DroidXRay** across its public distribution channels while keeping development workspaces and sample apps strictly private.

---

## 1. Distribution Channels & Architectural Rationale

| Artifact | Public Target | Purpose |
| :--- | :--- | :--- |
| `io.github.xuehua-s:droidxray` / `com.github.XueHua-s.DroidXRay:droidxray` | **Maven Central** + **JitPack** + **GitHub Releases** | Android Debug runtime AAR (`<= 350 KB`) embedding the MCP Streamable HTTP server (`/mcp`) and single-file Web Console (`index.html.gzip <= 180 KB`). |
| `io.github.xuehua-s:droidxray-noop` / `com.github.XueHua-s.DroidXRay:droidxray-noop` | **Maven Central** + **JitPack** + **GitHub Releases** | Zero-footprint Android Release stub AAR (`< 2 KB` R8 DEX delta, 100% byte-identical `.api` surface, zero permissions/components). |
| `droidxray-mcp-bridge` | **npm Registry** + **GitHub Releases** | Zero-dependency Node.js (`>= 22.12.0`) ESM CLI (`~23 KB`) bridging MCP `stdio` to DroidXRay's Streamable HTTP endpoint. |
| `io.github.xuehua-s/droidxray` ([`server.json`](../server.json)) | **Official MCP Registry** | Canonical MCP server metadata linking `droidxray-mcp-bridge` (`mcpName`) to the Official Model Context Protocol Registry (`registry.modelcontextprotocol.io`). |

### Why publish `droidxray-mcp-bridge` to npm while `:droidxray` ships via Maven Central?

- **Android host apps consume Gradle coordinates**: Android developers add `debugImplementation("io.github.xuehua-s:droidxray:<ver>")` and `releaseImplementation("io.github.xuehua-s:droidxray-noop:<ver>")` from Maven Central (with raw `.aar`/`.pom` assets also attached to GitHub Releases for offline/air-gapped consumers).
- **AI coding agents consume `npx` on the developer workstation**: Even though DroidXRay runs an in-process MCP Streamable HTTP server (`/mcp`) directly on the Android device, publishing `droidxray-mcp-bridge` to npm is essential for two reasons:
  1. **Zero-clone onboarding**: Users can run `npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp` immediately inside Claude Code, Cursor, Windsurf, or Claude Desktop without cloning the DroidXRay monorepo or installing `pnpm`.
  2. **USB `adb forward` & crash-surviving session recovery**: Unlike a bare HTTP client URL, `droidxray-bridge` automatically runs `adb forward tcp:<port> tcp:<port>` (including multi-device `--serial`) and transparently replays the MCP `initialize` handshake whenever the debugged Android process crashes, restarts, or reinstalls.

The root workspace (`droidxray-monorepo`), `@droidxray/web-console` (already compiled and gzipped into `:droidxray`), `:sample-app`, and `:sample-barebone` are **never** published as standalone packages.

---

## 2. Single-Place Maven Coordinates, Namespace Ownership & Repository URL Configuration

All Maven coordinates and POM repository metadata live in **[`gradle.properties`](../gradle.properties)** and flow automatically into [`DroidXRayMavenPublishPlugin.kt`](../build-logic/convention/src/main/kotlin/io/droidxray/buildlogic/DroidXRayMavenPublishPlugin.kt):

```properties
VERSION_NAME=0.1.0
POM_GROUP_ID=io.github.xuehua-s
POM_URL=https://github.com/XueHua-s/DroidXRay
POM_SCM_URL=https://github.com/XueHua-s/DroidXRay
```

- `POM_SCM_CONNECTION` (`scm:git:https://github.com/<owner>/<repo>.git`) and `POM_SCM_DEV_CONNECTION` (`scm:git:ssh://git@github.com/<owner>/<repo>.git`) are derived automatically from `POM_SCM_URL` (and can also be overridden explicitly via `POM_SCM_CONNECTION` / `POM_SCM_DEV_CONNECTION`, `-P`, or `ORG_GRADLE_PROJECT_*`).

### Sonatype Central Portal Namespace Ownership (`io.github.xuehua-s` vs `io.github.droidxray`)

> [!IMPORTANT]
> Sonatype Central Portal enforces strict 1:1 ownership between `io.github.<owner>` Maven `groupId` namespaces and the corresponding GitHub user or organization (`https://github.com/<owner>`):
>
> - **Option 1 — Personal GitHub Account Namespace (`POM_GROUP_ID=io.github.xuehua-s`, current default, zero org setup)**: Because this repository lives at **`github.com/XueHua-s/DroidXRay`**, Sonatype Central Portal automatically grants **`io.github.xuehua-s`** upon personal GitHub account verification.
> - **Option 2 — Branded Organization Namespace (`POM_GROUP_ID=io.github.droidxray`)**: If you later create a **`github.com/droidxray`** GitHub organization and verify it in Central Portal (`https://central.sonatype.com/publishing/namespaces`), update `POM_GROUP_ID=io.github.droidxray` in [`gradle.properties`](../gradle.properties).
> - **Top-level unscoped npm package**: `droidxray-mcp-bridge` is published as an unscoped top-level npm package, requiring no npm organization and remaining stable even if the GitHub repository is later transferred to an organization.
> - **Future organization transfer checklist**: If `XueHua-s/DroidXRay` is later transferred to `droidxray/DroidXRay`, update [`gradle.properties`](../gradle.properties) (`POM_URL`, `POM_SCM_URL`), [`DroidXRayMavenPublishPlugin.kt`](../build-logic/convention/src/main/kotlin/io/droidxray/buildlogic/DroidXRayMavenPublishPlugin.kt) (`DEFAULT_PROJECT_URL`), [`tools/mcp-stdio-bridge/package.json`](../tools/mcp-stdio-bridge/package.json) (`mcpName`, `homepage`, `repository`, `bugs`), [`server.json`](../server.json) (`name`, `websiteUrl`, `repository`, `icons`), repository variable `CANONICAL_REPOSITORY` (or the default slug in [`.github/workflows/release.yml`](../.github/workflows/release.yml)), npm Trusted Publisher settings, and documentation links **before** pushing the next release tag so immutable Maven POMs, Official MCP Registry records, and npm provenance attestations record the canonical slug.

---

## 3. Version Bump & Local Preflight Checklist

Never push a `v*` tag or publish artifacts without passing every gate against the exact release tree and confirming human release approval.

### Step 1: Update versions in lockstep

For target version `X.Y.Z` (or prerelease `X.Y.Z-alpha.1` / `X.Y.Z-beta.1` / `X.Y.Z-rc.1`):

1. **[`gradle.properties`](../gradle.properties)** — update `VERSION_NAME=X.Y.Z`.
2. **[`tools/mcp-stdio-bridge/package.json`](../tools/mcp-stdio-bridge/package.json)** — update `"version": "X.Y.Z"` and keep `"mcpName": "io.github.xuehua-s/droidxray"` aligned with [`server.json`](../server.json).
3. **[`tools/mcp-stdio-bridge/src/config.ts`](../tools/mcp-stdio-bridge/src/config.ts)** — update `BRIDGE_VERSION = "X.Y.Z"` (both `ci.yml` and `release.yml` enforce `droidxray-bridge --version == package.json:version == gradle.properties:VERSION_NAME`, plus `== git tag` on tag pushes).
4. **[`server.json`](../server.json)** — update top-level `"version": "X.Y.Z"`, `"packages"[0].version: "X.Y.Z"`, and `_meta["io.modelcontextprotocol.registry/publisher-provided"].androidArtifacts` coordinates (`io.github.xuehua-s:droidxray:X.Y.Z` / `droidxray-noop:X.Y.Z`), keeping `"name"` equal to `package.json` `"mcpName"` and `"description"` `<= 100` characters (enforced in both `ci.yml` and `release.yml`).
5. **`CHANGELOG.md`** — move `[Unreleased]` entries under `## [X.Y.Z] - YYYY-MM-DD` (the release workflow extracts this exact section for the GitHub Release body).
6. **`README.md`, `README.zh-CN.md` & `tools/mcp-stdio-bridge/README.md`** — update quickstart version coordinates on stable releases.

### Step 2: Run full offline verification (no credentials required)

```bash
# 1. Install locked workspace tooling
pnpm install --frozen-lockfile

# 2. Biome lint, TypeScript typecheck, Vite single-file build, and stdio-bridge tests
pnpm check

# 3. Inspect the exact npm tarball contents & size (~16 KB packed, zero runtime dependencies)
(cd tools/mcp-stdio-bridge && npm pack --dry-run)

# 4. Enforce <= 500 LOC atomic file ceiling across all business source files
python3 .agents/skills/atomic-development/scripts/check_file_lines.py

# 5. Clean local staging & run Kotlin/Android tests, BCV .api parity, < 2 KB Release zero-footprint & POM purity
rm -rf build/maven-staging
./gradlew check verifyReleaseZeroFootprint publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity
```

Confirm in the staging output (`build/maven-staging/`):
- `:droidxray` POM lists **only** `org.jetbrains.kotlin:kotlin-stdlib` and `androidx.startup:startup-runtime`.
- `:droidxray-noop` POM lists **only** `org.jetbrains.kotlin:kotlin-stdlib`.
- None of the `compileOnly` bridges (`okhttp`, `datastore`, `sqlite`, `mmkv`, `compose`) appear in either POM.

### Step 3: Commit, merge to `main`, and run a CI dry-run

Commit the release preparation (`chore(release): prepare vX.Y.Z`) and land on `main`. Run the **[Release workflow](../.github/workflows/release.yml)** via `workflow_dispatch` with `dry_run: true` (`gh workflow run release.yml -f dry_run=true`) to inspect the packaged workflow artifact (`droidxray-release-assets-<ver>-<attempt>`) and `SHA256SUMS.txt` before creating any Git tag. Dry-runs succeed without `MAVEN_GPG_PRIVATE_KEY` (`maven_signed=false`) and emit an advisory warning that `.asc` signatures are omitted.

---

## 4. Tag Push & Automated Release Pipeline (`.github/workflows/release.yml`)

Once `main` is green, PGP signing secrets are configured (see Section 6), and release approval is confirmed, create and push an annotated tag:

```bash
git checkout main && git pull --ff-only
git tag -a v0.1.0 -m "Release v0.1.0"
git push origin v0.1.0
```

Pushing `vX.Y.Z` on the canonical repository (`!github.event.repository.fork` and matching `CANONICAL_REPOSITORY` / `XueHua-s/DroidXRay`) triggers [`.github/workflows/release.yml`](../.github/workflows/release.yml) across three isolated jobs using SHA-pinned `node24` Actions:

1. **`verify-and-build` (`contents: read`)**:
   - Evaluates fork, `dry_run`, npm, and PGP signing gates (`should_publish`, `maven_signed`, `npm_publish_enabled`).
   - **Fail-closed PGP signing protection (`REQUIRE_MAVEN_SIGNING`)**: On non-dry-run `v*` tag pushes (`should_publish == 'true'`), `MAVEN_GPG_PRIVATE_KEY` is **required by default** (`vars.REQUIRE_MAVEN_SIGNING != 'false'`) so immutable GitHub Releases and npm versions are never published alongside an unsigned Maven Central bundle. Setting repository variable `REQUIRE_MAVEN_SIGNING=false` explicitly permits an unsigned GitHub/npm-only tag release (`maven_signed=false`) while emitting prominent warnings in the job summary and GitHub Release notes.
   - Verifies `vX.Y.Z` matches `gradle.properties` (`VERSION_NAME`), `tools/mcp-stdio-bridge/package.json` (`version`), `server.json` (`version` and `packages[0].version`), and `droidxray-bridge.mjs --version`, plus `package.json:mcpName == server.json:name`.
   - Cleans `build/maven-staging`, runs `check_file_lines.py`, `pnpm check`, and `./gradlew check verifyReleaseZeroFootprint publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity --no-daemon`.
   - Asserts every required Maven Central file (`.aar`, `.pom`, `-sources.jar`, `-javadoc.jar`, `.module`) plus `.md5` and `.sha1` sidecars (and all 10 detached `.asc` PGP signatures when `maven_signed=true`) for both `droidxray` and `droidxray-noop`.
   - Exercises the bridge test suite and an isolated offline consumer install of `droidxray-mcp-bridge-<ver>.tgz` on **Node.js 22** (`engines.node: ">=22.12.0"` minimum supported major).
   - Packages, checksums, and uploads 8 release assets (passing immutable `artifact-id` to downstream jobs with `digest-mismatch: error`):
     - `droidxray-<ver>.aar` & `droidxray-<ver>.pom`
     - `droidxray-noop-<ver>.aar` & `droidxray-noop-<ver>.pom`
     - `maven-central-staging-<ver>.zip` (strictly scoped to `<group-path>/{droidxray,droidxray-noop}/<ver>`, excluding `maven-metadata.xml*` and `*.asc.{md5,sha1,sha256,sha512}`)
     - `droidxray-bridge.mjs` (standalone executable CLI)
     - `droidxray-mcp-bridge-<ver>.tgz` (verified npm package tarball)
     - `SHA256SUMS.txt`
2. **`github-release` (`contents: write`, `actions: read`)**:
   - Verifies artifact digest (`actions/download-artifact` v8 `artifact-ids` + `digest-mismatch: error`) and `SHA256SUMS.txt`, extracts the `## [X.Y.Z]` section from `CHANGELOG.md`, marks `-alpha`/`-beta`/`-rc` tags as GitHub prereleases automatically, and publishes the GitHub Release with first-party `gh release` CLI (`GH_TOKEN: ${{ github.token }}` — no third-party action receives `contents: write`).
3. **`publish-npm` (`id-token: write`, `contents: read`, `actions: read`)**:
   - Runs only on canonical non-fork tag releases when repository variable `ENABLE_NPM_PUBLISH == 'true'` (npm Trusted Publishing via GitHub OIDC) **or** secret `NPM_TOKEN` is configured.
   - Verifies the exact SHA-256 and packed `publishConfig` (`https://registry.npmjs.org/`, `public`) of `droidxray-mcp-bridge-<ver>.tgz` built in `verify-and-build` (never rebuilds or runs lifecycle scripts during publication), publishes with `--provenance --access public` when the GitHub repository is public (automatically falling back to `--no-provenance` if the repository is still private, since public npm provenance attestations require a public source repo) to the matching npm dist-tag (`latest`, `alpha`, `beta`, or `rc`), and verifies a real external consumer install (`npm install droidxray-mcp-bridge@<ver>`) on **Node.js 22** in `/tmp`.

---

## 5. npm Publishing Configuration (`droidxray-mcp-bridge`)

| Version | npm `dist-tag` | Consumer Command |
| :--- | :--- | :--- |
| `0.1.0-alpha.1` | `alpha` | `npx -y droidxray-mcp-bridge@alpha` |
| `0.1.0-beta.1` | `beta` | `npx -y droidxray-mcp-bridge@beta` |
| `0.1.0-rc.1` | `rc` | `npx -y droidxray-mcp-bridge@rc` |
| `0.1.0` | `latest` | `npx -y droidxray-mcp-bridge` |

### Bootstrap & Trusted Publishing (Recommended — Zero Stored Token)

1. **First-time package creation on npm**: Because this is an unscoped top-level package, no npm organization is needed. If `droidxray-mcp-bridge` has never been published, publish the initial verified tarball once locally with npm 2FA (`npm publish ./droidxray-mcp-bridge-0.1.0.tgz --access public`).
2. **Configure [npm Trusted Publishing (OIDC)](https://docs.npmjs.com/trusted-publishers/)** in npm package settings:
   - **Repository**: `XueHua-s/DroidXRay` (update if transferred to an organization)
   - **Workflow filename**: `release.yml`
   - **GitHub Variable**: set repository variable `ENABLE_NPM_PUBLISH=true` in GitHub Settings → Secrets and variables → Actions → Variables.
   - No `NPM_TOKEN` secret is required when Trusted Publishing is active.
3. **Token fallback**: If OIDC Trusted Publishing is not yet configured, store a granular npm automation token scoped strictly to `droidxray-mcp-bridge` as repository secret `NPM_TOKEN`.

---

## 6. Sonatype Maven Central Portal Upload (`maven-central-staging-<ver>.zip`)

### Step 1: Configure PGP signing secrets (and optional signing gate variable) in GitHub Actions

Before tagging a Maven Central release, verify your Sonatype Central Portal namespace (`POM_GROUP_ID`, see Section 2), generate a GPG keypair, publish the public key to `keys.openpgp.org` and `keyserver.ubuntu.com`, and configure these repository secrets/variables in GitHub:

| Kind | Name | Purpose |
| :--- | :--- | :--- |
| **Secret** | `MAVEN_GPG_PRIVATE_KEY` | ASCII-armored PGP private key (`gpg --armor --export-secret-keys <KEY_ID>`) passed to Gradle as `ORG_GRADLE_PROJECT_signingInMemoryKey`. Required on `v*` tag pushes unless `REQUIRE_MAVEN_SIGNING=false`. |
| **Secret** | `MAVEN_GPG_PASSPHRASE` | Passphrase unlocking the PGP secret key (`ORG_GRADLE_PROJECT_signingInMemoryKeyPassword`). |
| **Secret** | `MAVEN_GPG_KEY_ID` | *(Optional)* PGP key ID (`ORG_GRADLE_PROJECT_signingInMemoryKeyId`). Accepts 8-char short IDs, `0x`-prefixed IDs, 16-char long IDs, or 40-char V4 fingerprints (`DroidXRayMavenPublishPlugin` automatically strips whitespace/`0x` and normalizes hex IDs > 8 chars to their trailing 8-char short ID). |
| **Variable** | `REQUIRE_MAVEN_SIGNING` | *(Optional, defaults to `true`)* Enforces `MAVEN_GPG_PRIVATE_KEY` on non-dry-run `v*` tag pushes. Only set to `false` if intentionally cutting a GitHub/npm-only preview without Central Portal upload. |
| **Variable** | `CANONICAL_REPOSITORY` | *(Optional, defaults to `XueHua-s/DroidXRay`)* Canonical `owner/repo` slug allowed to execute `github-release` and `publish-npm`. |

When `MAVEN_GPG_PRIVATE_KEY` is configured (`maven_signed=true`), `maven-central-staging-<ver>.zip` contains all 10 detached `.asc` PGP signatures alongside `.md5`, `.sha1`, `.sha256`, and `.sha512` checksums for every `.aar`, `.pom`, `-sources.jar`, `-javadoc.jar`, and `.module` file, with `maven-metadata.xml*` and `.asc.{md5,sha1,sha256,sha512}` excluded for clean Central Portal validation.

### Step 2: Upload the verified bundle to Central Portal

1. Download `maven-central-staging-<ver>.zip` and `SHA256SUMS.txt` from the GitHub Release (or workflow run artifacts) and verify integrity and all 10 `.asc` signatures:
   ```bash
   grep "maven-central-staging-" SHA256SUMS.txt | shasum -a 256 -c -
   unzip -Z1 maven-central-staging-0.1.0.zip | grep '\.asc$' | wc -l  # must equal 10
   ```
2. Upload via **Central Portal Web UI** or **REST API**:
   - **Web UI**: Sign in to [`https://central.sonatype.com/publishing`](https://central.sonatype.com/publishing), click **Publish Component**, enter Deployment Name `droidxray-0.1.0`, upload `maven-central-staging-0.1.0.zip`, wait for Central validation to reach **VALIDATED**, and click **Publish**.
   - **REST API (`curl`)**: Generate a Central Portal User Token, base64-encode `<username>:<token>`, and upload:
     ```bash
     BEARER="$(printf '%s:%s' "$CENTRAL_USERNAME" "$CENTRAL_TOKEN" | base64)"
     curl --fail --show-error -X POST \
       -H "Authorization: Bearer $BEARER" \
       -F "bundle=@maven-central-staging-0.1.0.zip;type=application/octet-stream" \
       "https://central.sonatype.com/api/v1/publisher/upload?name=droidxray-0.1.0&publishingType=USER_MANAGED"
     ```
     Then review and click **Publish** in the Central Portal dashboard (or use `publishingType=AUTOMATIC` once verified).

---

## 7. Official MCP Registry Publishing (`server.json`)

Publish the **[Official Model Context Protocol Registry](https://registry.modelcontextprotocol.io/)** entry **after** `droidxray-mcp-bridge@<ver>` is live on npm (Section 5). The registry verifies npm package ownership by fetching `tools/mcp-stdio-bridge/package.json` from `registry.npmjs.org` and confirming its top-level `"mcpName"` (`io.github.xuehua-s/droidxray`) matches [`server.json`](../server.json) `"name"`.

1. Install the official **`mcp-publisher`** CLI (see [modelcontextprotocol/registry](https://github.com/modelcontextprotocol/registry) or `brew install mcp-publisher`).
2. Authenticate, validate [`server.json`](../server.json) against schema `2025-12-11`, and publish from the repository root:

```bash
# 1. Authenticate with GitHub (verifies ownership of io.github.xuehua-s/*)
mcp-publisher login github

# 2. Validate server.json schema, description length (<= 100 chars), and package fields
mcp-publisher validate server.json

# 3. Publish after droidxray-mcp-bridge@<ver> is available on npm
mcp-publisher publish
```

---

## 8. Post-Release Readback & Recovery Rules

A green CI run is not completion proof until published coordinates are read back from public registries:

```bash
# 1. Verify npm registry integrity, mcpName, & npx execution
npm view droidxray-mcp-bridge@0.1.0 version mcpName dist.integrity
npx -y droidxray-mcp-bridge@0.1.0 --version

# 2. Verify Official MCP Registry indexing
curl -fsS "https://registry.modelcontextprotocol.io/v0/servers?search=io.github.xuehua-s/droidxray" | jq '.servers[] | {name: .server.name, version: .server.version}'

# 3. Verify Maven Central sync (typically 10–30 minutes after Central Portal publish)
curl -fsSI https://repo1.maven.org/maven2/io/github/xuehua-s/droidxray/0.1.0/droidxray-0.1.0.pom
curl -fsSI https://repo1.maven.org/maven2/io/github/xuehua-s/droidxray-noop/0.1.0/droidxray-noop-0.1.0.pom

# 4. Verify JitPack multi-module build (configured via root jitpack.yml with OpenJDK 21 + Node 22 + pnpm)
curl -fsSI https://jitpack.io/com/github/XueHua-s/DroidXRay/droidxray/v0.1.0/droidxray-v0.1.0.pom
curl -fsSI https://jitpack.io/com/github/XueHua-s/DroidXRay/droidxray-noop/v0.1.0/droidxray-noop-v0.1.0.pom
```

### JitPack Multi-Module Coordinates (`jitpack.yml`)

[`jitpack.yml`](../jitpack.yml) provisions OpenJDK 21, Node.js 22 (`glibc-217` fallback compatible with legacy JitPack containers), and locked `pnpm`, builds the embedded Web Console (`assets/droidxray/index.html.gzip <= 180 KB`), and publishes `:droidxray` and `:droidxray-noop` without running sample-app tasks. When `JITPACK=true`, [`DroidXRayMavenPublishPlugin.kt`](../build-logic/convention/src/main/kotlin/io/droidxray/buildlogic/DroidXRayMavenPublishPlugin.kt) automatically switches `groupId` to `com.github.XueHua-s.DroidXRay` (keeping `POM_GROUP_ID=io.github.xuehua-s` untouched for Maven Central):

```kotlin
// settings.gradle.kts
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven("https://jitpack.io")
    }
}

// app/build.gradle.kts
dependencies {
    debugImplementation("com.github.XueHua-s.DroidXRay:droidxray:v0.1.0")
    releaseImplementation("com.github.XueHua-s.DroidXRay:droidxray-noop:v0.1.0")
}
```

- **Never mutate or force-move a published `vX.Y.Z` tag**: npm and Maven Central versions are immutable.
- **Partial failure recovery**: If `verify-and-build` succeeded, both `github-release` (`gh release view` / `edit` + `upload --clobber`) and `publish-npm` (`sha512` registry integrity check before `npm publish`) are idempotent on job re-run. If a defect is found in published artifacts, fix forward by releasing `X.Y.(Z+1)`.
