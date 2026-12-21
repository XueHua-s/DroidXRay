---
name: kotlin-api-design
description: >-
  Design and review Kotlin public APIs for DroidXRay with explicitApi(),
  dual-package binary parity (:droidxray == :droidxray-noop), compileOnly
  physical facade isolation, clean function ownership, and minimal value types.
  Use when designing or changing public Kotlin signatures, facades, or internal
  module boundaries.
license: Apache-2.0 / MIT (Complete terms in LICENSE.txt)
metadata:
  author: Chris Banes
  upstream: chrisbanes/skills@kotlin-api-design
  optimized-for: DroidXRay Context Engineering
  modified-by: DroidXRay Contributors (see LICENSE.txt)
---

# Kotlin API Design (DroidXRay)

## Core Principle

Expose the smallest public surface that expresses domain intent clearly, keeps `compileOnly` types physically isolated from the core entry point, and guarantees 100% binary parity between `:droidxray` and `:droidxray-noop`.

## DroidXRay API Rules

1. **Frozen package & strict mode**: Keep all public APIs in `package io.droidxray` with `kotlin { explicitApi() }` enabled; put all implementation details in `io.droidxray.internal` marked `internal`.
2. **Zero `compileOnly` types on `DroidXRay` / `DroidXRayConfig`**: Any public API referencing optional host dependencies (`okhttp3.Interceptor`, `DataStore<Preferences>`, `SupportSQLiteDatabase`) must live in its own dedicated facade (`DroidXRayOkHttp`, `DroidXRayDataStore`, `DroidXRaySqlite`) so hosts missing a library never hit `NoClassDefFoundError` or `VerifyError`.
3. **100% dual-artifact `.api` parity**: Mirror every public class, property, and function change identically in `:droidxray` and `:droidxray-noop`, then verify with `./gradlew verifyNoopApiParity`.
4. **Clear ownership & exhaustive contracts**: Choose member vs extension vs factory ownership intentionally; avoid catch-all `else` branches when mapping internal sealed result types so new outcomes stay compiler-checked.
5. **Minimal domain types**: Use the smallest type that preserves semantic clarity and Java/Android interop without unnecessary wrapper allocations.

## Focused References (Load On Demand)

| Decision | Read |
|---|---|
| `compileOnly` physical facade split & `ClassPresenceGate` isolation | [CompileOnly facade isolation](references/compileonly-facade-isolation.md) |
| Member vs top-level, extension, factory, or receiver choice | [Function ownership](references/functions.md) |
| Single-field types, `@JvmInline value class`, data class & interop | [Value classes](references/value-classes.md) |
