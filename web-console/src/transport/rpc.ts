import type { SandboxRoot, UiScreenshotResult } from "./probeTypes";
import type {
  JsonRpcRequest,
  JsonRpcResponse,
  McpCallToolResult,
  McpToolsListResult,
  McpTruncatedEnvelope,
} from "./protocolTypes";
import { isMcpTruncatedEnvelope } from "./session";

export class RpcClientError extends Error {
  readonly status?: number;
  readonly rpcCode?: number;
  readonly errorCode?: string;
  readonly data?: unknown;

  constructor(
    message: string,
    options?: { status?: number; rpcCode?: number; errorCode?: string; data?: unknown },
  ) {
    super(message);
    this.name = "RpcClientError";
    this.status = options?.status;
    this.rpcCode = options?.rpcCode;
    this.errorCode = options?.errorCode;
    this.data = options?.data;
  }
}

export interface RpcClientOptions {
  baseUrl?: string;
  getToken?: () => string | null;
  onUnauthorized?: () => void;
  timeoutMs?: number;
}

export interface ToolCallOutcome<T> {
  data: T | null;
  truncatedEnvelope: McpTruncatedEnvelope | null;
}

function parseToolError(rawText: string, toolName: string): RpcClientError {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: string | { code?: string; message?: string; detail?: string };
      code?: string;
      message?: string;
      detail?: string;
    };
    const code =
      typeof parsed.error === "object" && parsed.error !== null
        ? parsed.error.code
        : (parsed.code ?? (typeof parsed.error === "string" ? parsed.error : undefined));
    const msg =
      typeof parsed.error === "object" && parsed.error !== null
        ? parsed.error.message
        : parsed.message;
    const detail =
      typeof parsed.error === "object" && parsed.error !== null
        ? parsed.error.detail
        : parsed.detail;
    const fullMsg = [msg ?? rawText, detail].filter(Boolean).join(" — ");
    return new RpcClientError(fullMsg || `Tool ${toolName} returned an error`, {
      errorCode: code,
      data: parsed,
    });
  } catch {
    return new RpcClientError(rawText || `Tool ${toolName} returned an error`);
  }
}

function parseHeaderInt(raw: string | null, fallback = 0): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export class DroidXRayRpcClient {
  private readonly baseUrl: string;
  private readonly endpoint: string;
  private readonly getToken: () => string | null;
  private readonly onUnauthorized?: () => void;
  private readonly timeoutMs: number;
  private nextId = 1;

  constructor(options: RpcClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "").replace(/\/$/, "");
    this.endpoint = `${this.baseUrl}/api/v1/rpc`;
    this.getToken = options.getToken ?? (() => null);
    this.onUnauthorized = options.onUnauthorized;
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { ...(extra ?? {}) };
    const token = this.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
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

    const headers = this.authHeaders({
      "Content-Type": "application/json",
      Accept: "application/json",
    });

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

      if (response.status === 401) {
        this.onUnauthorized?.();
      }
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

  async listTools(signal?: AbortSignal): Promise<McpToolsListResult> {
    return this.call<McpToolsListResult>("tools/list", {}, signal);
  }

  async callToolWithEnvelope<T = unknown>(
    name: string,
    args: Record<string, unknown> = {},
    signal?: AbortSignal,
  ): Promise<ToolCallOutcome<T>> {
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
        throw parseToolError(firstText ?? `Tool ${name} failed`, name);
      }
      if (firstText !== undefined) {
        try {
          const parsed = JSON.parse(firstText) as unknown;
          if (isMcpTruncatedEnvelope(parsed)) {
            return { data: null, truncatedEnvelope: parsed as McpTruncatedEnvelope };
          }
          return { data: parsed as T, truncatedEnvelope: null };
        } catch {
          return { data: firstText as T, truncatedEnvelope: null };
        }
      }
    }

    return { data: result as T, truncatedEnvelope: null };
  }

  async callTool<T = unknown>(
    name: string,
    args: Record<string, unknown> = {},
    signal?: AbortSignal,
  ): Promise<T> {
    const outcome = await this.callToolWithEnvelope<T>(name, args, signal);
    if (outcome.truncatedEnvelope) {
      throw new RpcClientError(
        outcome.truncatedEnvelope.hint ??
          `Response truncated at ${outcome.truncatedEnvelope.returnedBytes ?? 0} of ${outcome.truncatedEnvelope.originalBytes ?? 0} bytes.`,
        { errorCode: "TRUNCATED_ENVELOPE", data: outcome.truncatedEnvelope },
      );
    }
    return outcome.data as T;
  }

  async fetchUiScreenshot(
    maxWidth = 540,
    quality = 78,
    signal?: AbortSignal,
  ): Promise<UiScreenshotResult | null> {
    const params = new URLSearchParams({
      maxWidth: String(maxWidth),
      quality: String(quality),
    });
    const url = `${this.baseUrl}/api/v1/ui/screenshot?${params.toString()}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onExternalAbort = () => controller.abort();
    signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: this.authHeaders({
          "Cache-Control": "no-store",
          Accept: "image/webp,image/*;q=0.8",
        }),
        cache: "no-store",
        signal: controller.signal,
      });

      if (response.status === 401) {
        this.onUnauthorized?.();
        return null;
      }
      if (!response.ok) {
        return null;
      }

      const blob = await response.blob();
      if (blob.size <= 0 || controller.signal.aborted) {
        return null;
      }

      const objectUrl = URL.createObjectURL(blob);
      const screenWidth = parseHeaderInt(response.headers.get("X-DroidXRay-Screen-Width"), 0);
      const screenHeight = parseHeaderInt(response.headers.get("X-DroidXRay-Screen-Height"), 0);
      const captureMode = response.headers.get("X-DroidXRay-Capture-Mode")?.trim() || "pixel_copy";
      const captureMs = parseHeaderInt(response.headers.get("X-DroidXRay-Capture-Ms"), 0);

      return {
        objectUrl,
        screenWidth,
        screenHeight,
        captureMode,
        captureMs,
        byteLength: blob.size,
        requestedMaxWidth: maxWidth,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  buildDbDownloadUrl(dbName: string): string {
    const token = this.getToken();
    const tokenPart = token ? `&token=${encodeURIComponent(token)}` : "";
    return `${this.baseUrl}/api/v1/db/download?dbName=${encodeURIComponent(dbName)}${tokenPart}`;
  }

  async downloadFile(root: SandboxRoot, relativePath: string, fileName: string): Promise<void> {
    const params = new URLSearchParams({ root, path: relativePath });
    const url = `${this.baseUrl}/api/v1/files/download?${params.toString()}`;
    const response = await fetch(url, {
      method: "GET",
      headers: this.authHeaders(),
    });
    if (response.status === 401) {
      this.onUnauthorized?.();
    }
    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new RpcClientError(`Download failed (${response.status}): ${errText}`, {
        status: response.status,
      });
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName || "download.bin";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  uploadFile(
    root: SandboxRoot,
    relativePath: string,
    file: File,
    onProgress?: (pct: number) => void,
  ): Promise<{ root: string; relativePath: string; sizeBytes: number; success: boolean }> {
    return new Promise((resolve, reject) => {
      const params = new URLSearchParams({ root, path: relativePath });
      const url = `${this.baseUrl}/api/v1/files/upload?${params.toString()}`;
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url, true);
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      const token = this.getToken();
      if (token) {
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      }
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          onProgress?.(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
        }
      };
      xhr.onerror = () => reject(new RpcClientError("Network error during upload"));
      xhr.onload = () => {
        if (xhr.status === 401) {
          this.onUnauthorized?.();
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(
            new RpcClientError(
              `Upload failed (HTTP ${xhr.status}): ${xhr.responseText || xhr.statusText}`,
              { status: xhr.status },
            ),
          );
          return;
        }
        try {
          resolve(
            JSON.parse(xhr.responseText) as {
              root: string;
              relativePath: string;
              sizeBytes: number;
              success: boolean;
            },
          );
        } catch {
          resolve({ root, relativePath, sizeBytes: file.size, success: true });
        }
      };
      xhr.send(file);
    });
  }
}
