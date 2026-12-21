---
name: anr-audit-and-fix
description: >-
  Audit Android codebases for main-thread blocking and ANR risks, verify
  DroidXRay's strict startup/UI-capture latency budgets, and diagnose ANR stack
  dumps. Use when auditing thread safety, reviewing main-thread execution, or
  triaging ANR traces. Don't use for non-ANR crashes or general CPU profiling.
license: Complete terms in LICENSE.txt
metadata:
  author: Google LLC
  upstream: android/skills@anr-audit-and-fix
  optimized-for: DroidXRay Context Engineering
  modified-by: DroidXRay Contributors (Apache-2.0 §4(b); see LICENSE.txt)
  last-updated: '2026-12-21'
---

# Android ANR & Main-Thread Discipline

## DroidXRay Latency & Threading Budgets

Every change in `:droidxray` must satisfy these non-negotiable responsiveness boundaries ([docs/04-Technical-Architecture.md](../../../docs/04-Technical-Architecture.md)):

- **Cold start (`< 3 ms` main thread)**: `DroidXRayInitializer.create()` only captures `applicationContext` and posts server startup via `Handler(Looper.getMainLooper()).post { ... }` onto `DroidXRayDispatchers.io`—zero socket, disk, or DB I/O synchronously during startup.
- **Background I/O isolation**: All sockets, file I/O, Logcat reading, and SQLite/KV queries run on `DroidXRayDispatchers.io` (fixed 4-thread daemon pool at `THREAD_PRIORITY_BACKGROUND`); SSE streaming uses a dedicated writer thread.
- **Bounded UI capture (`< 8 ms` target / `1500 ms` hard timeout)**: Only `ui_dump_hierarchy` hops briefly to the main thread to snapshot `DecorView` / `SemanticsOwner`; never run JSON serialization on the main thread, and never touch attached Views from a background thread (Sync Barrier Leak ANR risk).
- **Lock-contention timeouts**: Fail fast with `ERR_OPERATION_TIMEOUT` if SQLite lock contention exceeds `2500 ms` or UI snapshot exceeds `1500 ms`.

## Execution Paths

### Path A: Static Codebase ANR Risk Audit

Follow [references/risk_analysis_guide.md](references/risk_analysis_guide.md):
1. Identify candidate blocking calls or cross-thread View touches.
2. **Prove the executing thread** (trace callers when thread affinity depends on caller context).
3. **Prove the call blocks** (or mutates an attached View off-main-thread, causing Sync Barrier Leak ANR).
4. Report only proven findings with severity; list dismissed candidates briefly with a one-line reason.

### Path B: Trace-Driven ANR Diagnosis

Follow [references/trace_analysis_guide.md](references/trace_analysis_guide.md) and format formal trace reports using [references/anr_trace_report_template.md](references/anr_trace_report_template.md). Ground all claims strictly in trace evidence and propose app code fixes only for `APP_DEFECT` or `APP_RESOURCE_OVERLOAD`.
