import { createInterface } from "node:readline";
import type { BridgeConfig } from "./config";
import { consumeSseStream } from "./sse";

interface JsonRpcEnvelope {
  id?: string | number | null;
  method?: string;
}

export class McpStdioBridge {
  private readonly config: BridgeConfig;
  private sessionId: string | null = null;
  private closed = false;

  constructor(config: BridgeConfig) {
    this.config = config;
  }

  async run(): Promise<void> {
    const rl = createInterface({
      input: process.stdin,
      crlfDelay: Number.POSITIVE_INFINITY,
    });

    for await (const rawLine of rl) {
      if (this.closed) {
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
    if (this.closed) {
      return;
    }
    this.closed = true;

    const currentSession = this.sessionId;
    if (!currentSession) {
      return;
    }
    this.sessionId = null;

    const headers: Record<string, string> = {
      "Mcp-Session-Id": currentSession,
    };
    if (this.config.token) {
      headers.Authorization = `Bearer ${this.config.token}`;
    }

    try {
      await fetch(this.config.url, {
        method: "DELETE",
        headers,
        signal: AbortSignal.timeout(2_000),
      });
    } catch (err) {
      this.logError(`Failed to close session ${currentSession}: ${formatError(err)}`);
    }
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
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (this.sessionId) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    if (this.config.token) {
      headers.Authorization = `Bearer ${this.config.token}`;
    }

    let response: Response;
    try {
      response = await fetch(this.config.url, {
        method: "POST",
        headers,
        body: line,
      });
    } catch (err) {
      const msg = `HTTP transport error contacting ${this.config.url}: ${formatError(err)}`;
      this.logError(msg);
      if (requestId !== undefined) {
        this.writeJsonRpcError(requestId, -32000, msg);
      }
      return;
    }

    const returnedSession = response.headers.get("mcp-session-id");
    if (returnedSession) {
      this.sessionId = returnedSession;
    }

    if (response.status === 202 || response.status === 204) {
      await response.body?.cancel();
      return;
    }

    if (!response.ok) {
      const bodyText = await safeReadText(response);
      const msg = `HTTP ${response.status} ${response.statusText}${bodyText ? `: ${bodyText}` : ""}`;
      this.logError(msg);
      if (requestId !== undefined) {
        this.writeJsonRpcError(requestId, -32000, msg);
      }
      return;
    }

    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    if (contentType.includes("text/event-stream")) {
      if (!response.body) {
        return;
      }
      await consumeSseStream(response.body, (payload) => {
        this.emitNormalizedJson(payload);
      });
      return;
    }

    const text = (await response.text()).trim();
    if (text.length > 0) {
      this.emitNormalizedJson(text);
    }
  }

  private emitNormalizedJson(raw: string): void {
    try {
      const normalized = JSON.stringify(JSON.parse(raw));
      this.writeStdout(normalized);
    } catch (err) {
      this.logError(`Ignoring non-JSON response payload: ${formatError(err)}`);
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
    process.stderr.write(`[droidmcp-bridge] ${message}\n`);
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

async function safeReadText(response: Response): Promise<string> {
  try {
    return (await response.text()).trim().slice(0, 512);
  } catch {
    return "";
  }
}

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
