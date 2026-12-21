import type { JSX } from "preact";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  IconDatabase,
  IconFolder,
  IconKey,
  IconLayers,
  IconNetwork,
  IconRefresh,
  IconSparkles,
  IconTerminal,
  IconZap,
} from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { AppOverview, DroidXRayRpcClient, McpToolDescriptor, PanelId } from "../../transport";
import { McpToolInspector } from "./McpToolInspector";
import {
  BUILTIN_TOOL_SET,
  computeTopologyLayout,
  cubicBezierPath,
  nodeStatusDotVar,
  nodeStatusTone,
  normalizeNodeStatus,
  PROBE_NODE_SPECS,
  TOPOLOGY_LABELS,
  type TopologyNodeStatus,
} from "./mcpTopologyData";

interface RightNodeItem {
  id: string;
  title: string;
  status: TopologyNodeStatus;
  reason?: string;
  panelId?: PanelId;
  toolNames: readonly string[];
  icon: () => JSX.Element;
}

function probeIcon(id: string): () => JSX.Element {
  switch (id) {
    case "overview_logcat":
      return () => <IconTerminal size={13} />;
    case "network":
      return () => <IconNetwork size={13} />;
    case "sqlite":
      return () => <IconDatabase size={13} />;
    case "kv":
      return () => <IconKey size={13} />;
    case "files":
      return () => <IconFolder size={13} />;
    case "ui_tree":
      return () => <IconLayers size={13} />;
    default:
      return () => <IconZap size={13} />;
  }
}

export function McpTopologyGraph({
  rpc,
  overview,
  onNavigatePanel,
}: {
  rpc: DroidXRayRpcClient;
  overview: AppOverview | null;
  onNavigatePanel: (panel: PanelId) => void;
}) {
  const { locale, t } = useI18n();
  const labels = TOPOLOGY_LABELS[locale] ?? TOPOLOGY_LABELS.en;

  const [tools, setTools] = useState<McpToolDescriptor[]>([]);
  const [loadingTools, setLoadingTools] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("kernel");
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(860);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => setCanvasWidth(Math.max(760, Math.round(el.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const loadTools = useCallback(async () => {
    setLoadingTools(true);
    try {
      const res = await rpc.listTools();
      setTools(res.tools ?? []);
    } catch {
      // Offline mode degrades gracefully to built-in tool metadata.
    } finally {
      setLoadingTools(false);
    }
  }, [rpc]);

  useEffect(() => {
    void loadTools();
  }, [loadTools]);

  const toolMap = useMemo(() => {
    const map = new Map<string, McpToolDescriptor>();
    for (const item of tools) map.set(item.name, item);
    return map;
  }, [tools]);

  const customTools = useMemo(
    () => tools.filter((item) => !BUILTIN_TOOL_SET.has(item.name)),
    [tools],
  );

  const rightNodes = useMemo<RightNodeItem[]>(() => {
    const items: RightNodeItem[] = PROBE_NODE_SPECS.map((spec) => {
      const entry = overview?.probes?.[spec.probeKey];
      const status: TopologyNodeStatus = entry
        ? normalizeNodeStatus(entry.status)
        : overview
          ? "UNAVAILABLE"
          : "AVAILABLE";
      return {
        id: spec.id,
        title: t(spec.labelKey),
        status,
        reason: entry?.reason,
        panelId: spec.panelId,
        toolNames: spec.toolNames,
        icon: probeIcon(spec.id),
      };
    });

    if (customTools.length > 0) {
      items.push({
        id: "custom_tools",
        title: t("customTools.title"),
        status: "ACTIVE",
        toolNames: customTools.map((c) => c.name),
        icon: () => <IconZap size={13} />,
      });
    }
    return items;
  }, [overview, customTools, t]);

  const layout = computeTopologyLayout(canvasWidth, rightNodes.length);
  const activeProbeCount = rightNodes.filter(
    (n) => n.id !== "custom_tools" && n.status === "ACTIVE",
  ).length;
  const totalToolCount = tools.length > 0 ? tools.length : BUILTIN_TOOL_SET.size;
  const selectedRightNode = rightNodes.find((n) => n.id === selectedNodeId) ?? null;

  const inspectedTools = useMemo<McpToolDescriptor[]>(() => {
    const names =
      selectedRightNode?.toolNames ??
      (tools.length > 0 ? tools.map((item) => item.name) : Array.from(BUILTIN_TOOL_SET));
    return names.map((name) => toolMap.get(name) ?? { name });
  }, [selectedRightNode, tools, toolMap]);

  const highlightTarget = hoveredNodeId ?? selectedNodeId;
  const clientOnline = Boolean(overview);
  const activePort = overview?.server?.activePort ?? 18080;
  const isLan = Boolean(overview?.server?.allowLanAccess);
  const heapPct = overview?.memory ? `${overview.memory.usedPercent.toFixed(0)}%` : "—";
  const clientWirePath = cubicBezierPath(
    layout.clientPortX,
    layout.clientPortY,
    layout.kernelInX,
    layout.kernelMidY,
  );
  const clientWireHighlighted =
    highlightTarget === "client" || highlightTarget === "kernel" || Boolean(selectedRightNode);

  const nodeCardClass = (selected: boolean, strongBorder = false) =>
    `absolute text-left rounded-lg border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dm-accent)] ${
      selected
        ? "border-[var(--dm-accent)] bg-[var(--dm-surface)] ring-2 ring-[var(--dm-accent-soft)]"
        : strongBorder
          ? "border-[var(--dm-border-strong)] bg-[var(--dm-surface)] hover:border-[var(--dm-accent)]"
          : "border-[var(--dm-border)] bg-[var(--dm-surface)] hover:border-[var(--dm-border-strong)]"
    }`;

  return (
    <section class="dm-card overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dm-border)] px-3.5 py-2.5">
        <div class="flex min-w-0 items-center gap-2">
          <IconSparkles size={14} class="text-[var(--dm-accent)]" />
          <h3 class="text-xs font-semibold dm-text">{labels.title}</h3>
          <span class="hidden text-[11px] dm-text-muted sm:inline">· {labels.subtitle}</span>
        </div>

        <div class="flex items-center gap-2">
          <Badge tone="info">
            {totalToolCount} {labels.toolsUnit}
          </Badge>
          <Badge tone={activeProbeCount > 0 ? "success" : "neutral"}>
            {t("overview.probesActive", { active: activeProbeCount, total: 6 })}
          </Badge>
          <button
            type="button"
            onClick={() => void loadTools()}
            class="dm-btn px-2 py-1 text-[11px]"
          >
            <IconRefresh size={11} class={loadingTools ? "animate-spin" : ""} />
            {t("common.reload")}
          </button>
        </div>
      </div>

      {/* Dot-Grid Interactive Node-Graph Canvas */}
      <div class="overflow-x-auto border-b border-[var(--dm-border)]">
        <div
          ref={canvasRef}
          class="relative w-full min-w-[760px] select-none"
          style={{
            height: `${layout.canvasHeight}px`,
            backgroundColor: "var(--dm-subtle)",
            backgroundImage:
              "radial-gradient(circle, var(--dm-border-strong) 1px, transparent 1px)",
            backgroundSize: "16px 16px",
          }}
        >
          <svg
            width={canvasWidth}
            height={layout.canvasHeight}
            viewBox={`0 0 ${canvasWidth} ${layout.canvasHeight}`}
            class="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <path
              d={clientWirePath}
              fill="none"
              stroke={
                clientOnline
                  ? clientWireHighlighted
                    ? "var(--dm-accent)"
                    : "var(--dm-success-dot)"
                  : "var(--dm-border-strong)"
              }
              stroke-width={clientWireHighlighted ? 2.25 : 1.6}
              stroke-dasharray={clientOnline ? undefined : "5 4"}
              opacity={clientOnline ? 0.9 : 0.65}
            />
            {clientOnline && !reducedMotion && (
              <path
                d={clientWirePath}
                pathLength={160}
                fill="none"
                stroke="var(--dm-accent)"
                stroke-width={5}
                stroke-linecap="round"
                stroke-dasharray="1 160"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="160"
                  to="0"
                  dur="2.4s"
                  repeatCount="indefinite"
                />
              </path>
            )}

            {rightNodes.map((node, idx) => {
              const targetY =
                layout.padY + idx * (layout.rowHeight + layout.rowGap) + layout.rowHeight / 2;
              const wirePath = cubicBezierPath(
                layout.kernelOutX,
                layout.kernelMidY,
                layout.col3X,
                targetY,
              );
              const isHighlighted = highlightTarget === node.id || highlightTarget === "kernel";
              const isActive = node.status === "ACTIVE";
              const isUnavailable = node.status === "UNAVAILABLE";
              const strokeColor = isUnavailable
                ? "var(--dm-border-strong)"
                : isHighlighted
                  ? "var(--dm-accent)"
                  : isActive
                    ? "var(--dm-success-dot)"
                    : "var(--dm-warning-dot)";

              return (
                <g key={node.id}>
                  <path
                    d={wirePath}
                    fill="none"
                    stroke={strokeColor}
                    stroke-width={isHighlighted ? 2.25 : 1.5}
                    stroke-dasharray={isUnavailable ? "4 4" : undefined}
                    opacity={isUnavailable ? 0.65 : isHighlighted ? 0.95 : 0.72}
                  />
                  {isActive && !reducedMotion && (
                    <path
                      d={wirePath}
                      pathLength={160}
                      fill="none"
                      stroke={isHighlighted ? "var(--dm-accent)" : "var(--dm-success-dot)"}
                      stroke-width={isHighlighted ? 5.2 : 4}
                      stroke-linecap="round"
                      stroke-dasharray="1 160"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        from="160"
                        to="0"
                        dur={isHighlighted ? "1.9s" : "3s"}
                        begin={`${(idx * 0.35).toFixed(2)}s`}
                        repeatCount="indefinite"
                      />
                    </path>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Column 1: Client Node */}
          <button
            type="button"
            onClick={() => setSelectedNodeId("client")}
            onMouseEnter={() => setHoveredNodeId("client")}
            onMouseLeave={() => setHoveredNodeId(null)}
            style={{
              left: `${layout.col1X}px`,
              top: `${layout.clientY}px`,
              width: `${layout.col1W}px`,
              height: `${layout.clientH}px`,
            }}
            class={`${nodeCardClass(selectedNodeId === "client")} flex flex-col justify-between p-3 shadow-[var(--dm-shadow-sm)]`}
          >
            <div class="flex items-center justify-between gap-1.5">
              <span class="truncate text-xs font-semibold dm-text">{labels.clientTitle}</span>
              <span
                class="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor: clientOnline ? "var(--dm-success-dot)" : "var(--dm-neutral-dot)",
                }}
              />
            </div>
            <div class="space-y-1 font-mono-tabular text-[10px]">
              <div class="truncate rounded border border-[var(--dm-border)] bg-[var(--dm-subtle)] px-2 py-0.5 dm-text-secondary">
                POST/GET /mcp
              </div>
              <div class="truncate rounded border border-[var(--dm-border)] bg-[var(--dm-subtle)] px-2 py-0.5 dm-text-secondary">
                SSE /api/v1/events
              </div>
            </div>
            <div class="flex items-center justify-between text-[10px] dm-text-muted">
              <span>{clientOnline ? t("topbar.liveSse") : t("topbar.offline")}</span>
              <span class="font-mono-tabular">JSON-RPC 2.0</span>
            </div>
            <span
              class="absolute -right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-[var(--dm-surface)]"
              style={{
                backgroundColor: clientOnline ? "var(--dm-accent)" : "var(--dm-neutral-dot)",
              }}
            />
          </button>

          {/* Column 2: Kernel Hub Node */}
          <button
            type="button"
            onClick={() => setSelectedNodeId("kernel")}
            onMouseEnter={() => setHoveredNodeId("kernel")}
            onMouseLeave={() => setHoveredNodeId(null)}
            style={{
              left: `${layout.col2X}px`,
              top: `${layout.kernelY}px`,
              width: `${layout.col2W}px`,
              height: `${layout.kernelH}px`,
            }}
            class={`${nodeCardClass(selectedNodeId === "kernel", true)} flex flex-col justify-between p-3.5 shadow-[var(--dm-shadow-md)]`}
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <span class="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--dm-primary-bg)] font-mono-tabular text-[9px] font-bold text-[var(--dm-primary-text)]">
                  DX
                </span>
                <span class="truncate text-xs font-semibold dm-text">{labels.kernelTitle}</span>
              </div>
              <Badge tone={clientOnline ? "success" : "neutral"}>:{activePort}</Badge>
            </div>
            <div class="grid grid-cols-2 gap-1.5 font-mono-tabular text-[10px]">
              <div class="rounded border border-[var(--dm-border)] bg-[var(--dm-subtle)] px-2 py-1">
                <div class="dm-text-muted">{t("overview.server")}</div>
                <div class="truncate font-medium dm-text">
                  {isLan ? "0.0.0.0" : "127.0.0.1"}:{activePort}
                </div>
              </div>
              <div class="rounded border border-[var(--dm-border)] bg-[var(--dm-subtle)] px-2 py-1">
                <div class="dm-text-muted">PID · Heap</div>
                <div class="truncate font-medium dm-text">
                  {overview?.process?.pid ?? "—"} · {heapPct}
                </div>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1">
              <Badge tone="info">{labels.guard32kb}</Badge>
              <Badge tone={isLan ? "warning" : "neutral"}>
                {isLan ? labels.lanAuth : labels.loopbackOnly}
              </Badge>
            </div>
            <span
              class="absolute -left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-[var(--dm-surface)]"
              style={{ backgroundColor: "var(--dm-accent)" }}
            />
            <span
              class="absolute -right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-[var(--dm-surface)]"
              style={{ backgroundColor: "var(--dm-success-dot)" }}
            />
          </button>

          {/* Column 3: Probe Nodes + Optional Custom Tools Node */}
          {rightNodes.map((node, idx) => {
            const top = layout.padY + idx * (layout.rowHeight + layout.rowGap);
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedNodeId(node.id)}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                style={{
                  left: `${layout.col3X}px`,
                  top: `${top}px`,
                  width: `${layout.col3W}px`,
                  height: `${layout.rowHeight}px`,
                }}
                class={`${nodeCardClass(selectedNodeId === node.id)} flex items-center justify-between gap-2 px-3 shadow-[var(--dm-shadow-sm)]`}
              >
                <span class="flex min-w-0 items-center gap-2">
                  <span class="dm-text-muted">{node.icon()}</span>
                  <span class="truncate text-[11px] font-medium dm-text">{node.title}</span>
                </span>
                <Badge tone={nodeStatusTone(node.status)}>
                  {node.toolNames.length} {labels.toolsUnit}
                </Badge>
                <span
                  class="absolute -left-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-[var(--dm-surface)]"
                  style={{ backgroundColor: nodeStatusDotVar(node.status) }}
                />
              </button>
            );
          })}
        </div>
      </div>

      <McpToolInspector
        rpc={rpc}
        labels={labels}
        nodeTitle={
          selectedRightNode
            ? selectedRightNode.title
            : selectedNodeId === "client"
              ? labels.clientTitle
              : labels.kernelTitle
        }
        nodeStatus={selectedRightNode?.status}
        nodeStatusTone={selectedRightNode ? nodeStatusTone(selectedRightNode.status) : undefined}
        nodeDescription={
          selectedRightNode
            ? (selectedRightNode.reason ?? labels.selectToolHint)
            : selectedNodeId === "client"
              ? labels.clientDesc
              : labels.kernelDesc
        }
        jumpPanelId={selectedRightNode?.panelId}
        tools={inspectedTools}
        onNavigatePanel={onNavigatePanel}
      />
    </section>
  );
}
