import { AdbForwarder } from "./adb";
import type { BridgeConfig } from "./config";

const RETRY_BACKOFF_SCHEDULE_MS = [120, 250, 500, 800] as const;

export interface CachedInitialize {
  hasParams: boolean;
  params?: unknown;
}

export type DeliverOutcome =
  { kind: "ok" } | { kind: "transport_error"; error: unknown; emittedCount: number };

export type SendOutcome =
  | { kind: "ok" }
  | { kind: "closed" }
  | { kind: "stream_interrupted"; message: string }
  | { kind: "error"; message: string };

type RehandshakeResult =
  | { kind: "ok" }
  | { kind: "transport_error"; error: unknown }
  | { kind: "http_error"; status: number; statusText: string; bodyText: string };

/**
 * Owns Streamable HTTP transport resilience for DroidXRay:
 * - Proactive + reactive `adb forward` healing for loopback targets
 * - Exponential backoff across Android app restart/reinstall windows
 * - Transparent `Mcp-Session-Id` re-handshake on transport drops or HTTP 404/invalid-session
 */
export class McpSessionTransport {
  private readonly config: BridgeConfig;
  private readonly adbForwarder: AdbForwarder;
  private readonly shutdownController = new AbortController();
  private readonly logError: (message: string) => void;

  private sessionId: string | null = null;
  // Cached client `initialize` params replayed silently on `hadTransportDrop` or HTTP 404/invalid-session.
  private cachedInitialize: CachedInitialize | null = null;
  // Latched on fetch/stream drop or session rejection so the next non-initialize call re-handshakes first.
  private hadTransportDrop = false;
  private reinitSeq = 0;
  private closed = false;

  constructor(config: BridgeConfig, logError: (message: string) => void) {
    this.config = config;
    this.logError = logError;
    this.adbForwarder = new AdbForwarder({
      enabled: config.adbEnabled,
      adbBin: config.adbBin,
      port: config.port,
      ...(config.serial ? { serial: config.serial } : {}),
      logError,
    });
  }

  get isClosed(): boolean {
    return this.closed;
  }

  warmStartup(): void {
    this.adbForwarder.warmStartup();
  }

  /** Caches client `initialize` params for silent re-handshake after app restart or 404 eviction. */
  cacheInitialize(cached: CachedInitialize): void {
    this.cachedInitialize = cached;
  }

  /**
   * Sends one JSON-RPC payload with retry and transparent session recovery.
   * Invariants: client `initialize` bypasses session headers/re-handshake; HTTP session-rejection
   * re-handshake runs at most once per call (`rehandshakedOnHttpRejection`); partial SSE delivery
   * (`emittedCount > 0`) returns `stream_interrupted` rather than replaying duplicate frames.
   */
  async sendWithResilience(options: {
    body: string;
    isInitialize: boolean;
    onOkResponse: (response: Response) => Promise<DeliverOutcome>;
  }): Promise<SendOutcome> {
    await this.adbForwarder.waitForStartup();

    const deadline = Date.now() + this.config.retryWindowMs;
    let attempt = 0;
    let rehandshakedOnHttpRejection = false;

    while (!this.closed) {
      if (this.hadTransportDrop && !options.isInitialize && this.cachedInitialize !== null) {
        const rehandshake = await this.performRehandshake();
        if (rehandshake.kind === "transport_error") {
          const retryOutcome = await this.handleTransportFailure(
            rehandshake.error,
            attempt,
            deadline,
          );
          if (retryOutcome !== "retry") {
            return retryOutcome;
          }
          attempt++;
          continue;
        }
        if (rehandshake.kind === "http_error") {
          const msg = formatHttpError(
            rehandshake.status,
            rehandshake.statusText,
            rehandshake.bodyText,
          );
          this.logError(`Session re-handshake failed: ${msg}`);
          return { kind: "error", message: msg };
        }
        this.hadTransportDrop = false;
      }

      let response: Response;
      try {
        response = await fetch(this.config.url, {
          method: "POST",
          headers: this.buildPostHeaders(!options.isInitialize),
          body: options.body,
          signal: this.shutdownController.signal,
        });
      } catch (err) {
        if (this.closed) {
          return { kind: "closed" };
        }
        this.hadTransportDrop = true;
        const retryOutcome = await this.handleTransportFailure(err, attempt, deadline);
        if (retryOutcome !== "retry") {
          return retryOutcome;
        }
        attempt++;
        continue;
      }

      this.adbForwarder.noteConnectionHealthy();

      if (response.status === 202 || response.status === 204) {
        this.captureSessionHeader(response, options.isInitialize);
        await response.body?.cancel();
        return { kind: "ok" };
      }

      if (!response.ok) {
        const bodyText = await safeReadText(response);
        if (
          !options.isInitialize &&
          this.cachedInitialize !== null &&
          !rehandshakedOnHttpRejection &&
          isInvalidSessionResponse(response.status, bodyText)
        ) {
          rehandshakedOnHttpRejection = true;
          this.hadTransportDrop = true;
          this.logError(`Session rejected (HTTP ${response.status}); re-handshaking MCP session`);
          continue;
        }

        const msg = formatHttpError(response.status, response.statusText, bodyText);
        this.logError(msg);
        return { kind: "error", message: msg };
      }

      this.captureSessionHeader(response, options.isInitialize);

      const delivered = await options.onOkResponse(response);
      if (delivered.kind === "ok") {
        return { kind: "ok" };
      }
      if (this.closed) {
        return { kind: "closed" };
      }

      this.hadTransportDrop = true;
      if (delivered.emittedCount > 0) {
        // Partial output already reached stdout; retrying the POST would duplicate JSON-RPC messages.
        const msg = `HTTP stream interrupted from ${this.config.url}: ${formatError(delivered.error)}`;
        this.logError(msg);
        return { kind: "stream_interrupted", message: msg };
      }

      const retryOutcome = await this.handleTransportFailure(delivered.error, attempt, deadline);
      if (retryOutcome !== "retry") {
        return retryOutcome;
      }
      attempt++;
    }

    return { kind: "closed" };
  }

  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.shutdownController.abort();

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

  private captureSessionHeader(response: Response, isInitialize: boolean): void {
    const returnedSession = response.headers.get("mcp-session-id");
    if (returnedSession) {
      this.sessionId = returnedSession;
    }
    if (isInitialize) {
      this.hadTransportDrop = false;
    }
  }

  // Replays cached `initialize` (synthetic id) + `notifications/initialized`, draining output off stdout.
  private async performRehandshake(): Promise<RehandshakeResult> {
    if (this.cachedInitialize === null) {
      return { kind: "ok" };
    }

    this.reinitSeq++;
    const initPayload: Record<string, unknown> = {
      jsonrpc: "2.0",
      id: `__droidxray_reinit_${this.reinitSeq}`,
      method: "initialize",
    };
    if (this.cachedInitialize.hasParams) {
      initPayload.params = this.cachedInitialize.params;
    }

    let initResponse: Response;
    try {
      initResponse = await fetch(this.config.url, {
        method: "POST",
        headers: this.buildPostHeaders(false),
        body: JSON.stringify(initPayload),
        signal: this.shutdownController.signal,
      });
    } catch (err) {
      return { kind: "transport_error", error: err };
    }

    if (!initResponse.ok) {
      const bodyText = await safeReadText(initResponse);
      return {
        kind: "http_error",
        status: initResponse.status,
        statusText: initResponse.statusText,
        bodyText,
      };
    }

    const newSessionId = initResponse.headers.get("mcp-session-id");
    try {
      await drainResponse(initResponse);
    } catch (err) {
      return { kind: "transport_error", error: err };
    }

    this.sessionId = newSessionId;

    let notifResponse: Response;
    try {
      notifResponse = await fetch(this.config.url, {
        method: "POST",
        headers: this.buildPostHeaders(true),
        body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
        signal: this.shutdownController.signal,
      });
    } catch (err) {
      return { kind: "transport_error", error: err };
    }

    if (!notifResponse.ok && notifResponse.status !== 202 && notifResponse.status !== 204) {
      const bodyText = await safeReadText(notifResponse);
      return {
        kind: "http_error",
        status: notifResponse.status,
        statusText: notifResponse.statusText,
        bodyText,
      };
    }

    await notifResponse.body?.cancel();
    this.adbForwarder.noteConnectionHealthy();
    return { kind: "ok" };
  }

  private async handleTransportFailure(
    err: unknown,
    attempt: number,
    deadline: number,
  ): Promise<"retry" | SendOutcome> {
    this.adbForwarder.flushStartupWarning();

    const now = Date.now();
    if (this.config.retryWindowMs === 0 || now >= deadline) {
      const msg = `HTTP transport error contacting ${this.config.url}: ${formatError(err)}`;
      this.logError(msg);
      return { kind: "error", message: msg };
    }

    await this.adbForwarder.ensureForward("retry");
    if (this.closed) {
      return { kind: "closed" };
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      const msg = `HTTP transport error contacting ${this.config.url}: ${formatError(err)}`;
      this.logError(msg);
      return { kind: "error", message: msg };
    }

    const backoffMs =
      RETRY_BACKOFF_SCHEDULE_MS[Math.min(attempt, RETRY_BACKOFF_SCHEDULE_MS.length - 1)] ?? 800;
    const stillOpen = await sleep(Math.min(backoffMs, remainingMs), this.shutdownController.signal);
    return stillOpen ? "retry" : { kind: "closed" };
  }

  private buildPostHeaders(includeSession: boolean): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (includeSession && this.sessionId) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    if (this.config.token) {
      headers.Authorization = `Bearer ${this.config.token}`;
    }
    return headers;
  }
}

// MCP Streamable HTTP uses 404 for unknown sessions; 400/410 require session-error text so
// normal JSON-RPC validation errors do not trigger spurious re-handshakes.
function isInvalidSessionResponse(status: number, bodyText: string): boolean {
  if (status === 404) {
    return true;
  }
  if (status === 400 || status === 410) {
    return (
      /\bsession\b/i.test(bodyText) &&
      /\b(invalid|unknown|expired|not\s+found|missing|closed)\b/i.test(bodyText)
    );
  }
  return false;
}

function formatHttpError(status: number, statusText: string, bodyText: string): string {
  return `HTTP ${status} ${statusText}${bodyText ? `: ${bodyText}` : ""}`;
}

async function drainResponse(response: Response): Promise<void> {
  if (response.status === 202 || response.status === 204 || !response.body) {
    await response.body?.cancel();
    return;
  }
  await response.text();
}

async function safeReadText(response: Response): Promise<string> {
  try {
    return (await response.text()).trim().slice(0, 512);
  } catch {
    return "";
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<boolean> {
  if (ms <= 0 || signal.aborted) {
    return Promise.resolve(!signal.aborted);
  }
  return new Promise((resolve) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
