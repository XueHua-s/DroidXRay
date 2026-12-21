import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import {
  IconChevronDown,
  IconChevronRight,
  IconLayers,
  IconRefresh,
  IconSearch,
} from "../../components/Icons";
import { Badge, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { DroidXRayRpcClient, UiDumpResponse, UiNode } from "../../transport";
import { flattenUiNodes, UiWireframeCanvas } from "./UiWireframeCanvas";

function nodeLabel(node: UiNode): string {
  if (node.role) {
    return node.role;
  }
  if (node.className) {
    const parts = node.className.split(".");
    return parts[parts.length - 1] ?? node.className;
  }
  return node.framework === "compose" ? "ComposeNode" : "View";
}

function matchesSearch(node: UiNode, query: string): boolean {
  if (!query) {
    return true;
  }
  const q = query.toLowerCase();
  return [
    node.text,
    node.testTag,
    node.resourceId,
    node.className,
    node.role,
    node.contentDescription,
  ]
    .filter((v): v is string => typeof v === "string" && v.length > 0)
    .some((v) => v.toLowerCase().includes(q));
}

function subtreeMatches(node: UiNode, query: string): boolean {
  if (matchesSearch(node, query)) {
    return true;
  }
  return (node.children ?? []).some((child) => subtreeMatches(child, query));
}

function UiTreeItem({
  node,
  nodeKey,
  depth,
  query,
  collapsed,
  selectedKey,
  hoveredKey,
  onToggle,
  onSelect,
  onHover,
}: {
  node: UiNode;
  nodeKey: string;
  depth: number;
  query: string;
  collapsed: Record<string, boolean>;
  selectedKey: string | null;
  hoveredKey: string | null;
  onToggle: (key: string) => void;
  onSelect: (key: string) => void;
  onHover: (key: string | null) => void;
}) {
  const { t } = useI18n();
  if (query && !subtreeMatches(node, query)) {
    return null;
  }
  const children = node.children ?? [];
  const hasChildren = children.length > 0;
  const isCollapsed = !!collapsed[nodeKey] && !query;
  const isSelected = nodeKey === selectedKey;
  const isHovered = nodeKey === hoveredKey;
  const isCompose = node.framework === "compose";

  return (
    <div>
      <div
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
        class={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono-tabular text-[11px] transition ${
          isSelected
            ? "border-[var(--dm-selected-border)] bg-[var(--dm-selected)] text-[var(--dm-accent-text)]"
            : isHovered
              ? "border-transparent bg-[var(--dm-hover)] dm-text"
              : "border-transparent dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
        }`}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggle(nodeKey)}
            aria-label={isCollapsed ? t("ui.expandNode") : t("ui.collapseNode")}
            class="rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
          >
            {isCollapsed ? <IconChevronRight size={11} /> : <IconChevronDown size={11} />}
          </button>
        ) : (
          <span class="w-4 shrink-0" />
        )}

        <button
          type="button"
          onClick={() => onSelect(nodeKey)}
          onMouseEnter={() => onHover(nodeKey)}
          onMouseLeave={() => onHover(null)}
          class="flex flex-1 items-center gap-1.5 min-w-0 py-0.5 text-left focus:outline-none"
        >
          <Badge tone={isCompose ? "info" : "success"}>{isCompose ? "compose" : "view"}</Badge>
          <span class="shrink-0 font-semibold dm-text">{nodeLabel(node)}</span>

          {node.testTag && <Badge tone="purple">#{node.testTag}</Badge>}
          {node.resourceId && <Badge tone="neutral">@id/{node.resourceId}</Badge>}
          {node.text && (
            <span class="truncate text-[var(--dm-success-text)]" title={node.text}>
              &ldquo;{node.text}&rdquo;
            </span>
          )}
        </button>
      </div>

      {hasChildren && !isCollapsed && (
        <div>
          {children.map((child, idx) => (
            <UiTreeItem
              key={`${nodeKey}.${idx}`}
              node={child}
              nodeKey={`${nodeKey}.${idx}`}
              depth={depth + 1}
              query={query}
              collapsed={collapsed}
              selectedKey={selectedKey}
              hoveredKey={hoveredKey}
              onToggle={onToggle}
              onSelect={onSelect}
              onHover={onHover}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function UiInspectorPanel({ rpc }: { rpc: DroidXRayRpcClient }) {
  const { t } = useI18n();
  const [onlyVisible, setOnlyVisible] = useState(true);
  const [includeComposeUnmerged, setIncludeComposeUnmerged] = useState(false);
  const [maxDepth, setMaxDepth] = useState(18);
  const [search, setSearch] = useState("");

  const [snapshot, setSnapshot] = useState<UiDumpResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const capture = useCallback(async () => {
    setLoading(true);
    try {
      const res = await rpc.callTool<UiDumpResponse>("ui_dump_hierarchy", {
        maxDepth,
        onlyVisible,
        includeComposeUnmerged,
      });
      setSnapshot(res);
      setSelectedKey(res.roots.length > 0 ? "0" : null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("ui.captureFailed"));
    } finally {
      setLoading(false);
    }
  }, [rpc, maxDepth, onlyVisible, includeComposeUnmerged, t]);

  useEffect(() => {
    void capture();
  }, [capture]);

  const flatNodes = useMemo(
    () => (snapshot ? flattenUiNodes(snapshot.roots ?? []) : []),
    [snapshot],
  );

  const selectedNode = useMemo(
    () => flatNodes.find((n) => n.key === selectedKey)?.node ?? null,
    [flatNodes, selectedKey],
  );

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-bg)]">
      {/* Controls Bar */}
      <div class="dm-toolbar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void capture()}
            class="dm-btn-primary px-3 py-1 text-xs"
          >
            <IconRefresh size={12} class={loading ? "animate-spin" : ""} />
            <span>{t("ui.captureSnapshot")}</span>
          </button>

          <label class="dm-chip cursor-pointer px-2 py-1 text-[11px]">
            <input
              type="checkbox"
              checked={onlyVisible}
              onChange={(e) => setOnlyVisible((e.currentTarget as HTMLInputElement).checked)}
              class="accent-[var(--dm-accent)]"
            />
            <span>{t("ui.onlyVisible")}</span>
          </label>

          <label class="dm-chip cursor-pointer px-2 py-1 text-[11px]">
            <input
              type="checkbox"
              checked={includeComposeUnmerged}
              onChange={(e) =>
                setIncludeComposeUnmerged((e.currentTarget as HTMLInputElement).checked)
              }
              class="accent-[var(--dm-accent)]"
            />
            <span>{t("ui.composeUnmerged")}</span>
          </label>

          <label class="inline-flex items-center gap-1.5 text-[11px] dm-text-secondary">
            <span>{t("ui.maxDepth")}</span>
            <input
              type="number"
              min={1}
              max={40}
              value={maxDepth}
              onInput={(e) =>
                setMaxDepth(
                  Math.max(
                    1,
                    Math.min(40, Number((e.currentTarget as HTMLInputElement).value) || 18),
                  ),
                )
              }
              class="dm-input w-14 px-1.5 py-0.5 font-mono-tabular text-xs"
            />
          </label>
        </div>

        <div class="relative">
          <IconSearch size={12} class="pointer-events-none absolute left-2.5 top-2 dm-text-muted" />
          <input
            type="text"
            value={search}
            onInput={(e) => setSearch((e.currentTarget as HTMLInputElement).value)}
            placeholder={t("ui.searchPlaceholder")}
            class="dm-input w-60 py-1 pl-7 pr-2 font-mono-tabular text-xs"
          />
        </div>
      </div>

      {/* Snapshot Summary Strip */}
      {snapshot && (
        <div class="dm-subbar flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-1.5 font-mono-tabular text-[11px]">
          <div class="flex items-center gap-2 min-w-0">
            <IconLayers size={12} class="shrink-0 text-[var(--dm-info-dot)]" />
            <span class="truncate font-medium dm-text">
              {snapshot.foregroundActivity ?? t("ui.noForegroundActivity")}
            </span>
            {snapshot.composeDetected && <Badge tone="info">{t("ui.composeDetected")}</Badge>}
          </div>
          <div class="flex items-center gap-3 shrink-0">
            <span>{t("ui.nodesCount", { count: snapshot.totalNodes })}</span>
            <span class="font-medium text-[var(--dm-success-text)]">
              {t("ui.captureMs", { ms: snapshot.captureDurationMs })}
            </span>
          </div>
        </div>
      )}

      {error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {/* Main Split: Tree + Wireframe + Node Inspector */}
      {!snapshot || snapshot.roots.length === 0 ? (
        <div class="p-6">
          <EmptyState title={t("ui.emptyTitle")} description={t("ui.emptyDesc")} />
        </div>
      ) : (
        <div class="grid flex-1 overflow-hidden lg:grid-cols-12">
          {/* Interactive Tree */}
          <div class="overflow-auto border-r dm-border bg-[var(--dm-surface)] p-2 space-y-0.5 lg:col-span-5">
            {snapshot.roots.map((root, idx) => (
              <UiTreeItem
                key={String(idx)}
                node={root}
                nodeKey={String(idx)}
                depth={0}
                query={search.trim()}
                collapsed={collapsed}
                selectedKey={selectedKey}
                hoveredKey={hoveredKey}
                onToggle={(k) => setCollapsed((prev) => ({ ...prev, [k]: !prev[k] }))}
                onSelect={setSelectedKey}
                onHover={setHoveredKey}
              />
            ))}
          </div>

          {/* Wireframe Bounds Canvas */}
          <div class="overflow-hidden border-r dm-border lg:col-span-4">
            <UiWireframeCanvas
              flatNodes={flatNodes}
              selectedKey={selectedKey}
              hoveredKey={hoveredKey}
              onSelect={setSelectedKey}
              onHover={setHoveredKey}
            />
          </div>

          {/* Node Property Inspector */}
          <div class="dm-sidebar-pane overflow-y-auto p-3 lg:col-span-3">
            <h3 class="dm-section-title mb-2.5 border-b dm-border pb-1.5">
              {t("ui.nodeProperties")}
            </h3>
            {!selectedNode ? (
              <div class="text-xs dm-text-muted">{t("ui.selectNodeHint")}</div>
            ) : (
              <dl class="space-y-2.5 font-mono-tabular text-[11px]">
                <div>
                  <dt class="text-[10px] font-medium dm-text-muted">{t("ui.frameworkType")}</dt>
                  <dd class="mt-0.5 flex items-center gap-1.5 dm-text">
                    <Badge tone={selectedNode.framework === "compose" ? "info" : "success"}>
                      {selectedNode.framework}
                    </Badge>
                    <span class="break-all font-medium">
                      {selectedNode.role || selectedNode.className || "—"}
                    </span>
                  </dd>
                </div>
                {selectedNode.testTag && (
                  <div>
                    <dt class="text-[10px] font-medium dm-text-muted">testTag</dt>
                    <dd class="mt-0.5 break-all text-[var(--dm-purple-text)]">
                      {selectedNode.testTag}
                    </dd>
                  </div>
                )}
                {selectedNode.resourceId && (
                  <div>
                    <dt class="text-[10px] font-medium dm-text-muted">resourceId</dt>
                    <dd class="mt-0.5 break-all text-[var(--dm-info-text)]">
                      {selectedNode.resourceId}
                    </dd>
                  </div>
                )}
                {selectedNode.text && (
                  <div>
                    <dt class="text-[10px] font-medium dm-text-muted">text</dt>
                    <dd class="dm-code mt-0.5 p-1.5 break-all text-[var(--dm-success-text)]">
                      {selectedNode.text}
                    </dd>
                  </div>
                )}
                {selectedNode.contentDescription && (
                  <div>
                    <dt class="text-[10px] font-medium dm-text-muted">contentDescription</dt>
                    <dd class="mt-0.5 break-all dm-text">{selectedNode.contentDescription}</dd>
                  </div>
                )}
                <div>
                  <dt class="text-[10px] font-medium dm-text-muted">{t("ui.screenBounds")}</dt>
                  <dd class="mt-0.5 dm-text">
                    {selectedNode.bounds ? `[${selectedNode.bounds.join(", ")}]` : "—"}
                    {selectedNode.bounds && (
                      <span class="ml-1.5 dm-text-muted">
                        ({selectedNode.bounds[2] - selectedNode.bounds[0]}×
                        {selectedNode.bounds[3] - selectedNode.bounds[1]})
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt class="text-[10px] font-medium dm-text-muted">{t("ui.stateFlags")}</dt>
                  <dd class="mt-1 flex flex-wrap gap-1">
                    {selectedNode.visible && <Badge tone="success">{t("ui.flagVisible")}</Badge>}
                    {selectedNode.clickable && <Badge tone="info">{t("ui.flagClickable")}</Badge>}
                    {selectedNode.enabled !== false && (
                      <Badge tone="neutral">{t("ui.flagEnabled")}</Badge>
                    )}
                    {selectedNode.selected && <Badge tone="warning">{t("ui.flagSelected")}</Badge>}
                    {selectedNode.focused && <Badge tone="purple">{t("ui.flagFocused")}</Badge>}
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
