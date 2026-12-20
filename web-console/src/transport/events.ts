import type { ConnectionState, DroidMcpEvent, DroidMcpEventTopic } from "./types";

const KNOWN_TOPICS: readonly DroidMcpEventTopic[] = [
  "network_recorded",
  "log_error",
  "mock_matched",
];

export interface EventStreamOptions {
  baseUrl?: string;
  getToken?: () => string | null;
  initialRetryMs?: number;
  maxRetryMs?: number;
  onStateChange?: (state: ConnectionState) => void;
  onEvent?: (event: DroidMcpEvent) => void;
}

function parseEventData(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed;
  }
}

export class DroidMcpEventStream {
  private readonly endpoint: string;
  private readonly getToken: () => string | null;
  private readonly initialRetryMs: number;
  private readonly maxRetryMs: number;
  private readonly onStateChange?: (state: ConnectionState) => void;
  private readonly onEvent?: (event: DroidMcpEvent) => void;

  private active = false;
  private retryMs: number;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private eventSource: EventSource | null = null;
  private fetchController: AbortController | null = null;

  constructor(options: EventStreamOptions = {}) {
    const base = (options.baseUrl ?? "").replace(/\/$/, "");
    this.endpoint = `${base}/api/v1/events`;
    this.getToken = options.getToken ?? (() => null);
    this.initialRetryMs = options.initialRetryMs ?? 1_000;
    this.maxRetryMs = options.maxRetryMs ?? 15_000;
    this.retryMs = this.initialRetryMs;
    this.onStateChange = options.onStateChange;
    this.onEvent = options.onEvent;
  }

  start(): void {
    if (this.active) {
      return;
    }
    this.active = true;
    this.retryMs = this.initialRetryMs;
    this.connect();
  }

  reconnect(): void {
    this.cleanupConnection();
    if (!this.active) {
      this.active = true;
    }
    this.retryMs = this.initialRetryMs;
    this.connect();
  }

  stop(): void {
    this.active = false;
    this.cleanupConnection();
    this.onStateChange?.("disconnected");
  }

  private connect(): void {
    if (!this.active) {
      return;
    }
    this.cleanupConnection();
    this.onStateChange?.("connecting");

    const token = this.getToken();
    if (token) {
      void this.connectWithFetch(token);
      return;
    }

    this.connectWithEventSource();
  }

  private connectWithEventSource(): void {
    const source = new EventSource(this.endpoint);
    this.eventSource = source;

    source.onopen = () => {
      this.retryMs = this.initialRetryMs;
      this.onStateChange?.("connected");
    };

    for (const topic of KNOWN_TOPICS) {
      source.addEventListener(topic, (rawEvent) => {
        const msg = rawEvent as MessageEvent<string>;
        this.emit(topic, msg.data);
      });
    }

    source.onmessage = (msg) => {
      this.emit("message", msg.data);
    };

    source.onerror = () => {
      source.close();
      if (this.eventSource === source) {
        this.eventSource = null;
      }
      this.scheduleReconnect("disconnected");
    };
  }

  private async connectWithFetch(token: string): Promise<void> {
    const controller = new AbortController();
    this.fetchController = controller;

    try {
      const response = await fetch(this.endpoint, {
        method: "GET",
        headers: {
          Accept: "text/event-stream",
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        this.onStateChange?.("unauthorized");
        return;
      }

      if (!response.ok || !response.body) {
        this.scheduleReconnect("disconnected");
        return;
      }

      this.retryMs = this.initialRetryMs;
      this.onStateChange?.("connected");
      await this.readSseBody(response.body);

      if (this.active && !controller.signal.aborted) {
        this.scheduleReconnect("disconnected");
      }
    } catch {
      if (this.active && !controller.signal.aborted) {
        this.scheduleReconnect("disconnected");
      }
    }
  }

  private async readSseBody(body: ReadableStream<Uint8Array>): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let currentTopic: DroidMcpEvent["topic"] = "message";
    let dataLines: string[] = [];

    const flush = () => {
      if (dataLines.length > 0) {
        this.emit(currentTopic, dataLines.join("\n"));
      }
      currentTopic = "message";
      dataLines = [];
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        flush();
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (line === "") {
          flush();
          continue;
        }
        if (line.startsWith(":")) {
          continue;
        }
        if (line.startsWith("event:")) {
          const rawTopic = line.slice(6).trim();
          currentTopic = KNOWN_TOPICS.includes(rawTopic as DroidMcpEventTopic)
            ? (rawTopic as DroidMcpEventTopic)
            : "message";
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
    }
  }

  private emit(topic: DroidMcpEvent["topic"], rawData: string): void {
    this.onEvent?.({
      topic,
      data: parseEventData(rawData),
      receivedAt: Date.now(),
    });
  }

  private scheduleReconnect(state: ConnectionState): void {
    this.onStateChange?.(state);
    if (!this.active) {
      return;
    }
    const delay = this.retryMs;
    this.retryMs = Math.min(this.retryMs * 2, this.maxRetryMs);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  private cleanupConnection(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    if (this.fetchController) {
      this.fetchController.abort();
      this.fetchController = null;
    }
  }
}
