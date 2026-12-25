---
name: droidxray-debug
description: >-
  Debug running Android apps live through DroidXRay's in-process MCP server.
  Use when investigating Android API or login failures (OkHttp 401/500 payloads),
  mocking Android HTTP responses live without rebuilding, inspecting or safely
  mutating Room/SQLite/SQLCipher databases (auto-discovered across databases/,
  files/, and app_flutter/), reading or editing SharedPreferences, Jetpack
  Preferences DataStore, or Tencent MMKV, inspecting merged Android View,
  Jetpack Compose, and Flutter Semantics hierarchies, driving in-process UI
  actions (tap, long_press, swipe, input_text, key_event), performing Android
  post-crash forensics after a crash and restart, or debugging React Native,
  Expo, Flutter, or Kotlin Multiplatform (KMP) Android builds over ADB.
license: Apache-2.0
compatibility: >-
  Requires a running Android debug build with DroidXRay (io.github.xuehua-s:droidxray:0.1.3)
  connected via droidxray-mcp-bridge (stdio) or Streamable HTTP (http://127.0.0.1:18080/mcp).
metadata:
  author: DroidXRay Contributors
  version: "0.1.3"
  repository: https://github.com/XueHua-s/DroidXRay
  homepage: https://droidxray.pages.dev/
---

# DroidXRay Live Android Debugging Skill

Use DroidXRay's in-process MCP tools to inspect and interact with real runtime state inside a running Android debug app—network traffic, live HTTP mocks, Room/SQLite/SQLCipher databases (`databases/`, `files/`, and `app_flutter/`), SharedPreferences/DataStore/MMKV stores, sandbox files, single-PID logs, post-crash snapshots, merged View + Jetpack Compose + Flutter Semantics UI trees, and in-process UI actions (`ui_perform_action`)—instead of guessing from static source code or slow external screenshots.

## 1. Preflight & Connection Verification

Always start a debugging session by calling **`app_get_overview`** (no arguments). It verifies connectivity in a single round-trip and returns:

- Host app identity (`packageName`, `versionName`, `versionCode`, `debuggable`), PID, process name, SDK level, and device model.
- Current `foregroundActivity` and JVM heap waterline.
- Whether a persisted **`lastCrash`** snapshot exists from a prior crash.
- Discovered storage namespaces (`sqliteDatabases`, `sharedPreferences`, `dataStores`, `mmkvStores`).
- The 6-domain **`probes`** activation matrix (confirming whether optional probes like OkHttp, DataStore, MMKV, or Compose are attached).

### If DroidXRay MCP Is Not Yet Connected

1. **Recommended — Zero-dependency stdio bridge (auto-runs `adb forward` & auto-recovers sessions across app restarts/crashes):**

   ```bash
   npx -y droidxray-mcp-bridge --url http://127.0.0.1:18080/mcp
   ```

   - Multiple devices attached? Pass `--serial <device-id>` (or set `ANDROID_SERIAL`).
   - Connecting over LAN (`allowLanAccess = true`)? Pass `--token <32-hex-token>` (or set `DROIDXRAY_TOKEN`) and point `--url` to `http://<device-ip>:18080/mcp`.
   - Manual port forwarding / LAN without `adb`? Pass `--no-adb`.

2. **Direct Streamable HTTP (clients supporting native HTTP MCP):**

   ```bash
   adb logcat -d -s DroidXRay          # Confirm bound port (default 18080; auto-falls back 18080..18099)
   adb forward tcp:18080 tcp:18080
   # Connect MCP client to http://127.0.0.1:18080/mcp (Web Console at http://127.0.0.1:18080)
   ```

3. **Optional probe setup reminders when `probes` reports `UNAVAILABLE`:**
   - Network tools require `.addInterceptor(DroidXRayOkHttp.interceptor())` on the host `OkHttpClient`.
   - Jetpack Preferences DataStore requires `DroidXRayDataStore.register("name", dataStore)`.
   - Encrypted (SQLCipher) or in-memory Room/SQLite databases require `DroidXRaySqlite.register("name", db)` (standard unencrypted SQLite files under `databases/`, `files/`, and `app_flutter/` are auto-discovered).

---

## 2. Debugging Playbooks

### Playbook 1: Auth / 401 / 500 API Failure Triage + Live Mock

Use when a user says a button does nothing, login fails, or an API screen shows an error.

1. Call `app_get_overview` to verify the foreground Activity, OkHttp probe status, and discovered KV/DB stores.
2. Call `network_list_recent(onlyErrors=true)` (narrow with `urlContains`, `method`, or `statusCode` if noisy).
3. Inspect the failing transaction with `network_get_detail(requestId="<id>")` to read masked request/response headers, request body, status code, latency, and response body. If `nextBodyOffset` is returned, paginate with `bodyOffset`.
4. Correlate auth/session state by reading tokens or flags via `kv_list_stores_and_keys` (`SP`, `DATASTORE`, or `MMKV`) or `db_execute_query`.
5. Verify a client-side fix, token-refresh path, or error-state UI **live without rebuilding**:
   - Call `network_upsert_mock_rule(urlPattern="/api/v1/login", method="POST", statusCode=200, responseBody="{\"ok\":true}")`.
   - Use `"regex:..."` in `urlPattern` for regex matching, `delayMs` (`0..15000`) to test loading/timeout states, and `times=1` to auto-expire after a single hit (ideal for testing retry logic).
6. Ask the user to trigger the action again and confirm via `network_list_recent` (`mocked: true`).
7. **Always clean up** temporary mocks when done: call `network_remove_mock_rules(ruleId="<id>")` or `network_remove_mock_rules(clearAll=true)`.

### Playbook 2: Post-Crash Forensics (After App Crash & Restart)

DroidXRay persists the fatal crash snapshot (`cacheDir/droidxray_last_crash.json`) and up to 12 failed HTTP transactions (`cacheDir/droidxray_last_failed_network.json`) synchronously before delegating to the system crash handler. `droidxray-mcp-bridge` automatically re-initializes the MCP session once the app relaunches.

1. After the app restarts, call `app_get_overview` and confirm whether `lastCrash` is present.
2. Call `logs_query_recent(includeLastCrash=true)` to inspect:
   - `lastCrash.exceptionClass`, `message`, `threadName`, `pid`, `stackTrace` (up to 16 KB), and up to **20** pre-crash app log lines (`lastCrash.recentLogs`).
   - Current-process Logcat entries filtered by `minLevel` (default `"W"`), `tagContains`, or `messageContains`.
3. Call `network_list_recent(onlyErrors=true)` to retrieve up to **12** persisted failed HTTP requests from the crashed process—they are tagged with `fromPreviousProcess: true`, `previousPid`, and `requestId` prefixed with `prev_`.
4. Call `network_get_detail(requestId="prev_<id>")` on relevant pre-crash failures.
5. Correlate the crash stack trace, pre-crash logs, `prev_*` HTTP failures, and persisted DB/KV state before proposing a code fix.

### Playbook 3: Room / SQLite / SQLCipher Inspection & Safe Mutation

1. Call `db_inspect_schema()` with no `dbName` to list all auto-discovered (`databases/` as bare names, `files/` as `files/<relPath>`, and `app_flutter/` as `app_flutter/<relPath>`) and explicitly registered (`DroidXRaySqlite.register`, including SQLCipher and in-memory Room DBs) databases.
2. Call `db_inspect_schema(dbName="<db>")` to inspect exact table names, columns, primary keys, and indexes before writing any SQL.
3. Query data with `db_execute_query(dbName="<db>", sql="SELECT ... WHERE id = ?", bindArgs=[42], limit=50, offset=0)`.
   - Only single-statement `SELECT`, `EXPLAIN`, or whitelisted read-only `PRAGMA` (`table_info`, `table_xinfo`, `index_list`, `index_info`, `foreign_key_list`, `user_version`) are permitted; multi-statement `;` queries are rejected.
4. Before modifying rows, preview the exact rows matching your `WHERE` predicate using `db_execute_query`.
5. Apply targeted mutations in a transaction with `db_execute_mutation(dbName="<db>", sql="UPDATE ... WHERE id = ?", bindArgs=[...])` and verify `affectedRows`, then re-query to confirm the new state.

### Playbook 4: Merged View + Compose + Flutter UI Verification & In-Process Actions

1. Call `app_get_overview` to confirm the expected `foregroundActivity` is active (if `null`, ask the user to bring the app to the foreground).
2. Call `ui_dump_hierarchy(maxDepth=18, onlyVisible=true, includeComposeUnmerged=false)` to capture the merged View + Compose Semantics + Flutter Semantics tree.
   - Each node exposes `id` (e.g., `"view_3"`, `"compose_10"`, `"flutter_5"`), `framework` (`"view"`, `"compose"`, or `"flutter"`), `className`, `role`, `resourceId`, `testTag` (including Flutter `Semantics.identifier`), `text`, `contentDescription`, screen pixel `bounds: [left, top, right, bottom]`, and `visible`/`clickable`/`enabled`/`selected`/`checked`/`focusable`/`focused`/`scrollable` flags (plus top-level `composeDetected` / `flutterDetected`).
   - On cold-start Flutter apps with Android accessibility off, DroidXRay automatically triggers Flutter semantics initialization and retries off the main thread.
3. Diagnose layout or interaction bugs: missing `text`/`contentDescription`, zero-size or clipped `bounds`, `enabled: false` / `clickable: false` on interactive controls, or unexpected nesting.
4. Drive UI flows directly in-process with **`ui_perform_action`** (no external `adb` needed):
   - Target a node from the latest `ui_dump_hierarchy` snapshot via `nodeId` (e.g., `ui_perform_action(action="tap", nodeId="flutter_5")`, `ui_perform_action(action="input_text", nodeId="view_4", text="demo")`) or by screen coordinates (`x`, `y`, `endX`/`endY`, or `direction` for `swipe`, plus `key` for `key_event` like `"back"` / `"enter"` / `"delete"`).
   - Re-run `ui_dump_hierarchy` after screen transitions (each dump atomically replaces the `nodeId` registry; stale IDs return `ERR_NODE_NOT_FOUND`). `ui_perform_action` operates strictly inside the host foreground Activity window—use external `adb` for OS permission dialogs or other apps.
5. Only set `includeComposeUnmerged=true` or raise `maxDepth` (up to `40`) when investigating fine-grained unmerged Compose semantics; otherwise keep defaults so responses stay compact under the 32 KB cap.
6. If visual pixel inspection is needed, direct the user to the Web Console's Live Screen (`http://localhost:18080`, backed by `GET /api/v1/ui/screenshot`) rather than bloating the MCP text channel.

### Playbook 5: Cross-Platform Android Debugging (React Native, Expo, Flutter, KMP)

- **React Native & Expo:**
  - `AsyncStorage` is auto-discovered as SQLite DB **`RKStorage`** (`catalystLocalStorage` table with `key` and `value`).
  - `expo-sqlite` databases under `files/SQLite/` are auto-discovered directly in `db_inspect_schema` / `db_execute_query` (e.g., `files/SQLite/app.db`) as well as in `fs_list_or_read(root="files", relativePath="SQLite")`.
  - JS `console.*` logs appear in `logs_query_recent(minLevel="D", tagContains="ReactNativeJS")`.
  - `testID` maps to `testTag` (and `accessibilityLabel` to `contentDescription`) in `ui_dump_hierarchy`, and `ui_perform_action` interacts directly with Paper/Fabric views.
  - All JS `fetch()`/`axios`/`XHR` traffic is captured and mockable when `OkHttpClientProvider` attaches `DroidXRayOkHttp.interceptor()`. `react-native-mmkv` v4 requires `MMKV.initialize(this)` in Debug `MainApplication.onCreate()`.
- **Flutter:**
  - `sqflite` (`databases/`), `drift` / custom SQLite files under `app_flutter/` (`app_flutter/<name>`) and `files/` (`files/<relPath>`), `shared_preferences` (`SP` store `FlutterSharedPreferences`, `flutter.*` keys), and `mmkv` work automatically.
  - `ui_dump_hierarchy` reads Flutter Semantics nodes (`framework: "flutter"`, `flutterDetected: true`, `Semantics.identifier` → `testTag`), auto-enabling semantics on cold start if accessibility is off; `ui_perform_action` dispatches `tap`, `long_press`, `swipe`, `input_text`, and `key_event` directly to `FlutterView` and Flutter Semantics nodes.
  - Dart `print()`/`debugPrint()` output appears under `logs_query_recent(minLevel="I", tagContains="flutter")`.
  - `path_provider` Support/Temp/External folders map to `fs_list_or_read` roots `files`/`cache`/`external_files`.
  - Dart `http`/`dio` uses Dart VM `dart:io` sockets (bypassing Java `OkHttp`), so pure-Flutter apps without a Java `OkHttp` plugin report `network_*` as `UNAVAILABLE` (`"OkHttp not found on classpath"`). Check `tools/list` for any host custom tool registered via `DroidXRay.registerCustomTool` + `MethodChannel` (e.g., `flutter_inspect_state`).
- **Kotlin Multiplatform (KMP & Compose Multiplatform):**
  - Ktor `OkHttp` engine + `DroidXRayOkHttp.interceptor()` provides full capture and live mocking for shared `commonMain` calls.
  - Compose Multiplatform renders via `AndroidComposeView`, so `ui_dump_hierarchy` inspects every `@Composable` and `Modifier.testTag(...)` natively.
  - Room KMP, SQLDelight (`AndroidSqliteDriver`), `multiplatform-settings` (`SP`), and MMKV are auto-discovered; Jetpack `DataStore` registers via `DroidXRayDataStore.register(...)`.

---

## 3. Safety & Hygiene Rules

- **Schema first, parameterized always:** Never run `db_execute_query` or `db_execute_mutation` on guessed table/column names. Always inspect via `db_inspect_schema` first and pass values via `bindArgs` instead of string interpolation.
- **No blind destructive writes:** Never pass `allowFullTableMutation=true` to `db_execute_mutation`, `action="CLEAR_STORE"` to `kv_mutate_entry`, or `action="DELETE"` to `fs_write_or_delete` without explicit user confirmation.
- **Clean up live mocks:** Always remove temporary HTTP mock rules with `network_remove_mock_rules` once verification finishes so the app does not stay stuck on synthetic responses.
- **Respect KV engine semantics:** `SharedPreferences` (`SP`) does not support `valueType="DOUBLE"` (`DATASTORE` and `MMKV` do). MMKV entries return `"typeHint": "raw_mmkv"` with candidate previews because MMKV protobuf records do not store type tags—confirm the expected Kotlin/Java type before mutating.
- **Respect sandbox & context budgets:** `fs_write_or_delete` is restricted to `files`, `cache`, and `external_files` (max 512 KB per write) and blocks `databases/` and `shared_prefs/`. Every MCP tool output is guarded at `<= 32 KB` UTF-8—prefer `onlyErrors=true`, `limit`/`offset`, `keyContains`, `tagContains`, and `bodyOffset`/`offsetBytes` pagination over broad dumps.

---

## 4. Built-in Tool Reference

Load [references/tool-cheatsheet.md](references/tool-cheatsheet.md) when you need the exact parameter names, enums, defaults, bounds, and error codes for all 15 built-in DroidXRay MCP tools.
