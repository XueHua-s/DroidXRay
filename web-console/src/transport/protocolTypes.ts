import type { LogEntry } from "./probeTypes";

export type JsonRpcId = number | string;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse<T = unknown> {
  jsonrpc: "2.0";
  id: JsonRpcId | null;
  result?: T;
  error?: JsonRpcErrorObject;
}

export interface McpToolContentItem {
  type: "text";
  text: string;
}

export interface McpCallToolResult {
  content: McpToolContentItem[];
  isError?: boolean;
}

export interface McpToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpToolsListResult {
  tools: McpToolDescriptor[];
}

export interface McpTruncatedEnvelope {
  truncated: true;
  originalBytes?: number;
  returnedBytes?: number;
  maxBytes?: number;
  nextOffset?: number;
  nextCursor?: string;
  hint?: string;
  preview?: string;
  [key: string]: unknown;
}

export type ProbeStatusValue = "ACTIVE" | "AVAILABLE" | "UNAVAILABLE";

export interface ProbeActivationEntry {
  status: ProbeStatusValue | string;
  reason: string;
  details?: Record<string, string>;
}

export interface CrashSummary {
  timestampMs: number;
  threadName: string;
  exceptionClass: string;
  message: string | null;
}

export interface CrashSnapshot extends CrashSummary {
  stackTrace: string;
  processName: string | null;
  pid: number;
  recentLogs?: LogEntry[] | null;
}

export interface AppOverview {
  app?: {
    packageName: string;
    versionName: string | null;
    versionCode: number;
    debuggable: boolean;
  };
  process?: {
    pid: number;
    processName: string | null;
    isMainProcess: boolean;
    androidSdkInt: number;
    androidRelease: string;
    deviceModel: string;
  };
  foregroundActivity?: string | null;
  memory?: {
    usedBytes: number;
    allocatedBytes: number;
    maxBytes: number;
    usedPercent: number;
  };
  server?: {
    activePort: number;
    allowLanAccess: boolean;
  };
  crash?: {
    hasLastCrash: boolean;
    lastCrashSummary: CrashSummary | null;
  };
  discovered?: {
    sqliteDatabases: string[];
    kvNamespaces: {
      sharedPreferences: string[];
      dataStore: string[];
      mmkv: string[];
    };
  };
  probes?: Record<string, ProbeActivationEntry>;
}

export type DroidXRayEventTopic = "network_recorded" | "log_error" | "mock_matched";

export interface DroidXRayEvent {
  topic: DroidXRayEventTopic | "message";
  data: unknown;
  receivedAt: number;
}

export type ConnectionState = "connecting" | "connected" | "disconnected" | "unauthorized";

export type PanelId = "overview" | "network" | "sqlite" | "kv" | "files" | "ui" | "logs";

export interface ToastMessage {
  id: string;
  kind: "info" | "success" | "warning" | "error" | "mock";
  title: string;
  detail?: string;
}
