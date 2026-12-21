import type { JSX } from "preact";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { AppOverview, PanelId } from "../../transport";
import {
  cubicBezierPath,
  nodeStatusDotVar,
  nodeStatusTone,
  type TopologyLayout,
  type TopologyNodeStatus,
} from "./mcpTopologyData";

export interface TopologyRightNode {
  id: string;
  title: string;
  status: TopologyNodeStatus;
  reason?: string;
  panelId?: PanelId;
  toolNames: readonly string[];
  icon: () => JSX.Element;
}

export function McpTopologyCanvas({
  canvasWidth,
  scale,
  layout,
  overview,
  rightNodes,
  selectedNodeId,
  hoveredNodeId,
  reducedMotion,
  onSelectNode,
  onHoverNode,
}: {
  canvasWidth: number;
  scale: number;
  layout: TopologyLayout;
  overview: AppOverview | null;
  rightNodes: TopologyRightNode[];
  selectedNodeId: string;
  hoveredNodeId: string | null;
  reducedMotion: boolean;
  onSelectNode: (id: string) => void;
  onHoverNode: (id: string | null) => void;
}) {
  const { t } = useI18n();
  const selectedRightNode = rightNodes.find((n) => n.id === selectedNodeId) ?? null;
  const highlightTarget = hoveredNodeId ?? selectedNodeId;
  const clientOnline = Boolean(overview);
  const activePort = overview?.server?.activePort ?? 18080;
  const isLan = Boolean(overview?.server?.allowLanAccess);
  const bindHost = isLan ? "0.0.0.0" : "127.0.0.1";
  const clientStatusText = clientOnline ? t("topbar.liveSse") : t("topbar.offline");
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

  const scaledW = Math.round(canvasWidth * scale);
  const scaledH = Math.round(layout.canvasHeight * scale);

  return (
    <div
      class="relative mx-auto"
      style={{
        width: `${scaledW}px`,
        height: `${scaledH}px`,
      }}
    >
      <div
        class="relative select-none"
        style={{
          width: `${canvasWidth}px`,
          height: `${layout.canvasHeight}px`,
          transform: scale === 1 ? undefined : `scale(${scale})`,
          transformOrigin: "top left",
          backgroundColor: "var(--dm-subtle)",
          backgroundImage: "radial-gradient(circle, var(--dm-border-strong) 1px, transparent 1px)",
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
          title={t("topology.clientTitle")}
          onClick={() => onSelectNode("client")}
          onMouseEnter={() => onHoverNode("client")}
          onMouseLeave={() => onHoverNode(null)}
          style={{
            left: `${layout.col1X}px`,
            top: `${layout.clientY}px`,
            width: `${layout.col1W}px`,
            height: `${layout.clientH}px`,
          }}
          class={`${nodeCardClass(selectedNodeId === "client")} flex flex-col justify-between p-3 shadow-[var(--dm-shadow-sm)]`}
        >
          <div class="flex items-center justify-between gap-1.5">
            <span class="truncate text-xs font-semibold dm-text" title={t("topology.clientTitle")}>
              {t("topology.clientTitle")}
            </span>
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
          <div class="flex items-center justify-between gap-1.5 text-[10px] dm-text-muted">
            <span class="truncate" title={clientStatusText}>
              {clientStatusText}
            </span>
            <span class="shrink-0 font-mono-tabular">JSON-RPC 2.0</span>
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
          title={t("topology.kernelTitle")}
          onClick={() => onSelectNode("kernel")}
          onMouseEnter={() => onHoverNode("kernel")}
          onMouseLeave={() => onHoverNode(null)}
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
              <span
                class="truncate text-xs font-semibold dm-text"
                title={t("topology.kernelTitle")}
              >
                {t("topology.kernelTitle")}
              </span>
            </div>
            <Badge tone={clientOnline ? "success" : "neutral"}>:{activePort}</Badge>
          </div>
          <div class="grid grid-cols-2 gap-1.5 font-mono-tabular text-[10px]">
            <div
              class="rounded border border-[var(--dm-border)] bg-[var(--dm-subtle)] px-2 py-1"
              title={`${bindHost}:${activePort}`}
            >
              <div class="truncate dm-text-muted">{t("overview.server")}</div>
              <div class="truncate font-medium dm-text">{bindHost}</div>
            </div>
            <div class="rounded border border-[var(--dm-border)] bg-[var(--dm-subtle)] px-2 py-1">
              <div class="truncate dm-text-muted">{t("topology.pidHeap")}</div>
              <div class="truncate font-medium dm-text">
                {overview?.process?.pid ?? "—"} · {heapPct}
              </div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <Badge tone="info">{t("topology.guard32kb")}</Badge>
            <Badge tone={isLan ? "warning" : "neutral"}>
              {isLan ? t("topology.lanAuth") : t("topology.loopbackOnly")}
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
              title={node.reason ? `${node.title} — ${node.reason}` : node.title}
              onClick={() => onSelectNode(node.id)}
              onMouseEnter={() => onHoverNode(node.id)}
              onMouseLeave={() => onHoverNode(null)}
              style={{
                left: `${layout.col3X}px`,
                top: `${top}px`,
                width: `${layout.col3W}px`,
                height: `${layout.rowHeight}px`,
              }}
              class={`${nodeCardClass(selectedNodeId === node.id)} flex items-center justify-between gap-2 px-3 shadow-[var(--dm-shadow-sm)]`}
            >
              <span class="flex min-w-0 items-center gap-2">
                <span class="shrink-0 dm-text-muted">{node.icon()}</span>
                <span class="truncate text-[11px] font-medium dm-text" title={node.title}>
                  {node.title}
                </span>
              </span>
              <Badge tone={nodeStatusTone(node.status)}>
                {node.toolNames.length} {t("topology.toolsUnit")}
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
  );
}
