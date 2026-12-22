---
name: atomic-development
description: >-
  Enforce atomic vertical-slice development and keep every production business
  code file at or under 500 lines (<= 500 LOC). Use when creating, extending,
  refactoring, or reviewing source files in Kotlin, Java, TypeScript,
  JavaScript, or CSS.
metadata:
  internal: true
---

# Atomic Development (<= 500 LOC per Business File)

## Core Principle

Build in **small, verifiable vertical slices** where every production business-code file remains cohesive, readable in a single mental pass, and **strictly `<= 500` lines**.

## File Size Budget

| Metric | Threshold | Action |
|---|---|---|
| Soft design cue | `350–400 LOC` | Check whether a second distinct responsibility is creeping in; extract cleanly before it bloats |
| Hard ceiling | **`500 LOC`** | Production business files must not exceed 500 lines; refactor along cohesive domain boundaries before finishing |

**Scope**: Applies to production business source files (`.kt`, `.java`, `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.css`). Excludes generated artifacts (`build/`, `dist/`, `*_pb2.py`), lockfiles, `.api` binary dumps, and pure golden test fixture payloads. Keep test files focused per subject even when excluded from the hard cap.

## Harmonizing With Deep Modules (Avoid Shallow Splits)

A line cap must never cause "classitis" (see `software-design-philosophy`). When a file approaches 400–500 lines:

- **Split by owned knowledge or protocol stage**, not by arbitrary line count or temporal sequence (`FooPart1.kt` / `FooPart2.kt` is an anti-pattern).
- **Hide real decisions in each extracted module**: e.g., separate `HttpWireCodec`, `SecurityGuard`, and `SseEventHub` cleanly rather than creating 20-line pass-through wrappers.
- **Honor DroidXRay classpath isolation**: when splitting optional probe logic, isolate every `compileOnly` library import (`okhttp3.*`, `androidx.datastore.*`, `androidx.sqlite.*`, `com.tencent.mmkv.*`, `androidx.compose.ui.*`) into its own bridge file loaded only behind `ClassPresenceGate` or its dedicated public facade.

## Atomic Vertical-Slice Workflow

1. **Scope one coherent increment**: One capability, one contract seam, or one bug fix per slice—avoid spreading half-finished probes across many packages.
2. **Keep interfaces crisp**: Define the narrow contract first (`docs/02` or `docs/06`), implement the cohesive module(s), and wire its deterministic test in the same slice.
3. **Verify before advancing**: Run the line-limit gate plus relevant unit/build checks before marking the slice done.

## Verification Command

Run the bundled checker from repository root:

```bash
python3 .agents/skills/atomic-development/scripts/check_file_lines.py
```

Useful flags:
- `--max-lines 500` (hard limit, exit code `1` on violation)
- `--warn-lines 400` (soft warning threshold)
- `--changed-only` (check only modified/untracked files in Git)
- `--json` (machine-readable output)
