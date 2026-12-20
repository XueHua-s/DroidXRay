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

export interface ProbeStatusMap {
  [probeName: string]: string | boolean | Record<string, unknown>;
}

export interface AppOverview {
  packageName?: string;
  versionName?: string;
  versionCode?: number;
  pid?: number;
  processName?: string;
  foregroundActivity?: string | null;
  serverVersion?: string;
  protocolVersion?: string;
  memory?: {
    usedMb?: number;
    maxMb?: number;
    freeMb?: number;
  };
  hasLastCrash?: boolean;
  databases?: string[];
  kvStores?: string[];
  probes?: ProbeStatusMap;
  [key: string]: unknown;
}

export type DroidMcpEventTopic = "network_recorded" | "log_error" | "mock_matched";

export interface DroidMcpEvent {
  topic: DroidMcpEventTopic | "message";
  data: unknown;
  receivedAt: number;
}

export type ConnectionState = "connecting" | "connected" | "disconnected" | "unauthorized";
