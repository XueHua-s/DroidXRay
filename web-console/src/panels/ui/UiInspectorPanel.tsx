import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import {
  IconChevronDown,
  IconChevronRight,
  IconLayers,
  IconRefresh,
  IconSearch,
} from "../../components/Icons";
import { Badge, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import type { DroidMcpRpcClient, UiDumpResponse, UiNode } from "../../transport";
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
        class={`flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-tabular text-[11px] transition ${
          isSelected
            ? "bg-amber-500/20 text-amber-100"
            : isHovered
              ? "bg-[#1b2434] text-zinc-100"
              : "text-zinc-300 hover:bg-[#131924]"
        }`}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggle(nodeKey)}
            aria-label={isCollapsed ? "Expand node" : "Collapse node"}
            class="rounded p-0.5 text-zinc-500 hover:text-zinc-200"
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
          <Badge tone={isCompose ? "cyan" : "emerald"}>{isCompose ? "compose" : "view"}</Badge>
          <span class="font-semibold text-zinc-100 shrink-0">{nodeLabel(node)}</span>

          {node.testTag && <Badge tone="violet">#{node.testTag}</Badge>}
          {node.resourceId && <Badge tone="zinc">@id/{node.resourceId}</Badge>}
          {node.text && (
            <span class="truncate text-emerald-300/90" title={node.text}>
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

export function UiInspectorPanel({ rpc }: { rpc: DroidMcpRpcClient }) {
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
      setError(err instanceof Error ? err.message : "Failed to capture UI hierarchy");
    } finally {
      setLoading(false);
    }
  }, [rpc, maxDepth, onlyVisible, includeComposeUnmerged]);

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
    <div class="flex h-full flex-col overflow-hidden">
      {/* Controls Bar */}
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2633] bg-[#0e131b] px-3.5 py-2">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void capture()}
            class="inline-flex items-center gap-1.5 rounded border border-emerald-500/45 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <IconRefresh size={12} class={loading ? "animate-spin" : ""} />
            Capture Snapshot
          </button>

          <label class="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#253042] bg-[#131923] px-2 py-1 text-[11px] text-zinc-300">
            <input
              type="checkbox"
              checked={onlyVisible}
              onChange={(e) => setOnlyVisible((e.currentTarget as HTMLInputElement).checked)}
              class="accent-emerald-500"
            />
            onlyVisible
          </label>

          <label class="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#253042] bg-[#131923] px-2 py-1 text-[11px] text-zinc-300">
            <input
              type="checkbox"
              checked={includeComposeUnmerged}
              onChange={(e) =>
                setIncludeComposeUnmerged((e.currentTarget as HTMLInputElement).checked)
              }
              class="accent-cyan-500"
            />
            Compose Unmerged
          </label>

          <label class="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span>maxDepth</span>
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
              class="w-14 rounded border border-[#253042] bg-[#0a0c10] px-1.5 py-0.5 font-mono-tabular text-xs text-zinc-100"
            />
          </label>
        </div>

        <div class="relative">
          <IconSearch size={12} class="absolute left-2 top-2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onInput={(e) => setSearch((e.currentTarget as HTMLInputElement).value)}
            placeholder="Search text, testTag, resourceId..."
            class="w-60 rounded border border-[#253042] bg-[#0a0c10] py-1 pl-7 pr-2 font-mono-tabular text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Snapshot Summary Strip */}
      {snapshot && (
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2633] bg-[#0c1016] px-3.5 py-1.5 font-mono-tabular text-[11px] text-zinc-400">
          <div class="flex items-center gap-2">
            <IconLayers size={12} class="text-cyan-400" />
            <span class="text-zinc-200">
              {snapshot.foregroundActivity ?? "No foreground Activity"}
            </span>
            {snapshot.composeDetected && <Badge tone="cyan">Compose Detected</Badge>}
          </div>
          <div class="flex items-center gap-3">
            <span>{snapshot.totalNodes} nodes</span>
            <span class="text-emerald-400">{snapshot.captureDurationMs} ms capture</span>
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
          <EmptyState
            title="No UI hierarchy captured"
            description="Bring an Activity to the foreground on the Android device and click Capture Snapshot."
          />
        </div>
      ) : (
        <div class="grid flex-1 overflow-hidden lg:grid-cols-12">
          {/* Interactive Tree */}
          <div class="overflow-auto border-r border-[#1e2633] p-2 lg:col-span-5">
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
          <div class="overflow-hidden border-r border-[#1e2633] lg:col-span-4">
            <UiWireframeCanvas
              flatNodes={flatNodes}
              selectedKey={selectedKey}
              hoveredKey={hoveredKey}
              onSelect={setSelectedKey}
              onHover={setHoveredKey}
            />
          </div>

          {/* Node Property Inspector */}
          <div class="overflow-y-auto bg-[#0c1016] p-3 lg:col-span-3">
            <h3 class="mb-2 border-b border-[#1e2633] pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Node Properties
            </h3>
            {!selectedNode ? (
              <div class="text-xs text-zinc-500">
                Click a tree node or wireframe box to inspect.
              </div>
            ) : (
              <dl class="space-y-2 font-mono-tabular text-[11px]">
                <div>
                  <dt class="text-[10px] text-zinc-500">Framework / Type</dt>
                  <dd class="mt-0.5 flex items-center gap-1.5 text-zinc-100">
                    <Badge tone={selectedNode.framework === "compose" ? "cyan" : "emerald"}>
                      {selectedNode.framework}
                    </Badge>
                    <span class="break-all">
                      {selectedNode.role || selectedNode.className || "—"}
                    </span>
                  </dd>
                </div>
                {selectedNode.testTag && (
                  <div>
                    <dt class="text-[10px] text-zinc-500">testTag</dt>
                    <dd class="text-violet-300 break-all">{selectedNode.testTag}</dd>
                  </div>
                )}
                {selectedNode.resourceId && (
                  <div>
                    <dt class="text-[10px] text-zinc-500">resourceId</dt>
                    <dd class="text-cyan-300 break-all">{selectedNode.resourceId}</dd>
                  </div>
                )}
                {selectedNode.text && (
                  <div>
                    <dt class="text-[10px] text-zinc-500">text</dt>
                    <dd class="rounded border border-[#1e2633] bg-[#0a0c10] p-1.5 text-emerald-200 break-all">
                      {selectedNode.text}
                    </dd>
                  </div>
                )}
                {selectedNode.contentDescription && (
                  <div>
                    <dt class="text-[10px] text-zinc-500">contentDescription</dt>
                    <dd class="text-zinc-200 break-all">{selectedNode.contentDescription}</dd>
                  </div>
                )}
                <div>
                  <dt class="text-[10px] text-zinc-500">Screen Bounds [l, t, r, b]</dt>
                  <dd class="text-zinc-200">
                    {selectedNode.bounds ? `[${selectedNode.bounds.join(", ")}]` : "—"}
                    {selectedNode.bounds && (
                      <span class="ml-1.5 text-zinc-500">
                        ({selectedNode.bounds[2] - selectedNode.bounds[0]}×
                        {selectedNode.bounds[3] - selectedNode.bounds[1]})
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt class="text-[10px] text-zinc-500">State Flags</dt>
                  <dd class="mt-1 flex flex-wrap gap-1">
                    {selectedNode.visible && <Badge tone="emerald">visible</Badge>}
                    {selectedNode.clickable && <Badge tone="cyan">clickable</Badge>}
                    {selectedNode.enabled !== false && <Badge tone="zinc">enabled</Badge>}
                    {selectedNode.selected && <Badge tone="amber">selected</Badge>}
                    {selectedNode.focused && <Badge tone="violet">focused</Badge>}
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
