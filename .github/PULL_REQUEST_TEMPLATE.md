## Summary

<!-- Describe the problem, the architectural approach, and the user- or AI-agent-visible effect. Link related issues (e.g., Closes #123) when applicable. -->

## Scope & Compatibility

- **Affected layer(s)**: <!-- :droidxray | :droidxray-noop | web-console | @droidxray/mcp-stdio-bridge | sample-app / sample-barebone | build-logic / CI | docs -->
- **Public API / MCP Contract impact**: <!-- Note any change to io.droidxray.* signatures, HTTP/SSE routes, or the 14 MCP tool JSON Schemas (docs/02 & docs/06). State "None" if internal-only. -->
- **Release & AAR footprint impact**: <!-- Confirm :droidxray-noop DEX delta (< 2 KB), :droidxray AAR (<= 350 KB), and web-console index.html.gz (<= 180 KB) impact. -->

## Engineering Guardrail Checklist

- [ ] **Conventional Commit PR title**: Title matches `<type>(<scope>): <summary>` (`commitlint.config.mjs`).
- [ ] **Atomic deep-module files (`<= 500 LOC`)**: Every touched production source file stays at or under `500` physical lines (`check_file_lines.py`), split along cohesive domain boundaries without shallow pass-through wrappers.
- [ ] **100% No-Op API parity & `compileOnly` isolation**: `:droidxray` and `:droidxray-noop` `.api` dumps are byte-identical (`./gradlew verifyNoopApiParity`); `DroidXRay` / `DroidXRayConfig` expose zero third-party types; optional probes use `ClassPresenceGate` + `SafeCatcher.runIsolated` (never raw `catch (e: Throwable)`).
- [ ] **Zero Production Footprint & security boundaries**: `:droidxray-noop` adds `< 2 KB` R8 Release DEX delta with zero leaked runtime dependencies (`verifyReleaseZeroFootprint`, `verifyMavenPomPurity`); MCP outputs stay `<= 32 KB`; loopback `Host`/`Origin` and LAN Bearer auth invariants remain intact.
- [ ] **Tests & Spec-Driven Docs**: Behavior changes include unit/golden regression tests (`G-MCP` / `G-SEC` / `G-SQL` / `G-MASK` or JS tests), and applicable `docs/01`–`08`, `README.md` / `README.zh-CN.md`, and `CHANGELOG.md` (`[Unreleased]`) are updated.
- [ ] **Diff & Artifact Hygiene**: No unrelated lockfile updates, generated build outputs (`local.properties`, `build/`, `dist/`, `.tgz`), secrets/device tokens, or unverified publication/registry claims; any skipped or blocked checks are noted below.

## Verification

<!-- Record the actual commands executed and their outcome, or explain why a check was not applicable. -->

| Gate | Result / Notes |
| :--- | :--- |
| `pnpm check` | |
| `python3 .agents/skills/atomic-development/scripts/check_file_lines.py` | |
| `./gradlew check verifyReleaseZeroFootprint` | |
| `./gradlew publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity` | |
| On-device / `:sample-app` / `:sample-barebone` / MCP client check (if applicable) | |

## Screenshots or MCP Transcript (optional)

<!-- For web-console UI or MCP tool output changes, attach a screenshot or redacted JSON-RPC snippet. Never include real tokens or private app data. -->
