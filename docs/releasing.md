# Releasing DroidXRay

This runbook documents DroidXRay's **Plan A branching strategy** (`develop` + protected release-only `main` + on-demand `release/0.x` maintenance branches), single-command lockstep version bumping, and **zero-click multi-registry CI/CD release pipeline** (GitHub Releases, JitPack warm-up, Maven Central REST API, npm OIDC Trusted Publishing, and Official MCP Registry OIDC).

---

## 1. Plan A Branching Strategy & Protection Rules

DroidXRay separates daily integration from published stable releases so `main` always reflects the latest verified, released state:

| Branch | Purpose | Branched From | Merges Into | Protection / CI Ruleset | Release Trigger |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`develop`** | Default integration branch for daily development, feature/fix/docs PRs, and automated Dependabot updates ([`.github/dependabot.yml`](../.github/dependabot.yml) `target-branch: "develop"`). Bleeding-edge JitPack builds track `develop-SNAPSHOT`. | `main` | `main` (via Release PR) | **`Protect develop (Integration Branch)`**: no deletion, no force-push, required CI checks (`Web Console, Stdio Bridge & Hygiene Gates` + `Android Build, Zero-Footprint & Maven Purity`). | None (CI only; manual `workflow_dispatch` dry-run available) |
| **`main`** | **Release-only stable branch.** Strictly tracks verified, published stable releases. Never receives direct feature, bugfix, or Dependabot PRs. | — | `develop` (post-release sync) | **`Protect main (Release-Only Stable)`**: no deletion, no force-push, **PR-only**, required CI checks (`Web Console, Stdio Bridge & Hygiene Gates` + `Android Build, Zero-Footprint & Maven Purity`). | **Automatic zero-click** when a merged Release PR bumps `VERSION_NAME` to an untagged SemVer |
| **`feat/*`, `fix/*`, `docs/*`, `chore/*`** | Short-lived contributor and maintainer working branches. | `develop` | `develop` | Validated by [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) on PR open/sync. | None |
| **`release/0.x`** | **On-demand maintenance branches** for critical security or compatibility backports to an older minor series after `develop` moves ahead (e.g., `release/0.1` once `develop` targets `0.2.x`). | Stable tag `v0.x.y` | Cherry-pick fixes back to `develop` if applicable | Validated by [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (`branches: [main, develop, 'release/*']`). | Annotated tag push `v0.x.(y+1)` triggers `release.yml` |

> [!IMPORTANT]
> **Release PRs from `develop` → `main` MUST use "Create a merge commit" — NEVER Squash & Merge (and never Rebase & Merge).**
> Squashing or rebasing rewrites commit SHAs and breaks Git ancestry between `develop` and `main`, causing repeated merge conflicts on every subsequent release and preventing clean `main` → `develop` sync-back.

---

## 2. Distribution Channels & Architectural Rationale

| Artifact | Public Target | Purpose |
| :--- | :--- | :--- |
| `io.github.xuehua-s:droidxray` / `com.github.XueHua-s.DroidXRay:droidxray` | **Maven Central** + **JitPack** + **GitHub Releases** | Android Debug runtime AAR (`<= 350 KB`) embedding the MCP Streamable HTTP server (`/mcp`) and single-file Web Console (`index.html.gzip <= 180 KB`). |
| `io.github.xuehua-s:droidxray-noop` / `com.github.XueHua-s.DroidXRay:droidxray-noop` | **Maven Central** + **JitPack** + **GitHub Releases** | Zero-footprint Android Release stub AAR (`< 2 KB` R8 DEX delta, 100% byte-identical `.api` surface, zero permissions/components). |
| `droidxray-mcp-bridge` | **npm Registry** + **GitHub Releases** | Zero-dependency Node.js (`>= 22.12.0`) ESM CLI (`~23 KB`) bridging MCP `stdio` to DroidXRay's Streamable HTTP endpoint. |
| `io.github.XueHua-s/droidxray` ([`server.json`](../server.json)) | **Official MCP Registry** | Canonical MCP server metadata linking `droidxray-mcp-bridge` (`mcpName`) to the Official Model Context Protocol Registry (`registry.modelcontextprotocol.io`). Note: Official MCP Registry enforces exact GitHub username casing (`io.github.XueHua-s/*`), whereas Maven Central `groupId` (`io.github.xuehua-s`) remains strictly lowercase. |
| [`site/`](../site/) (`https://droidxray.pages.dev/`) | **Cloudflare Pages** *(+ legacy GitHub Pages redirects)* | Standalone static documentation site built via `node scripts/build-site.mjs` (`_site/`), serving root `/llms.txt`, `/llms-full.txt`, `/server.json`, and `site/_headers`. Legacy GitHub Pages ([`.github/workflows/pages.yml`](../.github/workflows/pages.yml)) deploys lightweight canonical redirect stubs to `https://droidxray.pages.dev/`. |

### Why publish `droidxray-mcp-bridge` to npm while `:droidxray` ships via Maven Central?

- **Android host apps consume Gradle coordinates**: Android developers add `debugImplementation("io.github.xuehua-s:droidxray:<ver>")` and `releaseImplementation("io.github.xuehua-s:droidxray-noop:<ver>")` from Maven Central (with raw `.aar`/`.pom` assets also attached to GitHub Releases for offline/air-gapped consumers).
- **AI coding agents consume `npx` on the developer workstation**: Even though DroidXRay runs an in-process MCP Streamable HTTP server (`/mcp`) directly on the Android device, publishing `droidxray-mcp-bridge` to npm enables:
  1. **Zero-clone onboarding**: Developers run `npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp` directly in Claude Code, Cursor, Windsurf, or Claude Desktop without cloning this monorepo or installing `pnpm`.
  2. **USB `adb forward` & crash-surviving session recovery**: Unlike a bare HTTP URL, `droidxray-bridge` automatically refreshes `adb forward tcp:<port> tcp:<port>` (including multi-device `--serial`) and transparently replays the MCP `initialize` handshake whenever the debugged Android process crashes, restarts, or reinstalls.

The root workspace (`droidxray-monorepo`), `@droidxray/web-console` (compiled and gzipped inside `:droidxray`), `:sample-app`, and `:sample-barebone` are **never** published as standalone packages.

---

## 3. Single-Place Maven Coordinates, Namespace Ownership & Org Migration Checklist

All Maven coordinates and POM repository metadata live in **[`gradle.properties`](../gradle.properties)** and flow automatically into [`DroidXRayMavenPublishPlugin.kt`](../build-logic/convention/src/main/kotlin/io/droidxray/buildlogic/DroidXRayMavenPublishPlugin.kt):

```properties
VERSION_NAME=0.1.1
POM_GROUP_ID=io.github.xuehua-s
POM_URL=https://github.com/XueHua-s/DroidXRay
POM_SCM_URL=https://github.com/XueHua-s/DroidXRay
```

- `POM_SCM_CONNECTION` (`scm:git:https://github.com/<owner>/<repo>.git`) and `POM_SCM_DEV_CONNECTION` (`scm:git:ssh://git@github.com/<owner>/<repo>.git`) are derived automatically from `POM_SCM_URL` (and can be overridden via `-P` or `ORG_GRADLE_PROJECT_*`).

### Sonatype Central Portal Namespace Ownership

> [!IMPORTANT]
> Sonatype Central Portal enforces strict 1:1 ownership between `io.github.<owner>` Maven `groupId` namespaces and the corresponding GitHub user or organization (`https://github.com/<owner>`):
>
> - **Current default (`POM_GROUP_ID=io.github.xuehua-s`)**: Matches `github.com/XueHua-s/DroidXRay` and is automatically verified under the personal GitHub account.
> - **Future organization namespace (`POM_GROUP_ID=io.github.<org>`)**: If the repository is transferred to a branded GitHub organization (e.g., `github.com/droidxray/DroidXRay`), verify `io.github.<org>` in Central Portal (`https://central.sonatype.com/publishing/namespaces`) before cutting the next release.
> - **Unscoped npm package**: `droidxray-mcp-bridge` is a top-level unscoped npm package, so its npm identifier stays completely stable across any GitHub organization transfer.

### Future GitHub Organization Migration Checklist (`XueHua-s/DroidXRay` → `<org>/DroidXRay`)

Complete **every** item below before merging the first release PR after transferring the repository so immutable Maven POMs, npm OIDC provenance attestations, and Official MCP Registry entries record the canonical slug:

- [ ] **GitHub Actions Variable**: Update repository variable `CANONICAL_REPOSITORY` from `XueHua-s/DroidXRay` to `<org>/DroidXRay`, and update the fallback default in [`.github/workflows/release.yml`](../.github/workflows/release.yml).
- [ ] **Sonatype Central Portal Namespace**: Verify `io.github.<org>` in Central Portal (`https://central.sonatype.com/publishing/namespaces`) and confirm `CENTRAL_USERNAME` / `CENTRAL_TOKEN` belong to an account authorized for the new namespace.
- [ ] **Gradle & Maven Coordinates**: Update `POM_GROUP_ID` (e.g., `io.github.<org>`), `POM_URL`, and `POM_SCM_URL` in [`gradle.properties`](../gradle.properties), plus `PUBLISHED_GROUP_ID`, `DEFAULT_JITPACK_GROUP_ID`, and `DEFAULT_PROJECT_URL` in [`DroidXRayMavenPublishPlugin.kt`](../build-logic/convention/src/main/kotlin/io/droidxray/buildlogic/DroidXRayMavenPublishPlugin.kt).
- [ ] **npm Trusted Publisher**: Update the Trusted Publisher **Repository** slug for `droidxray-mcp-bridge` on npmjs.com to `<org>/DroidXRay` (workflow filename stays `release.yml`).
- [ ] **Official MCP Registry & Bridge Metadata**: Update [`tools/mcp-stdio-bridge/package.json`](../tools/mcp-stdio-bridge/package.json) (`mcpName`, `homepage`, `repository`, `bugs`) and [`server.json`](../server.json) (`name`, `websiteUrl`, `repository.url`, `icons`, and `_meta["io.modelcontextprotocol.registry/publisher-provided"].androidArtifacts`) so `package.json:mcpName == server.json:name` (e.g., `io.github.<org>/droidxray` if migrating the MCP Registry namespace).
- [ ] **Docs, Plugins & Compare Links**: Update [`README.md`](../README.md), [`README.zh-CN.md`](../README.zh-CN.md), [`CHANGELOG.md`](../CHANGELOG.md) compare URLs, `.claude-plugin/` manifests, [`skills/droidxray-debug/SKILL.md`](../skills/droidxray-debug/SKILL.md), and `site/` links, then verify with `pnpm release:bump:check`.

---

## 4. 1-Command Version Bump & Zero-Click Release Workflow

Never bump versions on `main` directly or publish without passing every verification gate and confirming human release approval.

### Step 1: Bump versions in lockstep on `develop`

DroidXRay ships a zero-dependency lockstep bumper (`scripts/bump-version.mjs`) wired to `pnpm release:bump` and `pnpm release:bump:check`:

```bash
# 1. Start from an up-to-date develop branch
git checkout develop && git pull --ff-only

# 2. Preview all lockstep changes without modifying any files
node scripts/bump-version.mjs X.Y.Z --dry-run

# 3. Apply lockstep bump (supports stable X.Y.Z or prerelease X.Y.Z-alpha.1 / -beta.1 / -rc.1)
pnpm release:bump X.Y.Z
```

`pnpm release:bump X.Y.Z` atomically updates version parity across:
- [`gradle.properties`](../gradle.properties) (`VERSION_NAME`)
- [`tools/mcp-stdio-bridge/package.json`](../tools/mcp-stdio-bridge/package.json) (`version`) & [`tools/mcp-stdio-bridge/src/config.ts`](../tools/mcp-stdio-bridge/src/config.ts) (`BRIDGE_VERSION`)
- [`web-console/package.json`](../web-console/package.json)
- [`server.json`](../server.json) (`version`, `packages[0].version`, and `_meta["io.modelcontextprotocol.registry/publisher-provided"].androidArtifacts`)
- `.claude-plugin/plugin.json` & `.claude-plugin/marketplace.json`
- Runtime/plugin defaults (`McpJsonRpcEngine.kt` & `McpServerConfig.kt` `DEFAULT_SERVER_VERSION`, `DroidXRayMavenPublishPlugin.kt` `DEFAULT_VERSION`)
- Quickstart & skill version references (`README.md`, `README.zh-CN.md`, `tools/mcp-stdio-bridge/README.md`, `skills/droidxray-debug/SKILL.md`, `site/`)
- [`CHANGELOG.md`](../CHANGELOG.md): scaffolds `## [X.Y.Z] - YYYY-MM-DD` and updates compare links while preserving all historical releases (`0.1.0`, `0.1.1`) and [`SECURITY.md`](../SECURITY.md)

Next, move curated `[Unreleased]` entries under `## [X.Y.Z] - YYYY-MM-DD` in [`CHANGELOG.md`](../CHANGELOG.md) (the release workflow extracts this section verbatim for the GitHub Release body and rejects empty sections on non-dry-run releases), then confirm zero drift:

```bash
pnpm release:bump:check
```

### Step 2: Run full offline verification (no credentials required)

```bash
# 1. Install locked workspace tooling
pnpm install --frozen-lockfile

# 2. Verify cross-manifest version & mcpName parity
pnpm release:bump:check

# 3. Biome lint, TypeScript typecheck, Vite single-file build, stdio-bridge tests & static site build
pnpm check && pnpm site:build

# 4. Inspect exact npm tarball contents & size (~16 KB packed, zero runtime dependencies)
(cd tools/mcp-stdio-bridge && npm pack --dry-run)

# 5. Enforce <= 500 LOC atomic file ceiling across all business source files
python3 .agents/skills/atomic-development/scripts/check_file_lines.py

# 6. Clean local staging & run Kotlin/Android tests, BCV .api parity, < 2 KB Release zero-footprint & POM purity
rm -rf build/maven-staging
./gradlew check verifyReleaseZeroFootprint publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity
```

Confirm in `build/maven-staging/`:
- `:droidxray` POM lists **only** `org.jetbrains.kotlin:kotlin-stdlib` and `androidx.startup:startup-runtime`.
- `:droidxray-noop` POM lists **only** `org.jetbrains.kotlin:kotlin-stdlib`.
- Zero `compileOnly` bridges (`okhttp`, `datastore`, `sqlite`, `mmkv`, `compose`) appear in either POM.

### Step 3: Commit on `develop` & optional CI dry-run

Commit the prepared release on `develop` (or via a `chore/prepare-vX.Y.Z` PR targeting `develop`):

```bash
git commit -m "chore(release): prepare vX.Y.Z"
git push origin develop
```

Optional pre-merge CI dry-run (verifies all gates and uploads `droidxray-release-assets-<ver>-<attempt>` + `SHA256SUMS.txt` without creating a tag or publishing):

```bash
gh workflow run release.yml --ref develop -f dry_run=true
```

### Step 4: Merge Release PR (`develop` → `main`) to trigger zero-click release

1. Open a Pull Request from **`develop` → `main`** (e.g., `chore(release): release vX.Y.Z`).
2. Wait for both required CI status checks on `main` (`Web Console, Stdio Bridge & Hygiene Gates` and `Android Build, Zero-Footprint & Maven Purity`) to pass.
3. After explicit human release approval, click **Create a merge commit** (**never Squash & Merge**!).
4. Merging the bumped `VERSION_NAME` onto `main` automatically starts [`.github/workflows/release.yml`](../.github/workflows/release.yml) — creating tag `vX.Y.Z`, publishing the GitHub Release, warming up JitPack, uploading to Maven Central (`AUTOMATIC`), publishing `droidxray-mcp-bridge` to npm via OIDC `--provenance`, and publishing to the Official MCP Registry via GitHub OIDC.

### Step 5: Sync the release merge commit back to `develop`

Keep `develop` aligned with the merge commit created on `main`:

```bash
git fetch origin
git checkout develop && git merge --ff-only origin/main && git push origin develop
# If develop already received newer commits, use `git merge --no-ff origin/main` instead of `--ff-only`.
```

### On-Demand Maintenance Hotfix (`release/0.x`)

When patching an older minor line without pulling unreleased `develop` features:

```bash
git checkout -b release/0.1 v0.1.1
git cherry-pick <fix-commit-sha>
pnpm release:bump 0.1.<patch>
# Update CHANGELOG.md, run offline verification (Step 2)
git commit -m "chore(release): prepare v0.1.<patch>"
git push -u origin release/0.1                  # Verify ci.yml passes on release/0.1
git tag -a v0.1.<patch> -m "Release v0.1.<patch>"
git push origin v0.1.<patch>                    # Triggers release.yml via push: tags: ['v*']
```

---

## 5. Automated Zero-Click Release Pipeline (`.github/workflows/release.yml`)

[`.github/workflows/release.yml`](../.github/workflows/release.yml) uses SHA-pinned GitHub Actions with strict least-privilege permissions (`id-token: write` is granted **only** to `publish-npm` and `publish-mcp-registry`, never top-level).

### Triggers

- **`push` to `main`** (path-filtered to `gradle.properties`, `tools/mcp-stdio-bridge/package.json`, `server.json`, `CHANGELOG.md`): Zero-click path after merging a Release PR from `develop` → `main`.
- **`push` of `v*` tags**: Manual tag releases and `release/0.x` maintenance branch hotfixes.
- **`workflow_dispatch`** (`dry_run: true` by default): Safe manual build & asset verification without publishing.

### Job Dependency Graph

```text
detect-release
  └─► verify-and-build
        └─► github-release (creates tag vX.Y.Z + 8 assets + JitPack warm-up)
              ├──► publish-maven-central (Sonatype Central Portal AUTOMATIC API)
              └──► publish-npm (OIDC Trusted Publishing --provenance + Node 22 readback)
                     └─► publish-mcp-registry (mcp-publisher login github-oidc + readback)
```

### Job-by-Job Behavior

1. **`detect-release` (`contents: read`)**:
   - Validates canonical repository (`!github.event.repository.fork` and `github.repository == (vars.CANONICAL_REPOSITORY || 'XueHua-s/DroidXRay')`) and validates `VERSION_NAME` SemVer format (`^[0-9]+\.[0-9]+\.[0-9]+(-(alpha|beta|rc)(\.[0-9]+)?)?$`).
   - On **`push` to `main`**: runs `git ls-remote --tags origin "refs/tags/v${VERSION_NAME}"`. If `vX.Y.Z` **already exists**, outputs `should_run=false` and exits cleanly (preventing non-release edits on `main` from re-running releases). If untagged, outputs `should_run=true`, `should_publish=true`, `create_tag=true`, `tag=vX.Y.Z`.
   - On **`push` tags `v*`**: asserts tag equals `v${VERSION_NAME}`, outputs `should_run=true`, `should_publish=true`, `create_tag=false`.
   - On **`workflow_dispatch`**: outputs `should_run=true`, `should_publish=false` when `dry_run=true`.
2. **`verify-and-build` (`contents: read`, `needs: [detect-release]`)**:
   - Enforces fail-closed PGP signing: on non-dry-run releases (`should_publish == 'true'`), `MAVEN_GPG_PRIVATE_KEY` is required by default (`vars.REQUIRE_MAVEN_SIGNING != 'false'`) so immutable GitHub/npm releases never ship alongside an unsigned Maven Central bundle.
   - Runs `pnpm release:bump:check`, asserts a non-empty `## [X.Y.Z]` section in [`CHANGELOG.md`](../CHANGELOG.md) on non-dry-run releases, runs `check_file_lines.py`, `pnpm check`, and `./gradlew check verifyReleaseZeroFootprint publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity --no-daemon`.
   - Asserts all 10 Maven Central files (`.aar`, `.pom`, `-sources.jar`, `-javadoc.jar`, `.module` for both `:droidxray` and `:droidxray-noop`) plus `.md5`/`.sha1` sidecars and all 10 `.asc` PGP signatures (when `maven_signed=true`), builds `maven-central-staging-<ver>.zip` (excluding `maven-metadata.xml*` and `*.asc.{md5,sha1,sha256,sha512}`), runs the Node 22 (`>= 22.12.0`) consumer install check on `droidxray-mcp-bridge-<ver>.tgz`, generates `SHA256SUMS.txt`, and uploads all 8 verified release assets passing immutable `artifact-id` (`digest-mismatch: error`) downstream:
     - `droidxray-<ver>.aar` & `droidxray-<ver>.pom`
     - `droidxray-noop-<ver>.aar` & `droidxray-noop-<ver>.pom`
     - `maven-central-staging-<ver>.zip`
     - `droidxray-bridge.mjs`
     - `droidxray-mcp-bridge-<ver>.tgz`
     - `SHA256SUMS.txt`
3. **`github-release` (`contents: write`, `actions: read`, `needs: [detect-release, verify-and-build]`)**:
   - Verifies artifact digest and `SHA256SUMS.txt`, extracts `## [X.Y.Z]` notes from [`CHANGELOG.md`](../CHANGELOG.md), marks `-alpha`/`-beta`/`-rc` versions as prereleases automatically, and publishes via first-party `gh release` CLI (`GH_TOKEN: ${{ github.token }}`).
   - When `create_tag == 'true'` (`push` to `main`), atomically creates tag `vX.Y.Z` on `$GITHUB_SHA` via `gh release create ... --target "$GITHUB_SHA"` (zero PAT needed, avoids recursive `GITHUB_TOKEN` tag triggers). When `create_tag == 'false'`, verifies the existing tag with `--verify-tag`.
   - Fires a non-blocking **JitPack warm-up** request against `jitpack.io` for both `droidxray` and `droidxray-noop` POMs so JitPack starts building `vX.Y.Z` immediately.
4. **`publish-maven-central` (`actions: read`, `contents: read`, `needs: [detect-release, verify-and-build, github-release]`)**:
   - Runs in parallel with `publish-npm` when `should_publish == 'true'`, `maven_signed == 'true'`, and `vars.ENABLE_MAVEN_CENTRAL_PUBLISH == 'true'` (fails fast with a clear message if `CENTRAL_USERNAME` or `CENTRAL_TOKEN` is unset when enabled).
   - **Idempotent pre-check**: sends `HEAD` requests to `repo1.maven.org` for both `droidxray` and `droidxray-noop` POMs; exits `0` cleanly if both already exist (`200`).
   - Downloads `maven-central-staging-<ver>.zip` by immutable `artifact-id`, verifies SHA-256 and 10 `.asc` entries, uploads via `POST https://central.sonatype.com/api/v1/publisher/upload?name=droidxray-<ver>&publishingType=AUTOMATIC` (credentials never logged), and polls **`POST`** `https://central.sonatype.com/api/v1/publisher/status?id=<deploymentId>` every 15 seconds (up to 15 minutes) until `deploymentState` reaches `PUBLISHED` or `PUBLISHING` (failing fast on `FAILED` with `.errors`), writing the Deployment ID and final state to `$GITHUB_STEP_SUMMARY`.
5. **`publish-npm` (`id-token: write`, `actions: read`, `contents: read`, `needs: [detect-release, verify-and-build, github-release]`)**:
   - Runs in parallel with `publish-maven-central` when `should_publish == 'true'` and `vars.ENABLE_NPM_PUBLISH == 'true'` (OIDC Trusted Publishing) or `secrets.NPM_TOKEN` is set.
   - Ensures npm `>= 11.5.1` on Node 24 for OIDC Trusted Publishing, verifies tarball SHA-256, `publishConfig`, and `sha512` registry idempotency, publishes with `--provenance --access public --ignore-scripts` (automatically falling back to `--no-provenance` if the repository is private) to the matching dist-tag (`latest`, `alpha`, `beta`, or `rc`), and runs a live consumer `npm install` verification on **Node.js 22**.
6. **`publish-mcp-registry` (`id-token: write`, `contents: read`, `needs: [detect-release, verify-and-build, publish-npm]`)**:
   - Runs after `publish-npm` succeeds when `should_publish == 'true'` and `vars.ENABLE_MCP_REGISTRY_PUBLISH == 'true'`.
   - Downloads the pinned, SHA-256-verified official `mcp-publisher` binary (`v1.8.41` Linux amd64), runs `mcp-publisher validate server.json`, authenticates passwordlessly via `mcp-publisher login github-oidc`, publishes with `mcp-publisher publish --skip-existing --retry-timeout 5m server.json`, and verifies readback from `https://registry.modelcontextprotocol.io/v0.1/servers?search=droidxray`.

---

## 6. GitHub Actions Secrets & Repository Variables Reference

Configure these under **GitHub Repository Settings → Secrets and variables → Actions**.

### Repository Secrets

| Secret | Required? | Used By | Purpose |
| :--- | :--- | :--- | :--- |
| `MAVEN_GPG_PRIVATE_KEY` | **Required** on releases *(unless `REQUIRE_MAVEN_SIGNING=false`)* | `verify-and-build` | ASCII-armored PGP private key (`gpg --armor --export-secret-keys <KEY_ID>`) passed as `ORG_GRADLE_PROJECT_signingInMemoryKey`. Publish the corresponding public key to `keys.openpgp.org` and `keyserver.ubuntu.com`. |
| `MAVEN_GPG_PASSPHRASE` | **Required** with `MAVEN_GPG_PRIVATE_KEY` | `verify-and-build` | Passphrase unlocking the PGP private key (`ORG_GRADLE_PROJECT_signingInMemoryKeyPassword`). |
| `MAVEN_GPG_KEY_ID` | Optional | `verify-and-build` | PGP key ID (`ORG_GRADLE_PROJECT_signingInMemoryKeyId`). Accepts 8-char short IDs, `0x`-prefixed IDs, 16-char long IDs, or 40-char V4 fingerprints (normalized automatically by `DroidXRayMavenPublishPlugin`). |
| `CENTRAL_USERNAME` | **Required** when `ENABLE_MAVEN_CENTRAL_PUBLISH=true` | `publish-maven-central` | Sonatype Central Portal User Token **username** (generated at `https://central.sonatype.com/account` → *Generate User Token*). Never printed in logs. |
| `CENTRAL_TOKEN` | **Required** when `ENABLE_MAVEN_CENTRAL_PUBLISH=true` | `publish-maven-central` | Sonatype Central Portal User Token **password/secret** paired with `CENTRAL_USERNAME` for Bearer upload & status polling. Never printed in logs. |
| `NPM_TOKEN` | *Optional legacy fallback* | `publish-npm` | Only needed if not using passwordless npm OIDC Trusted Publishing (`ENABLE_NPM_PUBLISH=true`). Granular automation token scoped strictly to `droidxray-mcp-bridge`. |

### Repository Variables

| Variable | Default | Used By | Purpose |
| :--- | :--- | :--- | :--- |
| `REQUIRE_MAVEN_SIGNING` | `true` | `verify-and-build` | Fail-closed guard requiring `MAVEN_GPG_PRIVATE_KEY` on non-dry-run releases. Set to `false` only if intentionally cutting an unsigned GitHub/npm-only preview. |
| `ENABLE_NPM_PUBLISH` | `false` | `publish-npm` | Set to `true` to enable passwordless **npm Trusted Publishing (OIDC)** with `--provenance` (`XueHua-s/DroidXRay` + workflow `release.yml` configured on npmjs.com). |
| `ENABLE_MAVEN_CENTRAL_PUBLISH` | `false` | `publish-maven-central` | Set to `true` to enable automated Sonatype Central Portal `AUTOMATIC` upload and status polling using `CENTRAL_USERNAME` / `CENTRAL_TOKEN`. |
| `ENABLE_MCP_REGISTRY_PUBLISH` | `false` | `publish-mcp-registry` | Set to `true` to enable automated Official MCP Registry publishing via `mcp-publisher login github-oidc` after `publish-npm` completes. |
| `CANONICAL_REPOSITORY` | `XueHua-s/DroidXRay` | `detect-release` & publish jobs | Canonical `owner/repo` slug permitted to execute publish jobs (prevents accidental publishing from forks). Update if transferred to a GitHub organization. |

### One-Time Registry Bootstrap & Manual Fallbacks

- **npm dist-tag mapping**: `0.1.1-alpha.1` → `alpha`, `0.1.1-beta.1` → `beta`, `0.1.1-rc.1` → `rc`, `0.1.1` → `latest`. To enable zero-token OIDC Trusted Publishing on npmjs.com (`droidxray-mcp-bridge` → Settings → Trusted Publishers), bind **Repository** `XueHua-s/DroidXRay` and **Workflow filename** `release.yml`, then set `ENABLE_NPM_PUBLISH=true`.
- **Sonatype Central Portal manual fallback**: If `ENABLE_MAVEN_CENTRAL_PUBLISH` is disabled, download `maven-central-staging-0.1.1.zip` and `SHA256SUMS.txt` from the GitHub Release, verify checksums and 10 `.asc` entries (`unzip -Z1 maven-central-staging-0.1.1.zip | grep '\.asc$' | wc -l`), and upload via `https://central.sonatype.com/publishing` Web UI or:
  ```bash
  BEARER="$(printf '%s:%s' "$CENTRAL_USERNAME" "$CENTRAL_TOKEN" | base64)"
  curl --fail --show-error -X POST \
    -H "Authorization: Bearer $BEARER" \
    -F "bundle=@maven-central-staging-0.1.1.zip;type=application/octet-stream" \
    "https://central.sonatype.com/api/v1/publisher/upload?name=droidxray-0.1.1&publishingType=AUTOMATIC"
  ```
- **Official MCP Registry local CLI fallback**: If running manually after npm publication, install `mcp-publisher` and run:
  ```bash
  mcp-publisher login github
  mcp-publisher validate server.json
  mcp-publisher publish --skip-existing server.json
  ```

---

## 7. Post-Release Readback, JitPack Coordinates & Recovery Rules

A green workflow run is not final until published coordinates are verified from public registries:

```bash
# 1. Verify npm registry integrity, mcpName, provenance & npx execution
npm view droidxray-mcp-bridge@0.1.1 version mcpName dist.integrity
npx -y droidxray-mcp-bridge@0.1.1 --version

# 2. Verify Official MCP Registry indexing
curl -fsS "https://registry.modelcontextprotocol.io/v0.1/servers?search=droidxray" | jq '.servers[] | {name: .server.name, version: .server.version}'

# 3. Verify Maven Central sync (typically 10–30 minutes after Central Portal PUBLISHED)
curl -fsSI https://repo1.maven.org/maven2/io/github/xuehua-s/droidxray/0.1.1/droidxray-0.1.1.pom
curl -fsSI https://repo1.maven.org/maven2/io/github/xuehua-s/droidxray-noop/0.1.1/droidxray-noop-0.1.1.pom

# 4. Verify JitPack multi-module build (root jitpack.yml: OpenJDK 21 + Node 22 + pnpm)
curl -fsSI https://jitpack.io/com/github/XueHua-s/DroidXRay/droidxray/v0.1.1/droidxray-v0.1.1.pom
curl -fsSI https://jitpack.io/com/github/XueHua-s/DroidXRay/droidxray-noop/v0.1.1/droidxray-noop-v0.1.1.pom
```

### JitPack Multi-Module Coordinates (`jitpack.yml`)

[`jitpack.yml`](../jitpack.yml) provisions OpenJDK 21, Node.js 22 (`glibc-217` fallback compatible with JitPack containers), and locked `pnpm`, builds the embedded Web Console (`assets/droidxray/index.html.gzip <= 180 KB`), and publishes `:droidxray` and `:droidxray-noop` under `com.github.XueHua-s.DroidXRay` when `JITPACK=true` (leaving `POM_GROUP_ID=io.github.xuehua-s` untouched for Maven Central):

```kotlin
// settings.gradle.kts
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven("https://jitpack.io")
    }
}

// app/build.gradle.kts — pinned release tag (or use `develop-SNAPSHOT` for bleeding-edge develop builds)
dependencies {
    debugImplementation("com.github.XueHua-s.DroidXRay:droidxray:v0.1.1")
    releaseImplementation("com.github.XueHua-s.DroidXRay:droidxray-noop:v0.1.1")
}
```

### Immutability & Partial Failure Recovery

- **Never mutate or force-move a published `vX.Y.Z` tag**: Maven Central and npm versions are strictly immutable.
- **Idempotent job re-runs**: If a downstream job fails transiently after `verify-and-build` succeeds, re-running failed jobs in GitHub Actions is safe across all four publishers: `github-release` (`gh release view` / `edit` + `upload --clobber`), `publish-maven-central` (`HEAD` check on `repo1.maven.org`), `publish-npm` (`sha512` registry integrity check), and `publish-mcp-registry` (`--skip-existing`).
- **Fix forward**: If a defect is discovered in already-published artifacts, fix it on `develop` (or `release/0.x`) and release `X.Y.(Z+1)`.
