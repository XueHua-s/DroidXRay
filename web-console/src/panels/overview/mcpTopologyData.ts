import type { BadgeTone } from "../../components/ShellPrimitives";
import type { TranslationKey } from "../../i18n";
import type { PanelId } from "../../transport";

export type TopologyNodeStatus = "ACTIVE" | "AVAILABLE" | "UNAVAILABLE";

export interface TopologyLayout {
  canvasHeight: number;
  padY: number;
  rowHeight: number;
  rowGap: number;
  col1X: number;
  col1W: number;
  col2X: number;
  col2W: number;
  col3X: number;
  col3W: number;
  clientY: number;
  clientH: number;
  clientPortX: number;
  clientPortY: number;
  kernelY: number;
  kernelH: number;
  kernelInX: number;
  kernelOutX: number;
  kernelMidY: number;
}

export function normalizeNodeStatus(raw: string | undefined): TopologyNodeStatus {
  const upper = (raw ?? "").toUpperCase();
  if (upper === "ACTIVE") return "ACTIVE";
  if (upper === "AVAILABLE") return "AVAILABLE";
  return "UNAVAILABLE";
}

export function nodeStatusTone(status: TopologyNodeStatus): BadgeTone {
  if (status === "ACTIVE") return "success";
  if (status === "AVAILABLE") return "warning";
  return "neutral";
}

export function nodeStatusDotVar(status: TopologyNodeStatus): string {
  if (status === "ACTIVE") return "var(--dm-success-dot)";
  if (status === "AVAILABLE") return "var(--dm-warning-dot)";
  return "var(--dm-neutral-dot)";
}

export function cubicBezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(44, (x2 - x1) * 0.48);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function computeTopologyLayout(canvasWidth: number, rightCount: number): TopologyLayout {
  const padX = 18;
  const padY = 18;
  const rowHeight = 46;
  const rowGap = 10;
  const canvasHeight = Math.max(360, padY * 2 + rightCount * rowHeight + (rightCount - 1) * rowGap);

  const innerW = canvasWidth - padX * 2;
  const colGap = Math.max(32, Math.round(innerW * 0.058));
  const avail = innerW - colGap * 2;
  const col1W = Math.round(avail * 0.24);
  const col2W = Math.round(avail * 0.35);
  const col3W = avail - col1W - col2W;

  const col1X = padX;
  const col2X = col1X + col1W + colGap;
  const col3X = col2X + col2W + colGap;

  const clientH = 128;
  const clientY = Math.round((canvasHeight - clientH) / 2);
  const kernelH = 172;
  const kernelY = Math.round((canvasHeight - kernelH) / 2);

  return {
    canvasHeight,
    padY,
    rowHeight,
    rowGap,
    col1X,
    col1W,
    col2X,
    col2W,
    col3X,
    col3W,
    clientY,
    clientH,
    clientPortX: col1X + col1W,
    clientPortY: clientY + Math.round(clientH / 2),
    kernelY,
    kernelH,
    kernelInX: col2X,
    kernelOutX: col2X + col2W,
    kernelMidY: kernelY + Math.round(kernelH / 2),
  };
}

export interface ProbeNodeSpec {
  id: string;
  probeKey: string;
  labelKey: TranslationKey;
  panelId: PanelId;
  toolNames: readonly string[];
}

export const PROBE_NODE_SPECS: readonly ProbeNodeSpec[] = [
  {
    id: "overview_logcat",
    probeKey: "overview_logcat",
    labelKey: "overview.probeOverviewLogcat",
    panelId: "logs",
    toolNames: ["app_get_overview", "logs_query_recent"],
  },
  {
    id: "network",
    probeKey: "network",
    labelKey: "overview.probeNetwork",
    panelId: "network",
    toolNames: [
      "network_list_recent",
      "network_get_detail",
      "network_upsert_mock_rule",
      "network_remove_mock_rules",
    ],
  },
  {
    id: "sqlite",
    probeKey: "sqlite",
    labelKey: "overview.probeSqlite",
    panelId: "sqlite",
    toolNames: ["db_inspect_schema", "db_execute_query", "db_execute_mutation"],
  },
  {
    id: "kv",
    probeKey: "kv",
    labelKey: "overview.probeKv",
    panelId: "kv",
    toolNames: ["kv_list_stores_and_keys", "kv_mutate_entry"],
  },
  {
    id: "files",
    probeKey: "files",
    labelKey: "overview.probeFiles",
    panelId: "files",
    toolNames: ["fs_list_or_read", "fs_write_or_delete"],
  },
  {
    id: "ui_tree",
    probeKey: "ui_tree",
    labelKey: "overview.probeUiTree",
    panelId: "ui",
    toolNames: ["ui_dump_hierarchy", "ui_perform_action"],
  },
];

export const PROBE_SPEC_BY_KEY: ReadonlyMap<string, ProbeNodeSpec> = new Map(
  PROBE_NODE_SPECS.map((spec) => [spec.probeKey, spec]),
);

export const BUILTIN_TOOL_SET = new Set<string>(PROBE_NODE_SPECS.flatMap((spec) => spec.toolNames));

export const MUTATING_TOOL_SET = new Set<string>([
  "network_upsert_mock_rule",
  "network_remove_mock_rules",
  "db_execute_mutation",
  "kv_mutate_entry",
  "fs_write_or_delete",
  "ui_perform_action",
]);

export function buildSchemaDefaultArgs(
  schema?: Record<string, unknown>,
  options?: { includeOptional?: boolean },
): string {
  const props = schema?.properties;
  if (!props || typeof props !== "object") {
    return "{}";
  }
  const required = new Set<string>(
    Array.isArray(schema?.required) ? (schema.required as string[]) : [],
  );
  const entries = Object.entries(props as Record<string, unknown>);
  const skipOptional = !options?.includeOptional && entries.length > 3;
  const template: Record<string, unknown> = {};
  for (const [key, rawDef] of entries) {
    if (skipOptional && !required.has(key)) {
      continue;
    }
    if (rawDef && typeof rawDef === "object") {
      const def = rawDef as Record<string, unknown>;
      if ("default" in def) {
        template[key] = def.default;
      } else if (def.type === "boolean") {
        template[key] = false;
      } else if (def.type === "integer" || def.type === "number") {
        template[key] = 0;
      } else if (def.type === "object") {
        template[key] = {};
      } else if (def.type === "array") {
        template[key] = [];
      } else {
        template[key] = "";
      }
    }
  }
  return JSON.stringify(template, null, 2);
}

export function extractSchemaParamNames(schema?: Record<string, unknown>): {
  name: string;
  required: boolean;
  type: string;
}[] {
  const props = schema?.properties;
  if (!props || typeof props !== "object") {
    return [];
  }
  const required = new Set<string>(
    Array.isArray(schema?.required) ? (schema.required as string[]) : [],
  );
  return Object.entries(props as Record<string, unknown>).map(([name, rawDef]) => {
    const type =
      rawDef &&
      typeof rawDef === "object" &&
      typeof (rawDef as { type?: unknown }).type === "string"
        ? (rawDef as { type: string }).type
        : "any";
    return { name, required: required.has(name), type };
  });
}
