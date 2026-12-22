---
name: droidxray-project
description: >-
  DroidXRay project North Star vision, Spec-Driven Docs router (docs/01-08),
  vertical-slice milestone playbook, and phase handoff template. Use when
  starting a DroidXRay milestone, weighing product or DX trade-offs, designing
  probes or demo flows, or handing off context between development phases.
metadata:
  internal: true
---

# DroidXRay Project Playbook

## North Star & Product Litmus Test

DroidXRay gives AI coding agents in-process X-ray vision inside Android debug builds via a single `debugImplementation` line, while giving human developers a zero-install single-file Web inspector (modern successor to `Android-Debug-Database`) with near-zero Release footprint via `droidxray-noop`.

Evaluate every feature, API, and DX trade-off against the **5-Second Hero Demo**:
> User taps Login on a real device and nothing happens -> asks Claude Code *"刚点登录按钮没反应，帮我查原因"* -> AI connects to in-process DroidXRay, pulls the failed OkHttp `401` response and empty/expired MMKV token in seconds, diagnoses the bug, fixes code, and optionally injects a live HTTP Mock to verify fallback UX.

Read [references/origin-vision.md](references/origin-vision.md) when aligning README narrative, demo storytelling, or roadmap priorities with the original product vision (including V1.0 scope lock vs post-V1 ideas like Compose recomposition counts).

## Spec-Driven Docs Router (Load Only What You Need)

Never bulk-read all 8 specs when only one slice is active. Jump directly to the governing file:

| Task / Question | Source of Truth |
|---|---|
| V1.0 P0/P1 scope, Non-Goals, SLO targets | [docs/01-PRD-and-Scope.md](../../../docs/01-PRD-and-Scope.md) |
| Public Kotlin APIs, Gradle coordinates, error taxonomy | [docs/02-Public-API-and-DX.md](../../../docs/02-Public-API-and-DX.md) |
| Monorepo modules, `compileOnly` baseline, Gradle+pnpm pipeline | [docs/03-Monorepo-Topology.md](../../../docs/03-Monorepo-Topology.md) |
| Embedded HTTP/SSE kernel, startup timing, thread & memory caps | [docs/04-Technical-Architecture.md](../../../docs/04-Technical-Architecture.md) |
| Locked architectural decisions (ADR-001 ~ ADR-006) | [docs/05-ADR-Log.md](../../../docs/05-ADR-Log.md) |
| HTTP routes, security middleware, 14 MCP tool schemas, probe gotchas | [docs/06-Domain-Contracts-Spec.md](../../../docs/06-Domain-Contracts-Spec.md) |
| Golden unit fixtures (`G-*`), barebone/stress E2E, Release checks | [docs/07-Golden-Verification.md](../../../docs/07-Golden-Verification.md) |
| CI guardrails, R8 consumer rules, Milestone 1-5 DoD | [docs/08-Engineering-Guardrails.md](../../../docs/08-Engineering-Guardrails.md) |

## Non-Negotiable Architecture Checks

Before finalizing any DroidXRay implementation change, verify:
1. **Zero Release Footprint**: `:droidxray-noop` matches `:droidxray` `.api` byte-for-byte, keeps an empty `<manifest />`, and adds `< 2 KB` post-R8 DEX delta.
2. **Classpath Isolation**: Zero `compileOnly` types in `DroidXRay` / `DroidXRayConfig` signatures; optional bridges live in dedicated facades/classes gated behind `ClassPresenceGate`; `:sample-barebone` starts and executes all 14 tools without crashing.
3. **Zero Runtime Dep Conflicts**: `:droidxray` runtime `implementation` stays strictly Kotlin Stdlib + `androidx.startup:startup-runtime`.
4. **Loopback & Context Safety**: `Host`/`Origin` validated in loopback mode, Bearer token enforced on non-loopback LAN requests, MCP text output capped `<= 32 KB`, network ring buffer capped at count + `4 MB`.
5. **Atomic File Ceiling**: All business source files stay `<= 500 LOC` (`atomic-development`).

## Phase Handoff Protocol (Prefer Handoff Over Compaction)

When completing a Milestone (1-5) or splitting parallel tracks (e.g. Android probes vs `web-console/`), write a concise handoff summary before starting a fresh or forked session:
- **Goal & Milestone**: Current slice and DoD criteria.
- **Verified Decisions**: Commands run, passing tests, and locked contract decisions.
- **Active File Paths**: Exact paths modified or ready to edit next.
- **Open Risks / Next Gate**: Remaining blockers or verification checks before advancing.
