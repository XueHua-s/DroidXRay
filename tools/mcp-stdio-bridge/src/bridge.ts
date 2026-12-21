import { createInterface } from "node:readline";
import type { BridgeConfig } from "./config";
import { type CachedInitialize, type DeliverOutcome, McpSessionTransport } from "./session";
import { consumeSseStream } from "./sse";

interface JsonRpcEnvelope {
  id?: string | number | null;
  method?: string;
  params?: unknown;
}

/**
 * Bridges newline-delimited MCP JSON-RPC over stdio (`stdin`/`stdout`) to a DroidXRay Streamable
 * HTTP endpoint via [McpSessionTransport], keeping protocol diagnostics on `stderr`.
 */
export class McpStdioBridge {
  private readonly transport: McpSessionTransport;

  constructor(config: BridgeConfig) {
    this.transport = new McpSessionTransport(config, (message) => this.logError(message));
  }

  async run(): Promise<void> {
    this.transport.warmStartup();

    const rl = createInterface({
      input: process.stdin,
      crlfDelay: Number.POSITIVE_INFINITY,
    });

    for await (const rawLine of rl) {
      if (this.transport.isClosed) {
        break;
      }
      const line = rawLine.trim();
      if (line.length === 0) {
        continue;
      }
      await this.forwardLine(line);
    }

    await this.closeSession();
  }

  async closeSession(): Promise<void> {
    await this.transport.close();
  }

  private async forwardLine(line: string): Promise<void> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch (err) {
      this.logError(`Invalid JSON from stdin: ${formatError(err)}`);
      this.writeStdout(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        }),
      );
      return;
    }

    const requestId = extractRequestId(parsed);
    const isInitialize = extractMethod(parsed) === "initialize";
    if (isInitialize) {
      // Cache params so McpSessionTransport can silently re-handshake across Android app restarts.
      this.transport.cacheInitialize(extractInitializeParams(parsed));
    }

    const outcome = await this.transport.sendWithResilience({
      body: line,
      isInitialize,
      onOkResponse: (response) => this.deliverOkResponse(response),
    });

    if (outcome.kind === "error" && requestId !== undefined) {
      this.writeJsonRpcError(requestId, -32000, outcome.message);
    }
  }

  private async deliverOkResponse(response: Response): Promise<DeliverOutcome> {
    let emittedCount = 0;
    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    try {
      if (contentType.includes("text/event-stream")) {
        if (!response.body) {
          return { kind: "ok" };
        }
        await consumeSseStream(response.body, (payload) => {
          if (this.emitNormalizedJson(payload)) {
            emittedCount++;
          }
        });
        return { kind: "ok" };
      }

      const text = (await response.text()).trim();
      if (text.length > 0 && this.emitNormalizedJson(text)) {
        emittedCount++;
      }
      return { kind: "ok" };
    } catch (err) {
      return { kind: "transport_error", error: err, emittedCount };
    }
  }

  private emitNormalizedJson(raw: string): boolean {
    try {
      const normalized = JSON.stringify(JSON.parse(raw));
      this.writeStdout(normalized);
      return true;
    } catch (err) {
      this.logError(`Ignoring non-JSON response payload: ${formatError(err)}`);
      return false;
    }
  }

  private writeJsonRpcError(id: string | number | null, code: number, message: string): void {
    this.writeStdout(
      JSON.stringify({
        jsonrpc: "2.0",
        id,
        error: { code, message },
      }),
    );
  }

  private writeStdout(line: string): void {
    process.stdout.write(`${line}\n`);
  }

  private logError(message: string): void {
    process.stderr.write(`[droidxray-bridge] ${message}\n`);
  }
}

function extractRequestId(parsed: unknown): string | number | null | undefined {
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return undefined;
  }
  const envelope = parsed as JsonRpcEnvelope;
  if ("id" in envelope && envelope.id !== undefined) {
    return envelope.id;
  }
  return undefined;
}

function extractMethod(parsed: unknown): string | undefined {
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return undefined;
  }
  const envelope = parsed as JsonRpcEnvelope;
  return typeof envelope.method === "string" ? envelope.method : undefined;
}

function extractInitializeParams(parsed: unknown): CachedInitialize {
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { hasParams: false };
  }
  const envelope = parsed as JsonRpcEnvelope;
  if ("params" in envelope) {
    return { hasParams: true, params: envelope.params };
  }
  return { hasParams: false };
}

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
