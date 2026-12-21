import type { BadgeTone } from "../../components/ShellPrimitives";
import type { LocaleId, TranslationKey } from "../../i18n";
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
  const padX = 20;
  const padY = 18;
  const rowHeight = 46;
  const rowGap = 10;
  const canvasHeight = Math.max(360, padY * 2 + rightCount * rowHeight + (rightCount - 1) * rowGap);

  const colGap = Math.max(46, Math.round((canvasWidth - padX * 2) * 0.085));
  const col1W = Math.round((canvasWidth - padX * 2 - colGap * 2) * 0.28);
  const col2W = Math.round((canvasWidth - padX * 2 - colGap * 2) * 0.34);
  const col3W = canvasWidth - padX * 2 - colGap * 2 - col1W - col2W;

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

export interface TopologyLabels {
  title: string;
  subtitle: string;
  clientTitle: string;
  kernelTitle: string;
  guard32kb: string;
  loopbackOnly: string;
  lanAuth: string;
  toolsUnit: string;
  jumpToPanel: string;
  testInvoke: string;
  readOnly: string;
  mutating: string;
  selectToolHint: string;
  inspectorHeading: string;
  clientDesc: string;
  kernelDesc: string;
  schemaParams: string;
  noParams: string;
}

export const TOPOLOGY_LABELS: Record<LocaleId, TopologyLabels> = {
  en: {
    title: "MCP Live Topology",
    subtitle: "Interactive node-flow & live tool playground",
    clientTitle: "AI Agents & Web Inspector",
    kernelTitle: "DroidXRay Micro-Kernel",
    guard32kb: "32 KB Guard",
    loopbackOnly: "Loopback",
    lanAuth: "LAN Auth",
    toolsUnit: "tools",
    jumpToPanel: "Jump to Panel →",
    testInvoke: "Test Invoke",
    readOnly: "READ",
    mutating: "WRITE",
    selectToolHint: "Select an MCP tool to inspect its JSON schema and run a live invocation.",
    inspectorHeading: "Node Inspector",
    clientDesc: "Streamable HTTP (/mcp) & live SSE (/api/v1/events) clients bound to this runtime.",
    kernelDesc: "Embedded zero-dependency HTTP/SSE micro-kernel with 32 KB context guard.",
    schemaParams: "Parameters",
    noParams: "No parameters required",
  },
  "zh-CN": {
    title: "MCP 实时拓扑图",
    subtitle: "交互式节点连线与工具调试演练场",
    clientTitle: "AI 助手与 Web 调试台",
    kernelTitle: "DroidXRay 微内核",
    guard32kb: "32 KB 护栏",
    loopbackOnly: "仅回环",
    lanAuth: "局域网鉴权",
    toolsUnit: "工具",
    jumpToPanel: "跳转面板 →",
    testInvoke: "测试调用",
    readOnly: "只读",
    mutating: "写入",
    selectToolHint: "点击任意 MCP 工具查看参数 Schema 并直接发起实时测试调用。",
    inspectorHeading: "节点检视器",
    clientDesc: "通过 Streamable HTTP (/mcp) 与 SSE (/api/v1/events) 接入当前进程。",
    kernelDesc: "零第三方依赖的嵌入式 HTTP/SSE 微内核，内置 32 KB 上下文截断护栏。",
    schemaParams: "参数定义",
    noParams: "无需参数",
  },
  "zh-TW": {
    title: "MCP 即時拓樸圖",
    subtitle: "互動式節點連線與工具除錯演練場",
    clientTitle: "AI 助手與 Web 除錯台",
    kernelTitle: "DroidXRay 微核心",
    guard32kb: "32 KB 護欄",
    loopbackOnly: "僅本機回環",
    lanAuth: "區域網路驗證",
    toolsUnit: "工具",
    jumpToPanel: "前往面板 →",
    testInvoke: "測試呼叫",
    readOnly: "唯讀",
    mutating: "寫入",
    selectToolHint: "點選任一 MCP 工具檢視參數 Schema 並直接執行即時測試呼叫。",
    inspectorHeading: "節點檢視器",
    clientDesc: "透過 Streamable HTTP (/mcp) 與 SSE (/api/v1/events) 連線至此處理程序。",
    kernelDesc: "零第三方相依的嵌入式 HTTP/SSE 微核心，內建 32 KB 輸出截斷護欄。",
    schemaParams: "參數定義",
    noParams: "無須參數",
  },
  ja: {
    title: "MCP ライブトポロジー",
    subtitle: "インタラクティブノード図とツール実行プレイグラウンド",
    clientTitle: "AI エージェント & Web Inspector",
    kernelTitle: "DroidXRay マイクロカーネル",
    guard32kb: "32 KB ガード",
    loopbackOnly: "ループバック",
    lanAuth: "LAN 認証",
    toolsUnit: "ツール",
    jumpToPanel: "パネルへ移動 →",
    testInvoke: "テスト実行",
    readOnly: "読取",
    mutating: "書込",
    selectToolHint: "MCP ツールを選択してスキーマを確認し、ライブ実行をテストします。",
    inspectorHeading: "ノードインスペクター",
    clientDesc: "Streamable HTTP (/mcp) と SSE (/api/v1/events) 経由で接続します。",
    kernelDesc: "32 KB 出力ガードを備えたゼロ依存の組込み HTTP/SSE マイクロカーネル。",
    schemaParams: "パラメータ",
    noParams: "パラメータ不要",
  },
  ko: {
    title: "MCP 실시간 토폴로지",
    subtitle: "인터랙티브 노드 그래프 및 도구 테스트 플레이그라운드",
    clientTitle: "AI 에이전트 & Web Inspector",
    kernelTitle: "DroidXRay 마이크로커널",
    guard32kb: "32 KB 가드",
    loopbackOnly: "루프백",
    lanAuth: "LAN 인증",
    toolsUnit: "도구",
    jumpToPanel: "패널로 이동 →",
    testInvoke: "테스트 호출",
    readOnly: "읽기",
    mutating: "쓰기",
    selectToolHint: "MCP 도구를 선택해 스키마를 확인하고 실시간으로 테스트 호출하세요.",
    inspectorHeading: "노드 인스펙터",
    clientDesc: "Streamable HTTP (/mcp) 및 실시간 SSE (/api/v1/events) 클라이언트 연결.",
    kernelDesc: "32 KB 출력 가드가 내장된 무의존성 HTTP/SSE 마이크로커널.",
    schemaParams: "매개변수",
    noParams: "필수 매개변수 없음",
  },
  es: {
    title: "Topología MCP en vivo",
    subtitle: "Flujo interactivo de nodos y laboratorio de herramientas",
    clientTitle: "Agentes IA y Web Inspector",
    kernelTitle: "Micro-Kernel DroidXRay",
    guard32kb: "Límite 32 KB",
    loopbackOnly: "Loopback",
    lanAuth: "Auth LAN",
    toolsUnit: "tools",
    jumpToPanel: "Ir al panel →",
    testInvoke: "Probar llamada",
    readOnly: "LECTURA",
    mutating: "ESCRITURA",
    selectToolHint: "Selecciona una herramienta MCP para ver su esquema y ejecutar una prueba.",
    inspectorHeading: "Inspector de nodo",
    clientDesc: "Clientes Streamable HTTP (/mcp) y SSE (/api/v1/events) conectados al proceso.",
    kernelDesc: "Micro-kernel HTTP/SSE sin dependencias con guardia de salida de 32 KB.",
    schemaParams: "Parámetros",
    noParams: "Sin parámetros requeridos",
  },
  fr: {
    title: "Topologie MCP en direct",
    subtitle: "Graphe interactif de nœuds et bac à sable d'outils",
    clientTitle: "Agents IA & Web Inspector",
    kernelTitle: "Micro-noyau DroidXRay",
    guard32kb: "Garde 32 Ko",
    loopbackOnly: "Boucle locale",
    lanAuth: "Auth LAN",
    toolsUnit: "outils",
    jumpToPanel: "Ouvrir le panneau →",
    testInvoke: "Tester l'appel",
    readOnly: "LECTURE",
    mutating: "ÉCRITURE",
    selectToolHint: "Sélectionnez un outil MCP pour inspecter son schéma et lancer un test.",
    inspectorHeading: "Inspecteur de nœud",
    clientDesc: "Clients Streamable HTTP (/mcp) et SSE (/api/v1/events) reliés au runtime.",
    kernelDesc: "Micro-noyau HTTP/SSE sans dépendance avec garde-fou de 32 Ko.",
    schemaParams: "Paramètres",
    noParams: "Aucun paramètre requis",
  },
  de: {
    title: "MCP-Live-Topologie",
    subtitle: "Interaktiver Knotengraph & Tool-Playground",
    clientTitle: "KI-Agenten & Web Inspector",
    kernelTitle: "DroidXRay Mikrokernel",
    guard32kb: "32-KB-Schutz",
    loopbackOnly: "Loopback",
    lanAuth: "LAN-Auth",
    toolsUnit: "Tools",
    jumpToPanel: "Zum Panel →",
    testInvoke: "Testaufruf",
    readOnly: "LESEN",
    mutating: "SCHREIBEN",
    selectToolHint: "Wählen Sie ein MCP-Tool aus, um das Schema zu prüfen und es live zu testen.",
    inspectorHeading: "Knoten-Inspektor",
    clientDesc: "Streamable HTTP (/mcp) & SSE (/api/v1/events) Clients mit dieser Runtime.",
    kernelDesc: "Abhängigkeitsfreier HTTP/SSE-Mikrokernel mit 32-KB-Ausgabeschutz.",
    schemaParams: "Parameter",
    noParams: "Keine Parameter erforderlich",
  },
};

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
    toolNames: ["ui_dump_hierarchy"],
  },
];

export const BUILTIN_TOOL_SET = new Set<string>(PROBE_NODE_SPECS.flatMap((spec) => spec.toolNames));

export const MUTATING_TOOL_SET = new Set<string>([
  "network_upsert_mock_rule",
  "network_remove_mock_rules",
  "db_execute_mutation",
  "kv_mutate_entry",
  "fs_write_or_delete",
]);

export function buildSchemaDefaultArgs(schema?: Record<string, unknown>): string {
  const props = schema?.properties;
  if (!props || typeof props !== "object") {
    return "{}";
  }
  const required = new Set<string>(
    Array.isArray(schema?.required) ? (schema.required as string[]) : [],
  );
  const template: Record<string, unknown> = {};
  for (const [key, rawDef] of Object.entries(props as Record<string, unknown>)) {
    if (!required.has(key) && Object.keys(props).length > 3) {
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
