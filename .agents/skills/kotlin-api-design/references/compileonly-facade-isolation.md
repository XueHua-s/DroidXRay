# `compileOnly` Facade & Classpath Isolation

DroidXRay declares optional host libraries (`okhttp`, `datastore-preferences`, `androidx.sqlite`, `mmkv`, `compose-ui`) as Gradle `compileOnly` to avoid forcing transitive dependencies onto host apps (ADR-003).

## Why Public Signatures Must Be Physically Split

When the JVM, Android verifier, Lint, or R8 inspects a class's method table, it may resolve parameter and return types referenced in **any** public method of that class—even methods the host never invokes. Putting `okhttp3.Interceptor` or `DataStore<Preferences>` on `object DroidXRay` causes a host app without DataStore to crash with `NoClassDefFoundError` the moment it calls `DroidXRay.configure { ... }`.

## Two-Layer Isolation Contract

1. **Public API layer (`io.droidxray`)**:
   - `DroidXRay` and `DroidXRayConfig` reference **only** Kotlin stdlib and Android framework SDK (`android.*`) types.
   - Optional library bridges live in standalone top-level objects:
     - `DroidXRayOkHttp` (`okhttp3.Interceptor`)
     - `DroidXRayDataStore` (`androidx.datastore.core.DataStore<Preferences>`)
     - `DroidXRaySqlite` (`androidx.sqlite.db.SupportSQLiteDatabase`)
   - Hosts that never reference `DroidXRayDataStore` never cause the JVM to load it.

2. **Internal probe layer (`io.droidxray.internal.probes.*`)**:
   - Guard optional library access with a zero-import `ClassPresenceGate.isPresent(fqcn)` using `Class.forName(fqcn, false, classLoader)`.
   - Instantiate the dedicated adapter class (which imports the `compileOnly` library) **only** after the gate returns `true`.
   - Wrap invocation with `SafeCatcher.runIsolated` so `NoClassDefFoundError` / `NoSuchMethodError` (e.g., extreme host version skew) degrades the probe to `UNAVAILABLE` without catching `CancellationException` or fatal JVM `Error`s like `OutOfMemoryError`.

## Verification

- Always verify changes against `:sample-barebone` (zero third-party libraries): app launches cleanly and all 14 MCP tools execute without throwing unhandled exceptions.
- Verify `:droidxray/consumer-rules.pro` retains `-dontwarn` rules for every `compileOnly` package.
