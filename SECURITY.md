# Security Policy

**DroidXRay** is an in-process inspection runtime designed exclusively for **Android `debug` builds** (`debugImplementation("io.github.droidxray:droidxray:...")`), paired with an inert zero-footprint **`droidxray-noop`** companion artifact (`releaseImplementation("io.github.droidxray:droidxray-noop:...")`) for production releases.

Because `:droidxray` exposes live process diagnostics, SQLite/KV mutation, sandbox file access, and HTTP mock injection inside a debuggable application, DroidXRay enforces layered defense-in-depth controls even on local development devices. **Never depend on `:droidxray` via `implementation` or `releaseImplementation` in production applications.**

---

## Supported Versions

Security reports are evaluated against the `main` branch and the latest non-prerelease `0.1.x` version across Maven artifacts (`io.github.droidxray:droidxray`, `io.github.droidxray:droidxray-noop`) and the npm stdio bridge (`@droidxray/mcp-stdio-bridge`). There is no fixed support period or backport schedule for older versions.

| Version | Supported |
| :--- | :---: |
| `0.1.x` | Yes |
| `< 0.1.0` | No |

---

## Built-in Security Architecture

DroidXRay implements six mandatory runtime and build-time security boundaries (specified in [docs/06-Domain-Contracts-Spec.md](docs/06-Domain-Contracts-Spec.md) and verified by automated golden tests `G-SEC-*`, `G-SQL-*`, `G-MASK-*`, and `verifyReleaseZeroFootprint`):

1. **Debug / Release Compile-Time Isolation (`debugImplementation` vs `droidxray-noop`)**
   - `:droidxray-noop` is a stateless stub containing zero sockets, reflection, disk I/O, background threads, `AndroidManifest` permissions/components/providers, or transitive runtime dependencies beyond `kotlin-stdlib`.
   - CI verifies 100% binary `.api` parity (`verifyNoopApiParity`), pure Maven POMs (`verifyMavenPomPurity`), zero `io.droidxray.internal.*` classes in R8 Release mappings/DEX, and `< 2 KB` Release DEX delta (`verifyReleaseZeroFootprint`).
2. **Loopback-Only Binding & `Host` / `Origin` DNS-Rebinding Defense (`403 Forbidden`)**
   - By default (`allowLanAccess = false`), the embedded `ServerSocket` binds strictly to `127.0.0.1` (`18080..18099`), making it unreachable from Wi-Fi/cellular peers and accessible to a developer workstation only over an authenticated `adb forward` tunnel.
   - Before routing any HTTP, JSON-RPC, or SSE request, `SecurityGuard` validates that the `Host` header (port stripped) belongs to `{"127.0.0.1", "localhost", "[::1]"}` and — whenever a browser sends an `Origin` header — that the origin hostname also resolves to a loopback host. Any mismatch or `Origin: null` is immediately rejected with `403 Forbidden`, blocking cross-site browser CSRF and DNS-rebinding attacks against `localhost`.
3. **Opt-In LAN Mode with 128-Bit `SecureRandom` Constant-Time Bearer Auth (`401 Unauthorized`)**
   - Binding to `0.0.0.0` requires explicit developer opt-in via `DroidXRay.configure { allowLanAccess = true }`.
   - When enabled, DroidXRay generates a fresh 128-bit (`16`-byte) ephemeral token per process launch using `java.security.SecureRandom` and prints it solely to local Logcat. Every non-loopback request (aside from loading the unprivileged static `/` HTML shell to prompt for the token) must present `Authorization: Bearer <token>` (or `?token=<token>` strictly on read-only binary download/screenshot `GET` endpoints), verified in constant time via `MessageDigest.isEqual(...)`; missing or invalid tokens return `401 Unauthorized`.
4. **Pre-Storage Credential Redaction (`NetworkMasker`)**
   - By default, sensitive HTTP headers (`Authorization`, `Cookie`, `Set-Cookie`) and sensitive JSON keys (`password`, `access_token`, `refresh_token`) are masked **before** records enter the in-memory `NetworkRingBuffer` or the crash-surviving `droidxray_last_failed_network.json` disk snapshot; additional headers and JSON keys (such as `X-Api-Key`, `Proxy-Authorization`, `secret`, `api_key`, `client_secret`) are supported via `DroidXRayConfig.Builder.redactHeaders(...)` and `redactJsonKeys(...)`. Raw credentials matched by active redaction rules are never stored in memory buffers, written to `cacheDir`, or emitted over MCP/SSE.
5. **SQL Read-Only Lexical Guard & Transactional `WHERE` Protection**
   - `db_execute_query` strips comments, blocks multi-statement semicolons, and permits only single read-only `SELECT`, `EXPLAIN`, or whitelisted read-only `PRAGMA` statements with parameterized `bindArgs`.
   - `db_execute_mutation` runs `INSERT`, `UPDATE`, and `DELETE` inside an explicit database transaction and blocks full-table `UPDATE` or `DELETE` statements lacking a `WHERE` clause unless `allowFullTableMutation = true` is explicitly passed.
6. **Canonical Sandbox Path Traversal & System-Directory Guard**
   - All sandbox filesystem endpoints (`fs_list_or_read`, `fs_write_or_delete`, `/api/v1/files/*`, and `/api/v1/db/download`) resolve `File.canonicalPath` and verify strict containment within allowlisted app-private roots (`filesDir`, `cacheDir`, `externalFilesDir`, or discovered database paths).
   - Path traversal (`..`), symlink escapes outside the application sandbox, and direct file writes/deletions targeting Android-managed `databases/` or `shared_prefs/` directories are rejected before touching the filesystem.

---

## Reporting a Vulnerability

**Please do NOT report suspected security vulnerabilities through public GitHub Issues, Discussions, or Pull Requests.**

We treat all of the following as security-sensitive reports:
- Any leak of active sockets, permissions, providers, or internal classes into `:droidxray-noop` / Release builds
- Bypass of `127.0.0.1` loopback binding, `Host`/`Origin` DNS-rebinding `403` checks, or `allowLanAccess` Bearer token authentication
- Bypass of `canonicalPath` sandbox containment, SQL read-only query enforcement, or pre-storage credential redaction
- Cross-site scripting (XSS) in `web-console/` when rendering untrusted HTTP payloads, database rows, logs, or UI node text
- Command injection or arbitrary local file exposure in `@droidxray/mcp-stdio-bridge`

### Private Disclosure Channels

1. **Preferred — GitHub Security Advisories**:
   Open a private advisory via **[Report a vulnerability](https://github.com/XueHua-s/DroidXRay/security/advisories/new)** (or navigate to the repository's **Security** tab -> **Report a vulnerability**), if private vulnerability reporting is enabled on the repository.
2. **Fallback — Direct Email**:
   If GitHub private vulnerability reporting is unavailable, email **`xuehualjx@gmail.com`** with the subject `[SECURITY] DroidXRay: <short summary>` (do not send confidential vulnerability details to the public issue tracker).

### What to Include

When safe to share privately, please include:
- Affected component (`:droidxray`, `:droidxray-noop`, `web-console`, `@droidxray/mcp-stdio-bridge`, or build/release pipeline) and exact version or commit SHA
- Host configuration (`allowLanAccess` setting, Android API level, device/ROM or emulator, Node.js / browser / MCP client version)
- Minimal, self-contained proof-of-concept (`curl` command, JSON-RPC payload, or sample configuration) with any personal tokens or proprietary app data removed
- Observed impact vs. expected security boundary behavior

### Response & Coordinated Disclosure

Maintainers make a best-effort commitment to acknowledge and investigate private reports, validate the boundary impact, and prepare a tested fix + regression test (`G-SEC-*`) before public disclosure, though no fixed response or resolution deadline is guaranteed. Please coordinate public disclosure timing with maintainers after a patched version or mitigation is available, and avoid submitting sensitive exploit details in public PRs beforehand. For non-security bugs and triage, follow [CONTRIBUTING.md](CONTRIBUTING.md#issue-routing--triage-policy).
