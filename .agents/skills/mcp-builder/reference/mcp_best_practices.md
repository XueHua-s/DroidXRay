# MCP Server Best Practices (DroidXRay Reference)

> Adapted from `anthropics/skills` by DroidXRay Contributors (Apache-2.0 §4(b); see [../LICENSE.txt](../LICENSE.txt)).

## Naming Conventions

- **Tool names**: Use `snake_case` with domain prefix `{domain}_{action}_{target}` (e.g., `network_list_recent`, `db_execute_query`, `kv_mutate_entry`, `fs_write_or_delete`, `ui_dump_hierarchy`).
- **Frozen V1 surface**: Keep DroidXRay's 14 built-in tools aligned with `docs/06-Domain-Contracts-Spec.md`; custom host tools added via `DroidXRay.registerCustomTool` must match `^[a-z][a-z0-9_]{2,48}$`.

## Schema & Output Discipline

- **Single source of constraints**: Put parameter types, `enum` values, numeric ranges (`limit`, `offset`, `delayMs`), `required` keys, and `additionalProperties: false` directly inside the tool JSON Schema—avoid repeating those constraints in prose or embedding brittle few-shot examples.
- **Compact structured JSON**: Return compact JSON strings inside MCP `CallToolResult.content[0].text` so AI agents parse fields reliably without redundant prose wrappers.
- **Pagination & size guard**: Respect `limit` and `offset`/`bodyOffset` parameters; route every response through `McpOutputGuard` (`<= 32_768` UTF-8 bytes by default) with `truncated: true` and continuation cursor metadata (`nextOffset` / `nextBodyOffset`).

## Transport & Lifecycle

- **Streamable HTTP (`POST/GET/DELETE /mcp`)**: Primary transport over `adb forward tcp:18080 tcp:18080`.
  - Requests return `200 OK` (`application/json`); JSON-RPC notifications (no `id`) return `202 Accepted` with empty body.
  - `GET /mcp` serves `text/event-stream` keepalive pings (`15s`) and `notifications/tools/list_changed`, isolated from the 4-thread RPC worker pool.
  - `DELETE /mcp` tears down sessions by `Mcp-Session-Id` (`204 No Content`).
- **Stdio bridge (`tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs`, built from `src/*.ts` via `tsdown`)**: Zero-dependency Node.js forwarder (`@droidxray/mcp-stdio-bridge`) for stdio-only clients; never log diagnostic messages to `stdout` (use `stderr`).

## Security Essentials

- **DNS Rebinding & CSRF protection**: Bind to `127.0.0.1` by default; validate `Host` and (when present) `Origin` against `localhost` / `127.0.0.1` / `[::1]`, returning `403 Forbidden` otherwise.
- **LAN access**: Only bind `0.0.0.0` when `allowLanAccess = true` and require `Authorization: Bearer <token>` on all non-loopback requests (`401 Unauthorized`).
- **Input validation**: Enforce Canonical Path confinement for `fs_*`, read-only SQL lexical checks for `db_execute_query`, `WHERE`-clause protection for `db_execute_mutation`, and Header/JSON redaction for `network_*`.

## Tool Annotations

| Annotation | Type | Meaning |
|---|---|---|
| `readOnlyHint` | boolean | Tool does not mutate app state or storage |
| `destructiveHint` | boolean | Tool may delete or overwrite data (`db_execute_mutation`, `kv_mutate_entry`, `fs_write_or_delete`) |
| `idempotentHint` | boolean | Repeated calls with identical arguments have no extra side effect |
| `openWorldHint` | boolean | Tool interacts with external/unbounded systems (false for in-process probes) |

Annotations are advisory hints, never security enforcement.

## Recoverable Error Handling

- Keep HTTP status `200 OK` for tool-execution failures and set `"isError": true` inside `CallToolResult` with a concise, actionable message (e.g., missing `WHERE` clause, `ERR_PATH_TRAVERSAL_DENIED`, or probe `UNAVAILABLE` guidance) instead of leaking internal stack traces.
