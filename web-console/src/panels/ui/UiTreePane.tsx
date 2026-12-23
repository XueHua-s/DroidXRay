import { useCallback, useEffect, useRef } from "preact/hooks";
import {
  IconChevronDown,
  IconChevronRight,
  IconChevronsDownUp,
  IconChevronsUpDown,
} from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { UiNode } from "../../transport";
import { type IndexedUiNode, nodeLabel, parentKeyOf, type SearchState } from "./uiTreeHelpers";

function UiTreeItem({
  node,
  nodeKey,
  depth,
  searching,
  visibleSubtreeKeys,
  matchedKeys,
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
  searching: boolean;
  visibleSubtreeKeys: Set<string> | null;
  matchedKeys: Set<string> | null;
  collapsed: Record<string, boolean>;
  selectedKey: string | null;
  hoveredKey: string | null;
  onToggle: (key: string) => void;
  onSelect: (key: string) => void;
  onHover: (key: string | null) => void;
}) {
  const { t } = useI18n();
  if (visibleSubtreeKeys && !visibleSubtreeKeys.has(nodeKey)) return null;
  const children = node.children ?? [];
  const hasChildren = children.length > 0;
  const isCollapsed = Boolean(collapsed[nodeKey]) && !searching;
  const isSelected = nodeKey === selectedKey;
  const isHovered = nodeKey === hoveredKey;
  const isSearchHit = Boolean(matchedKeys?.has(nodeKey));
  const fw = node.framework;
  const fwTone = fw === "compose" ? "info" : fw === "flutter" ? "purple" : "success";
  const fwLabel = fw === "compose" || fw === "flutter" ? fw : "view";

  return (
    <div>
      <div
        role="treeitem"
        tabIndex={-1}
        aria-selected={isSelected}
        aria-expanded={hasChildren ? !isCollapsed : undefined}
        data-node-key={nodeKey}
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
        class={`flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 font-mono-tabular text-[11px] transition ${
          isSelected
            ? "border-[var(--dm-selected-border)] bg-[var(--dm-selected)] text-[var(--dm-accent-text)]"
            : isHovered
              ? "border-transparent bg-[var(--dm-hover)] dm-text"
              : isSearchHit
                ? "border-[var(--dm-warning-border)] bg-[var(--dm-warning-bg)]/50 dm-text"
                : "border-transparent dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
        }`}
      >
        {hasChildren ? (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              onToggle(nodeKey);
            }}
            aria-label={isCollapsed ? t("ui.expandNode") : t("ui.collapseNode")}
            class="shrink-0 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
          >
            {isCollapsed ? <IconChevronRight size={11} /> : <IconChevronDown size={11} />}
          </button>
        ) : (
          <span class="w-4 shrink-0" />
        )}

        <button
          type="button"
          tabIndex={-1}
          onClick={() => onSelect(nodeKey)}
          onMouseEnter={() => onHover(nodeKey)}
          onMouseLeave={() => onHover(null)}
          class="flex flex-1 items-center gap-1.5 py-0.5 text-left focus:outline-none"
        >
          <Badge tone={fwTone}>{fwLabel}</Badge>
          <span class="shrink-0 font-semibold dm-text">{nodeLabel(node)}</span>
          {node.testTag && <Badge tone="purple">#{node.testTag}</Badge>}
          {node.resourceId && <Badge tone="neutral">@id/{node.resourceId}</Badge>}
          {node.text && (
            <span class="max-w-64 truncate text-[var(--dm-success-text)]" title={node.text}>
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
              searching={searching}
              visibleSubtreeKeys={visibleSubtreeKeys}
              matchedKeys={matchedKeys}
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

export function UiTreePane({
  roots,
  totalCount,
  nodeMap,
  visibleKeys,
  searchState,
  collapsed,
  selectedKey,
  hoveredKey,
  scrollTick,
  onExpandAll,
  onCollapseAll,
  onSetNodeCollapsed,
  onSelect,
  onHover,
  onRequestScroll,
}: {
  roots: UiNode[];
  totalCount: number;
  nodeMap: Map<string, IndexedUiNode>;
  visibleKeys: string[];
  searchState: SearchState | null;
  collapsed: Record<string, boolean>;
  selectedKey: string | null;
  hoveredKey: string | null;
  scrollTick: number;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onSetNodeCollapsed: (key: string, nextCollapsed: boolean) => void;
  onSelect: (key: string) => void;
  onHover: (key: string | null) => void;
  onRequestScroll: () => void;
}) {
  const { t } = useI18n();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const searching = searchState !== null;

  useEffect(() => {
    if (!selectedKey || scrollTick === 0) return;
    const row = scrollRef.current?.querySelector<HTMLElement>(
      `[data-node-key="${CSS.escape(selectedKey)}"]`,
    );
    row?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [selectedKey, scrollTick]);

  const moveTo = useCallback(
    (key: string | undefined) => {
      if (!key) return;
      onSelect(key);
      onRequestScroll();
    },
    [onSelect, onRequestScroll],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (visibleKeys.length === 0) return;
      const idx = selectedKey ? visibleKeys.indexOf(selectedKey) : -1;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        moveTo(visibleKeys[idx < 0 ? 0 : Math.min(visibleKeys.length - 1, idx + 1)]);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        moveTo(visibleKeys[idx <= 0 ? 0 : idx - 1]);
      } else if (e.key === "Home") {
        e.preventDefault();
        moveTo(visibleKeys[0]);
      } else if (e.key === "End") {
        e.preventDefault();
        moveTo(visibleKeys[visibleKeys.length - 1]);
      } else if (e.key === "ArrowRight" && selectedKey) {
        e.preventDefault();
        const hasChildren = (nodeMap.get(selectedKey)?.node.children?.length ?? 0) > 0;
        if (!hasChildren) return;
        if (collapsed[selectedKey] && !searching) {
          onSetNodeCollapsed(selectedKey, false);
        } else {
          const childKey = visibleKeys[idx + 1];
          if (childKey?.startsWith(`${selectedKey}.`)) moveTo(childKey);
        }
      } else if (e.key === "ArrowLeft" && selectedKey) {
        e.preventDefault();
        const hasChildren = (nodeMap.get(selectedKey)?.node.children?.length ?? 0) > 0;
        if (hasChildren && !collapsed[selectedKey] && !searching) {
          onSetNodeCollapsed(selectedKey, true);
        } else {
          const parent = parentKeyOf(selectedKey);
          if (parent && visibleKeys.includes(parent)) moveTo(parent);
        }
      }
    },
    [visibleKeys, selectedKey, nodeMap, collapsed, searching, moveTo, onSetNodeCollapsed],
  );

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-surface)]">
      {/* Tree Sub-Toolbar */}
      <div class="dm-subbar flex h-8 shrink-0 items-center justify-between gap-2 border-b px-2.5 font-mono-tabular text-[10px]">
        <span class="truncate dm-text-secondary">
          {searchState
            ? t("ui.matches", { count: searchState.matchCount })
            : t("ui.nodesCount", { count: totalCount })}
        </span>
        <div class="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onExpandAll}
            title={t("ui.expandAll")}
            aria-label={t("ui.expandAll")}
            class="dm-btn px-1.5 py-0.5 text-[10px]"
          >
            <IconChevronsUpDown size={11} />
            <span class="hidden xl:inline">{t("ui.expandAll")}</span>
          </button>
          <button
            type="button"
            onClick={onCollapseAll}
            title={t("ui.collapseAll")}
            aria-label={t("ui.collapseAll")}
            class="dm-btn px-1.5 py-0.5 text-[10px]"
          >
            <IconChevronsDownUp size={11} />
            <span class="hidden xl:inline">{t("ui.collapseAll")}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Keyboard-Navigable Hierarchy */}
      <div
        ref={scrollRef}
        role="tree"
        tabIndex={0}
        aria-label={t("nav.ui")}
        onKeyDown={handleKeyDown}
        class="min-h-0 flex-1 overflow-auto p-2 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--dm-accent)]"
      >
        <div class="inline-block min-w-full space-y-0.5">
          {roots.map((root, idx) => (
            <UiTreeItem
              key={String(idx)}
              node={root}
              nodeKey={String(idx)}
              depth={0}
              searching={searching}
              visibleSubtreeKeys={searchState?.visibleSubtreeKeys ?? null}
              matchedKeys={searchState?.matchedKeys ?? null}
              collapsed={collapsed}
              selectedKey={selectedKey}
              hoveredKey={hoveredKey}
              onToggle={(k) => onSetNodeCollapsed(k, !collapsed[k])}
              onSelect={(k) => {
                onSelect(k);
                scrollRef.current?.focus();
              }}
              onHover={onHover}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
