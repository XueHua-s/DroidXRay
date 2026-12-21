---
name: software-design-philosophy
description: >-
  Manage software complexity using John Ousterhout's A Philosophy of Software
  Design (deep modules, information hiding, strategic design, and design-intent
  comments). Use when designing module boundaries, simplifying complex APIs,
  refactoring shallow classes or pass-through wrappers, or reviewing architecture
  complexity.
license: MIT (Complete terms in ../LICENSE.wondelai)
metadata:
  author: wondelai
  upstream: wondelai/skills@software-design-philosophy
  optimized-for: DroidXRay Context Engineering
  modified-by: DroidXRay Contributors (see ../LICENSE.wondelai)
  version: "1.4.0-droidxray"
---

# A Philosophy of Software Design

Evaluate every module and API change by one question: **does this reduce overall system complexity** (change amplification, cognitive load, unknown unknowns) by eliminating unnecessary dependencies and obscurity?

## Core Judgment Cues

1. **Prefer deep modules over shallow wrappers**: Aim for powerful capability behind a narrow, obvious interface. Reject "classitis" and pass-through methods that add interface cost without hiding complexity.
2. **Organize by owned knowledge, not temporal order**: Group code that shares a data format, protocol, or invariant into one module so implementation changes do not leak across callers.
3. **Design somewhat general-purpose interfaces**: Pick the simplest interface that cleanly covers all current needs. Push complexity downward into the module instead of offloading decisions as configuration parameters.
4. **Comment design intent, not mechanics**: Document interface contracts, invariants, and *why* a non-obvious decision exists. Skip comments that merely restate Kotlin/TypeScript syntax; match surrounding codebase density.
5. **Invest strategically**: Leave touched interfaces cleaner than you found them instead of stacking quick tactical boolean flags.

## Harmonizing With Atomic File Limits (`<= 500 LOC`)

In DroidXRay, `atomic-development` caps production business files at `500 LOC`. Never satisfy that cap by slicing one module into shallow pass-through helpers. Instead, split along genuine information-hiding seams (e.g., protocol framing vs security guard vs probe adapter, or isolated `compileOnly` bridge classes).

## Optional Design Audit

Only emit a structured diagnostic review when the user explicitly asks for a design audit or complexity review. In that mode, check each module against:
- One-sentence responsibility clarity
- Interface simplicity relative to hidden implementation
- Zero cross-module leakage on internal changes
- Design-intent comments on public/tricky invariants

## Deep References (Load On Demand)

| Need | Reference |
|---|---|
| Naming complexity symptoms & dependency taxonomy | [references/complexity-symptoms.md](references/complexity-symptoms.md) |
| Judging module depth & curing classitis | [references/deep-modules.md](references/deep-modules.md) |
| Fixing information leakage & temporal splits | [references/information-hiding.md](references/information-hiding.md) |
| Choosing general vs special-purpose interfaces | [references/general-vs-special.md](references/general-vs-special.md) |
| Writing interface, invariant & cross-module comments | [references/comments-as-design.md](references/comments-as-design.md) |
| Strategic vs tactical refactoring trade-offs | [references/strategic-programming.md](references/strategic-programming.md) |
