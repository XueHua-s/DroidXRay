# Releasing DroidXRay

This runbook documents how maintainers verify, tag, and publish **DroidXRay** across its three public distribution channels while keeping development workspaces and sample apps strictly private.

---

## 1. Distribution Channels & Architectural Rationale

| Artifact | Public Target | Purpose |
| :--- | :--- | :--- |
| `io.github.droidxray:droidxray` | **Maven Central** + **GitHub Releases** | Android Debug runtime AAR (`<= 350 KB`) embedding the MCP Streamable HTTP server (`/mcp`) and single-file Web Console (`index.html.gzip <= 180 KB`). |
| `io.github.droidxray:droidxray-noop` | **Maven Central** + **GitHub Releases** | Zero-footprint Android Release stub AAR (`< 2 KB` R8 DEX delta, 100% byte-identical `.api` surface, zero permissions/components). |
| `@droidxray/mcp-stdio-bridge` | **npm Registry** + **GitHub Releases** | Zero-dependency Node.js (`>= 22.12.0`) ESM CLI (`~23 KB`) bridging MCP `stdio` to DroidXRay's Streamable HTTP endpoint. |

### Why publish `@droidxray/mcp-stdio-bridge` to npm while `:droidxray` ships via Maven Central?

- **Android host apps consume Gradle coordinates**: Android developers add `debugImplementation("io.github.droidxray:droidxray:<ver>")` and `releaseImplementation("io.github.droidxray:droidxray-noop:<ver>")` from Maven Central (with raw `.aar`/`.pom` assets also attached to GitHub Releases for offline/air-gapped consumers).
- **AI coding agents consume `npx` on the developer workstation**: Even though DroidXRay runs an in-process MCP Streamable HTTP server (`/mcp`) directly on the Android device, publishing `@droidxray/mcp-stdio-bridge` to npm is essential for two reasons:
  1. **Zero-clone onboarding**: Users can run `npx -y @droidxray/mcp-stdio-bridge --url http://127.0.0.1:18080/mcp` immediately inside Claude Code, Cursor, Windsurf, or Claude Desktop without cloning the DroidXRay monorepo or installing `pnpm`.
  2. **USB `adb forward` & crash-surviving session recovery**: Unlike a bare HTTP client URL, `droidxray-bridge` automatically runs `adb forward tcp:<port> tcp:<port>` (including multi-device `--serial`) and transparently replays the MCP `initialize` handshake whenever the debugged Android process crashes, restarts, or reinstalls.

The root workspace (`droidxray-monorepo`), `@droidxray/web-console` (already compiled and gzipped into `:droidxray`), `:sample-app`, and `:sample-barebone` are **never** published as standalone packages.

---

## 2. Single-Place Maven Coordinates & Repository URL Configuration

All Maven coordinates and POM repository metadata live in **[`gradle.properties`](../gradle.properties)** and flow automatically into [`DroidXRayMavenPublishPlugin.kt`](../build-logic/convention/src/main/kotlin/io/droidxray/buildlogic/DroidXRayMavenPublishPlugin.kt):

```properties
VERSION_NAME=0.1.0
POM_GROUP_ID=io.github.droidxray
POM_URL=https://github.com/XueHua-s/DroidMCP
POM_SCM_URL=https://github.com/XueHua-s/DroidMCP
```

- `POM_SCM_CONNECTION` (`scm:git:git://...`) and `POM_SCM_DEV_CONNECTION` (`scm:git:ssh://git@...`) are derived automatically from `POM_SCM_URL` (and can also be overridden explicitly via `POM_SCM_CONNECTION` / `POM_SCM_DEV_CONNECTION`, `-P`, or `ORG_GRADLE_PROJECT_*`).
- If the GitHub repository slug (for example, renaming `XueHua-s/DroidMCP` to `DroidXRay`) or Sonatype Central Portal namespace (`POM_GROUP_ID`) changes, update [`gradle.properties`](../gradle.properties) and the `"homepage"` / `"repository"` / `"bugs"` URLs in [`tools/mcp-stdio-bridge/package.json`](../tools/mcp-stdio-bridge/package.json) before cutting the release.

---

## 3. Version Bump & Local Preflight Checklist

Never push a `v*` tag or publish artifacts without passing every gate against the exact release tree and confirming human release approval.

### Step 1: Update versions in lockstep

For target version `X.Y.Z` (or prerelease `X.Y.Z-alpha.1` / `X.Y.Z-beta.1` / `X.Y.Z-rc.1`):

1. **[`gradle.properties`](../gradle.properties)** — update `VERSION_NAME=X.Y.Z`.
2. **[`tools/mcp-stdio-bridge/package.json`](../tools/mcp-stdio-bridge/package.json)** — update `"version": "X.Y.Z"`.
3. **[`tools/mcp-stdio-bridge/src/config.ts`](../tools/mcp-stdio-bridge/src/config.ts)** — update `BRIDGE_VERSION = "X.Y.Z"` (CI enforces `droidxray-bridge --version == package.json:version == gradle.properties:VERSION_NAME == git tag`).
4. **`CHANGELOG.md`** — move `[Unreleased]` entries under `## [X.Y.Z] - YYYY-MM-DD` (the release workflow extracts this exact section for the GitHub Release body).
5. **`README.md` & `README.zh-CN.md`** — update quickstart version coordinates on stable releases.

### Step 2: Run full offline verification (no credentials required)

```bash
# 1. Install locked workspace tooling
pnpm install --frozen-lockfile

# 2. Biome lint, TypeScript typecheck, Vite single-file build, and stdio-bridge tests
pnpm check

# 3. Inspect the exact npm tarball contents & size (~11 KB packed, zero runtime dependencies)
(cd tools/mcp-stdio-bridge && npm pack --dry-run)

# 4. Enforce <= 500 LOC atomic file ceiling across all business source files
python3 .agents/skills/atomic-development/scripts/check_file_lines.py

# 5. Run Kotlin/Android tests, BCV .api parity, < 2 KB Release zero-footprint, local staging & POM purity
./gradlew check verifyReleaseZeroFootprint publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity
```

Confirm in the staging output (`build/maven-staging/`):
- `:droidxray` POM lists **only** `org.jetbrains.kotlin:kotlin-stdlib` and `androidx.startup:startup-runtime`.
- `:droidxray-noop` POM lists **only** `org.jetbrains.kotlin:kotlin-stdlib`.
- None of the `compileOnly` bridges (`okhttp`, `datastore`, `sqlite`, `mmkv`, `compose`) appear in either POM.

### Step 3: Commit, merge to `main`, and run a CI dry-run

Commit the release preparation (`chore(release): prepare vX.Y.Z`) and land on `main`. Optionally run the **[Release workflow](../.github/workflows/release.yml)** via `workflow_dispatch` with `dry_run: true` (`gh workflow run release.yml -f dry_run=true`) to inspect the packaged workflow artifact (`droidxray-release-assets-<ver>`) and `SHA256SUMS.txt` before creating any Git tag.

---

## 4. Tag Push & Automated Release Pipeline (`.github/workflows/release.yml`)

Once `main` is green and release approval is confirmed, create and push an annotated tag:

```bash
git checkout main && git pull --ff-only
git tag -a v0.1.0 -m "Release v0.1.0"
git push origin v0.1.0
```

Pushing `vX.Y.Z` triggers [`.github/workflows/release.yml`](../.github/workflows/release.yml) with three isolated jobs:

1. **`verify-and-build` (`contents: read`)**:
   - Verifies `vX.Y.Z` matches `gradle.properties` (`VERSION_NAME`), `tools/mcp-stdio-bridge/package.json` (`version`), and `droidxray-bridge.mjs --version`.
   - Runs `check_file_lines.py`, `pnpm check`, and `./gradlew check verifyReleaseZeroFootprint publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity --no-daemon`.
   - Signs all Maven publications in-memory with PGP (`.asc`) when `MAVEN_GPG_PRIVATE_KEY` + `MAVEN_GPG_PASSPHRASE` secrets are configured.
   - Packages and checksums 8 release assets:
     - `droidxray-<ver>.aar` & `droidxray-<ver>.pom`
     - `droidxray-noop-<ver>.aar` & `droidxray-noop-<ver>.pom`
     - `maven-central-staging-<ver>.zip` (Central Portal layout `<group-path>/<artifact>/<ver>/*`, excluding `maven-metadata.xml*`)
     - `droidxray-bridge.mjs` (standalone executable CLI)
     - `droidxray-mcp-stdio-bridge-<ver>.tgz` (verified npm package tarball)
     - `SHA256SUMS.txt`
2. **`github-release` (`contents: write`)**:
   - Verifies `SHA256SUMS.txt`, extracts the `## [X.Y.Z]` section from `CHANGELOG.md`, marks `-alpha`/`-beta`/`-rc` tags as GitHub prereleases automatically, and publishes the GitHub Release with all 8 assets attached.
3. **`publish-npm` (`id-token: write`, `contents: read`)**:
   - Runs only when repository variable `ENABLE_NPM_PUBLISH == 'true'` (npm Trusted Publishing via GitHub OIDC) **or** secret `NPM_TOKEN` is configured.
   - Verifies the exact SHA-256 of `droidxray-mcp-stdio-bridge-<ver>.tgz` built in `verify-and-build` (never rebuilds or runs lifecycle scripts during publication), publishes with `--provenance --access public` to the matching npm dist-tag (`latest`, `alpha`, `beta`, or `rc`), and verifies a real external consumer install (`npm install @droidxray/mcp-stdio-bridge@<ver>`) in `/tmp`.

---

## 5. npm Publishing Configuration (`@droidxray/mcp-stdio-bridge`)

| Version | npm `dist-tag` | Consumer Command |
| :--- | :--- | :--- |
| `0.1.0-alpha.1` | `alpha` | `npx -y @droidxray/mcp-stdio-bridge@alpha` |
| `0.1.0-beta.1` | `beta` | `npx -y @droidxray/mcp-stdio-bridge@beta` |
| `0.1.0-rc.1` | `rc` | `npx -y @droidxray/mcp-stdio-bridge@rc` |
| `0.1.0` | `latest` | `npx -y @droidxray/mcp-stdio-bridge` |

### Bootstrap & Trusted Publishing (Recommended — Zero Stored Token)

1. **First-time package creation on npm**: Ensure the `@droidxray` npm organization exists. If `@droidxray/mcp-stdio-bridge` has never been published, publish the initial verified tarball once locally with npm 2FA (`npm publish ./droidxray-mcp-stdio-bridge-0.1.0.tgz --access public`).
2. **Configure [npm Trusted Publishing (OIDC)](https://docs.npmjs.com/trusted-publishers/)** in npm package settings:
   - **Repository**: `XueHua-s/DroidMCP` (update if the repository is renamed)
   - **Workflow filename**: `release.yml`
   - **GitHub Variable**: set repository variable `ENABLE_NPM_PUBLISH=true` in GitHub Settings → Secrets and variables → Actions → Variables.
   - No `NPM_TOKEN` secret is required when Trusted Publishing is active.
3. **Token fallback**: If OIDC Trusted Publishing is not yet configured, store a granular npm automation token scoped strictly to `@droidxray/mcp-stdio-bridge` as repository secret `NPM_TOKEN`.

---

## 6. Sonatype Maven Central Portal Upload (`maven-central-staging-<ver>.zip`)

### Step 1: Configure PGP signing secrets in GitHub Actions

Before tagging a Maven Central release, generate a GPG keypair, publish the public key to `keys.openpgp.org` and `keyserver.ubuntu.com`, and configure these repository secrets in GitHub:

| GitHub Actions Secret | Purpose |
| :--- | :--- |
| `MAVEN_GPG_PRIVATE_KEY` | ASCII-armored PGP private key (`gpg --armor --export-secret-keys <KEY_ID>`) passed to Gradle as `ORG_GRADLE_PROJECT_signingInMemoryKey`. |
| `MAVEN_GPG_PASSPHRASE` | Passphrase unlocking the PGP secret key (`ORG_GRADLE_PROJECT_signingInMemoryKeyPassword`). |
| `MAVEN_GPG_KEY_ID` | *(Optional)* 8-character hexadecimal short key ID (`ORG_GRADLE_PROJECT_signingInMemoryKeyId`). |

When these secrets are set, `maven-central-staging-<ver>.zip` produced by `release.yml` contains detached `.asc` PGP signatures alongside `.md5`, `.sha1`, `.sha256`, and `.sha512` checksums for every `.aar`, `.pom`, `-sources.jar`, `-javadoc.jar`, and `.module` file.

### Step 2: Upload the verified bundle to Central Portal

1. Download `maven-central-staging-<ver>.zip` and `SHA256SUMS.txt` from the GitHub Release (or workflow run artifacts) and verify integrity:
   ```bash
   grep "maven-central-staging-" SHA256SUMS.txt | shasum -a 256 -c -
   unzip -l maven-central-staging-0.1.0.zip | grep '\.asc$'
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

## 7. Post-Release Readback & Recovery Rules

A green CI run is not completion proof until published coordinates are read back from public registries:

```bash
# 1. Verify npm registry integrity & npx execution
npm view @droidxray/mcp-stdio-bridge@0.1.0 version dist.integrity
npx -y @droidxray/mcp-stdio-bridge@0.1.0 --version

# 2. Verify Maven Central sync (typically 10–30 minutes after Central Portal publish)
curl -fsSI https://repo1.maven.org/maven2/io/github/droidxray/droidxray/0.1.0/droidxray-0.1.0.pom
curl -fsSI https://repo1.maven.org/maven2/io/github/droidxray/droidxray-noop/0.1.0/droidxray-noop-0.1.0.pom
```

- **Never mutate or force-move a published `vX.Y.Z` tag**: npm and Maven Central versions are immutable.
- **Partial failure recovery**: If `verify-and-build` succeeded and `github-release` ran, `publish-npm` is idempotent on job re-run (it compares `sha512` registry integrity before publishing). If a defect is found in published artifacts, fix forward by releasing `X.Y.(Z+1)`.
