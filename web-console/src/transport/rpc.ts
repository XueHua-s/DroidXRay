import type { JsonRpcRequest, JsonRpcResponse, McpCallToolResult } from "./types";

export class RpcClientError extends Error {
  readonly status?: number;
  readonly rpcCode?: number;
  readonly data?: unknown;

  constructor(message: string, options?: { status?: number; rpcCode?: number; data?: unknown }) {
    super(message);
    this.name = "RpcClientError";
    this.status = options?.status;
    this.rpcCode = options?.rpcCode;
    this.data = options?.data;
  }
}

export interface RpcClientOptions {
  baseUrl?: string;
  getToken?: () => string | null;
  timeoutMs?: number;
}

export class DroidMcpRpcClient {
  private readonly endpoint: string;
  private readonly getToken: () => string | null;
  private readonly timeoutMs: number;
  private nextId = 1;

  constructor(options: RpcClientOptions = {}) {
    const base = (options.baseUrl ?? "").replace(/\/$/, "");
    this.endpoint = `${base}/api/v1/rpc`;
    this.getToken = options.getToken ?? (() => null);
    this.timeoutMs = options.timeoutMs ?? 10_000;
  }

  async call<T = unknown>(
    method: string,
    params?: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<T> {
    const id = this.nextId++;
    const payload: JsonRpcRequest = {
      jsonrpc: "2.0",
      id,
      method,
      ...(params !== undefined ? { params } : {}),
    };

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    const token = this.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onExternalAbort = () => controller.abort();
    signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new RpcClientError(`HTTP ${response.status} ${response.statusText}`, {
          status: response.status,
        });
      }

      const body = (await response.json()) as JsonRpcResponse<T>;
      if (body.error) {
        throw new RpcClientError(body.error.message, {
          rpcCode: body.error.code,
          data: body.error.data,
        });
      }
      if (body.result === undefined) {
        throw new RpcClientError("JSON-RPC response missing result payload");
      }
      return body.result;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  async callTool<T = unknown>(
    name: string,
    args: Record<string, unknown> = {},
    signal?: AbortSignal,
  ): Promise<T> {
    const result = await this.call<McpCallToolResult | T>(
      "tools/call",
      { name, arguments: args },
      signal,
    );

    if (
      typeof result === "object" &&
      result !== null &&
      "content" in result &&
      Array.isArray(result.content)
    ) {
      const firstText = result.content.find((item) => item.type === "text")?.text;
      if (result.isError) {
        throw new RpcClientError(firstText ?? `Tool ${name} returned an error`);
      }
      if (firstText !== undefined) {
        try {
          return JSON.parse(firstText) as T;
        } catch {
          return firstText as T;
        }
      }
    }

    return result as T;
  }
}
