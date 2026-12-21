---
name: mcp-builder
description: >-
  Design, implement, and verify DroidXRay's embedded MCP Streamable HTTP server
  (zero-dependency Kotlin over java.net.ServerSocket + org.json) and optional
  Node.js stdio bridge. Use when implementing MCP JSON-RPC 2.0 routing, tool
  schemas, session/SSE handling, output truncation, or MCP protocol tests.
license: Complete terms in LICENSE.txt
metadata:
  upstream: anthropics/skills@mcp-builder
  optimized-for: DroidXRay Context Engineering
  modified-by: DroidXRay Contributors (Apache-2.0 §4(b); see LICENSE.txt)
---

# MCP Server & Tool Contract Guide (DroidXRay)

Build DroidXRay's embedded MCP endpoint directly from the locked protocol contract in [docs/06-Domain-Contracts-Spec.md](../../../docs/06-Domain-Contracts-Spec.md) and golden fixtures in [docs/07-Golden-Verification.md](../../../docs/07-Golden-Verification.md).

## DroidXRay Transport & Runtime Constraints

- **Zero external runtime dependencies (ADR-002)**: Implement JSON-RPC 2.0 over `java.net.ServerSocket` and Android's built-in `org.json.*`. Never add Ktor, Netty, Gson, Jackson, or external MCP SDKs to `:droidxray`.
- **Single-port Streamable HTTP (`127.0.0.1:18080`, fallback `18080..18099`)**:
  - `POST /mcp`: JSON-RPC 2.0 single or batch requests (`200 OK` `application/json` for requests; `202 Accepted` empty body for notifications such as `notifications/initialized`).
  - `GET /mcp`: SSE notification stream (`15s` `: ping` keepalive; broadcasts `notifications/tools/list_changed` when custom tools change; bounded to max 4 active SSE connections outside the 4-thread RPC pool).
  - `DELETE /mcp`: Tear down session identified by `Mcp-Session-Id` (`204 No Content`).
  - Negotiate `2025-03-26`, `2024-11-05`, and compatible versions; emit `Mcp-Session-Id` on `initialize` while tolerating stateless clients that omit it.
- **Security middleware first**: Enforce loopback `Host`/`Origin` validation (`403 Forbidden` on DNS Rebinding/CSRF) and LAN Bearer token check (`401 Unauthorized`) before routing to MCP handlers.
- **Optional stdio bridge**: Keep `@droidxray/mcp-stdio-bridge` (`tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs`, built from `src/*.ts` via `tsdown`) a zero-runtime-dependency Node.js CLI forwarding stdio to `http://127.0.0.1:<port>/mcp`.

## Tool & Schema Design for Frontier LLMs

- **State every rule once in the JSON Schema**: Express constraints via exact types, `enum`, `required`, numeric bounds, and `additionalProperties: false` rather than repeating rules in prose or embedding brittle few-shot examples that narrow edge-case handling.
- **Keep tool surface small and outputs bounded**: Stick to the frozen 14 built-in tools plus `DroidXRay.registerCustomTool`. Route every tool result through `McpOutputGuard` (`<= 32_768` UTF-8 bytes by default) with structured truncation (`truncated = true` + `nextOffset`/`nextCursor`).
- **Actionable tool-level recovery errors**: Return HTTP `200 OK` with MCP `isError = true` and a concise remediation message (e.g., invalid SQL syntax, missing optional probe) so the calling agent self-corrects without stack-trace dumps.
- **Semantic tool annotations**: Set accurate `readOnlyHint`, `destructiveHint`, `idempotentHint`, and `openWorldHint` metadata on each tool definition.

## Verification Checklist

1. Run JVM unit tests covering `G-MCP-01` (init + `202` notification), `G-MCP-02` (`5 MB` capture -> `256 KB` cap -> `<= 32 KB` paged response), `G-SEC-02/03`, and `G-SQL-01/02`.
2. Smoke-test end-to-end over `adb forward tcp:18080 tcp:18080` with `curl` or a live MCP client (`claude mcp add --transport http droidxray http://localhost:18080/mcp`).

## Deep References (Load On Demand)

- [reference/mcp_best_practices.md](reference/mcp_best_practices.md): Cross-cutting MCP naming, pagination, transport, and security best practices.
- [reference/evaluation.md](reference/evaluation.md): Designing realistic multi-tool agent evaluations once Milestone 1–4 tools are live.
