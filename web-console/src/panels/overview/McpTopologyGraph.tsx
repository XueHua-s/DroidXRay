import type { JSX } from "preact";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  IconChevronDown,
  IconChevronRight,
  IconDatabase,
  IconFolder,
  IconKey,
  IconLayers,
  IconMaximize,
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
import { McpTopologyCanvas, type TopologyRightNode } from "./McpTopologyCanvas";
import {
  BUILTIN_TOOL_SET,
  computeTopologyLayout,
  nodeStatusTone,
  normalizeNodeStatus,
  PROBE_NODE_SPECS,
  TOPOLOGY_LABELS,
  type TopologyNodeStatus,
} from "./mcpTopologyData";

const ZOOM_PRESETS = [0.8, 1, 1.2] as const;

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
  const [scale, setScale] = useState<number>(1);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(860);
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
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => setViewportWidth(Math.max(320, Math.round(el.clientWidth)));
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

  const rightNodes = useMemo<TopologyRightNode[]>(() => {
    const items: TopologyRightNode[] = PROBE_NODE_SPECS.map((spec) => {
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

  const canvasWidth = Math.max(780, viewportWidth);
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

  const activeNodeTitle = selectedRightNode
    ? selectedRightNode.title
    : selectedNodeId === "client"
      ? labels.clientTitle
      : labels.kernelTitle;
  const activeNodeStatus = selectedRightNode?.status;
  const activeNodeStatusTone = selectedRightNode
    ? nodeStatusTone(selectedRightNode.status)
    : undefined;

  const handleFitZoom = () => {
    if (viewportWidth < canvasWidth) {
      setScale(Number(Math.max(0.75, Math.min(1, viewportWidth / canvasWidth)).toFixed(2)));
    } else {
      setScale(1);
    }
  };

  return (
    <section class="dm-card overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dm-border)] px-3.5 py-2.5">
        <div class="flex min-w-0 items-center gap-2">
          <IconSparkles size={14} class="text-[var(--dm-accent)]" />
          <h3 class="text-xs font-semibold dm-text">{labels.title}</h3>
          <span class="hidden text-[11px] dm-text-muted sm:inline">· {labels.subtitle}</span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <fieldset class="dm-segmented" aria-label="Topology zoom">
            {ZOOM_PRESETS.map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setScale(z)}
                class={`dm-tab px-1.5 py-0.5 font-mono-tabular text-[10px] ${
                  Math.abs(scale - z) < 0.01 ? "dm-tab-active" : ""
                }`}
              >
                {Math.round(z * 100)}%
              </button>
            ))}
            <button
              type="button"
              onClick={handleFitZoom}
              title="Fit topology to width"
              class="dm-tab px-1.5 py-0.5 font-mono-tabular text-[10px]"
            >
              <IconMaximize size={10} />
              Fit
            </button>
          </fieldset>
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
      <div
        ref={viewportRef}
        class="overflow-x-auto border-b border-[var(--dm-border)] bg-[var(--dm-subtle)]"
      >
        <McpTopologyCanvas
          canvasWidth={canvasWidth}
          scale={scale}
          layout={layout}
          overview={overview}
          labels={labels}
          rightNodes={rightNodes}
          selectedNodeId={selectedNodeId}
          hoveredNodeId={hoveredNodeId}
          reducedMotion={reducedMotion}
          onSelectNode={(id) => {
            setSelectedNodeId(id);
            setInspectorOpen(true);
          }}
          onHoverNode={setHoveredNodeId}
        />
      </div>

      {/* Collapsible Node Inspector Drawer Header */}
      <div
        class={`flex flex-wrap items-center justify-between gap-2 bg-[var(--dm-surface)] px-3.5 py-2 ${
          inspectorOpen ? "border-b border-[var(--dm-border)]" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => setInspectorOpen((v) => !v)}
          aria-expanded={inspectorOpen}
          class="flex min-w-0 flex-1 items-center gap-2 text-left transition hover:opacity-85 focus-visible:outline-none"
        >
          {inspectorOpen ? (
            <IconChevronDown size={13} class="shrink-0 dm-text-muted" />
          ) : (
            <IconChevronRight size={13} class="shrink-0 dm-text-muted" />
          )}
          <span class="dm-section-title">{labels.inspectorHeading}</span>
          <span class="dm-text-muted">/</span>
          <span class="truncate text-xs font-semibold dm-text">{activeNodeTitle}</span>
          {activeNodeStatus && activeNodeStatusTone && (
            <Badge tone={activeNodeStatusTone}>{activeNodeStatus}</Badge>
          )}
          {!inspectorOpen && (
            <Badge tone="neutral">
              {inspectedTools.length} {labels.toolsUnit}
            </Badge>
          )}
        </button>

        {selectedRightNode?.panelId && (
          <button
            type="button"
            onClick={() => onNavigatePanel(selectedRightNode.panelId as PanelId)}
            class="dm-btn shrink-0 px-2.5 py-1 text-[11px]"
          >
            {labels.jumpToPanel}
          </button>
        )}
      </div>

      {inspectorOpen && (
        <McpToolInspector
          rpc={rpc}
          labels={labels}
          nodeTitle={activeNodeTitle}
          nodeStatus={activeNodeStatus}
          nodeStatusTone={activeNodeStatusTone}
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
          hideHeader
        />
      )}
    </section>
  );
}
