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

/* ---------- Network & Mock ---------- */
export interface NetworkRecordSummary {
  requestId: string;
  timestampMs: number;
  method: string;
  url: string;
  statusCode: number | null;
  durationMs: number;
  requestBytes: number;
  responseBytes: number;
  contentType: string | null;
  mocked: boolean;
  mockRuleId: string | null;
  error: string | null;
  bodySkippedReason: string | null;
  fromPreviousProcess?: boolean;
  previousPid?: number | null;
}

export interface NetworkListResponse {
  available: boolean;
  reason?: string;
  totalBuffered: number;
  bufferBytesUsed: number;
  bufferBytesMax: number;
  activeMockCount: number;
  records: NetworkRecordSummary[];
}

export interface NetworkDetailResponse {
  requestId: string;
  timestampMs: number;
  method: string;
  url: string;
  statusCode: number | null;
  durationMs: number;
  mocked: boolean;
  mockRuleId: string | null;
  error: string | null;
  requestHeaders: Record<string, string | string[]>;
  requestBody: string | null;
  requestBodyTruncated: boolean;
  responseHeaders: Record<string, string | string[]>;
  contentType: string | null;
  responseBytes: number;
  capturedResponseBytes: number;
  bodyOffset: number;
  returnedBodyLength: number;
  truncated: boolean;
  nextBodyOffset: number | null;
  bodySkippedReason: string | null;
  responseBody: string | null;
  fromPreviousProcess?: boolean;
  previousPid?: number | null;
}

export interface MockRule {
  ruleId: string;
  method: string;
  urlPattern: string;
  statusCode: number;
  responseHeaders: Record<string, string>;
  responseBody: string;
  delayMs: number;
  times: number;
  remainingTimes: number;
  hitCount: number;
  createdAtMs: number;
}

export interface MockRulesListResponse {
  removedCount?: number;
  rules: MockRule[];
}

export interface MockRuleUpsertResponse {
  rule: MockRule;
}

export interface MockMatchedEventPayload {
  ruleId: string;
  requestId: string;
  method: string;
  url: string;
  statusCode: number;
  remainingTimes: number;
  timestampMs: number;
}

/* ---------- SQLite ---------- */
export interface SqliteDatabaseInfo {
  name: string;
  source: "discovered" | "registered";
  writable: boolean;
  sizeBytes: number;
}

export interface SqliteListDbsResponse {
  databases: SqliteDatabaseInfo[];
}

export interface SqliteColumnInfo {
  cid: number;
  name: string;
  type: string;
  notNull: boolean;
  defaultValue: string | null;
  primaryKeyOrder: number;
}

export interface SqliteIndexInfo {
  name: string;
  unique: boolean;
  sql: string | null;
}

export interface SqliteTableSchema {
  name: string;
  type: "table" | "view";
  sql: string | null;
  columns: SqliteColumnInfo[];
  indexes: SqliteIndexInfo[];
}

export interface SqliteSchemaResponse {
  dbName: string;
  source: string;
  version: number;
  tables: SqliteTableSchema[];
}

export interface SqliteQueryResponse {
  dbName: string;
  sql: string;
  columns: string[];
  rows: unknown[][];
  rowCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  durationMs: number;
}

export interface SqliteMutationResponse {
  dbName: string;
  sql: string;
  affectedRows: number;
  lastInsertRowId?: number;
  durationMs: number;
}

/* ---------- Key-Value ---------- */
export type KvEngine = "SP" | "DATASTORE" | "MMKV";
export type KvValueType = "STRING" | "INT" | "LONG" | "FLOAT" | "DOUBLE" | "BOOLEAN" | "STRING_SET";

export interface KvStoreDescriptor {
  engine: KvEngine;
  storeName: string;
  available: boolean;
  entryCount: number | null;
  note?: string | null;
}

export interface KvStoresResponse {
  stores: KvStoreDescriptor[];
}

export interface MmkvCandidates {
  utf8?: string | null;
  int32?: number | null;
  int64?: string | number | null;
  float?: number | null;
  double?: number | null;
  bool?: boolean | null;
}

export interface KvEntry {
  key: string;
  valueType: string;
  value: unknown;
  typeHint?: string | null;
  rawByteLength?: number | null;
  candidates?: MmkvCandidates | null;
}

export interface KvEntriesResponse {
  engine: KvEngine;
  storeName: string;
  totalKeys: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  entries: KvEntry[];
}

/* ---------- Files ---------- */
export type SandboxRoot = "files" | "cache" | "external_files";

export interface FileEntry {
  name: string;
  relativePath: string;
  isDirectory: boolean;
  sizeBytes: number;
  lastModifiedMs: number;
}

export interface FsDirectoryResponse {
  root: SandboxRoot;
  relativePath: string;
  kind: "directory";
  entries: FileEntry[];
}

export interface FsFileResponse {
  root: SandboxRoot;
  relativePath: string;
  kind: "file";
  sizeBytes: number;
  lastModifiedMs: number;
  isBinary: boolean;
  encoding: string;
  offsetBytes: number;
  returnedBytes: number;
  truncated: boolean;
  nextOffsetBytes: number | null;
  content: string;
}

export type FsListOrReadResponse = FsDirectoryResponse | FsFileResponse;

/* ---------- UI Hierarchy ---------- */
export interface UiNode {
  id?: string | number;
  framework: "view" | "compose" | string;
  className?: string | null;
  role?: string | null;
  resourceId?: string | null;
  testTag?: string | null;
  text?: string | null;
  contentDescription?: string | null;
  bounds?: [number, number, number, number] | null;
  visible?: boolean;
  clickable?: boolean;
  enabled?: boolean;
  selected?: boolean;
  focused?: boolean;
  children?: UiNode[];
}

export interface UiDumpResponse {
  foregroundActivity: string | null;
  captureDurationMs: number;
  maxDepth: number;
  onlyVisible: boolean;
  includeComposeUnmerged: boolean;
  totalNodes: number;
  composeDetected: boolean;
  roots: UiNode[];
}

export type UiScreenshotCaptureMode = "pixel_copy" | "software_canvas" | string;

export interface UiScreenshotResult {
  objectUrl: string;
  screenWidth: number;
  screenHeight: number;
  captureMode: UiScreenshotCaptureMode;
  captureMs: number;
  byteLength: number;
  requestedMaxWidth: number;
}

/* ---------- Logs & Crash ---------- */
export type LogLevelCode = "V" | "D" | "I" | "W" | "E" | "F";

export interface LogEntry {
  timestamp: string;
  pid: number;
  tid: number;
  level: LogLevelCode;
  tag: string;
  message: string;
}

export interface LogsQueryResponse {
  hasLastCrash?: boolean;
  lastCrash?: CrashSnapshot | null;
  pid: number;
  minLevel: LogLevelCode;
  bufferedCount: number;
  matchedCount: number;
  returnedCount: number;
  entries: LogEntry[];
}

/* ---------- Events & Shell ---------- */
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
