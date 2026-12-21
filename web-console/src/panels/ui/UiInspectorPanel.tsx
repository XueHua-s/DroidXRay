import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  IconChevronRight,
  IconLayers,
  IconRefresh,
  IconSearch,
  IconX,
} from "../../components/Icons";
import { Badge, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import { TripleSplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import type { DroidXRayRpcClient, UiDumpResponse, UiScreenshotResult } from "../../transport";
import { UiNodePropertiesPane } from "./UiNodePropertiesPane";
import { UiTreePane } from "./UiTreePane";
import { UiWireframeCanvas } from "./UiWireframeCanvas";
import {
  ancestorKeysOf,
  buildBreadcrumbPath,
  buildSearchState,
  buildVisibleKeyList,
  collectParentKeys,
  flattenUiNodes,
  shortNodeTitle,
} from "./uiTreeHelpers";

export function UiInspectorPanel({ rpc }: { rpc: DroidXRayRpcClient }) {
  const { t } = useI18n();
  const [onlyVisible, setOnlyVisible] = useState(true);
  const [includeComposeUnmerged, setIncludeComposeUnmerged] = useState(false);
  const [maxDepth, setMaxDepth] = useState(18);
  const [search, setSearch] = useState("");

  const [snapshot, setSnapshot] = useState<UiDumpResponse | null>(null);
  const [screenshot, setScreenshot] = useState<UiScreenshotResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [scrollTick, setScrollTick] = useState(0);
  const breadcrumbRef = useRef<HTMLElement | null>(null);
  // Invariant: at most one live screenshot Blob URL is retained at any time.
  // `captureSeqRef` invalidates late async responses and `captureAbortRef` cancels
  // in-flight HTTP requests; stale or failed captures MUST revoke their Blob URL
  // immediately so repeated snapshots never leak browser object memory.
  const screenshotUrlRef = useRef<string | null>(null);
  const captureSeqRef = useRef(0);
  const captureAbortRef = useRef<AbortController | null>(null);

  const replaceScreenshot = useCallback((next: UiScreenshotResult | null) => {
    const prevUrl = screenshotUrlRef.current;
    const nextUrl = next?.objectUrl ?? null;
    if (prevUrl && prevUrl !== nextUrl) {
      URL.revokeObjectURL(prevUrl);
    }
    screenshotUrlRef.current = nextUrl;
    setScreenshot(next);
  }, []);

  useEffect(() => {
    return () => {
      captureSeqRef.current += 1;
      captureAbortRef.current?.abort();
      captureAbortRef.current = null;
      if (screenshotUrlRef.current) {
        URL.revokeObjectURL(screenshotUrlRef.current);
        screenshotUrlRef.current = null;
      }
    };
  }, []);

  const capture = useCallback(async () => {
    const seq = ++captureSeqRef.current;
    captureAbortRef.current?.abort();
    const controller = new AbortController();
    captureAbortRef.current = controller;
    setLoading(true);
    try {
      const [dumpOutcome, shotOutcome] = await Promise.allSettled([
        rpc.callTool<UiDumpResponse>(
          "ui_dump_hierarchy",
          {
            maxDepth,
            onlyVisible,
            includeComposeUnmerged,
          },
          controller.signal,
        ),
        rpc.fetchUiScreenshot(540, 78, controller.signal),
      ]);
      const shot = shotOutcome.status === "fulfilled" ? shotOutcome.value : null;
      if (seq !== captureSeqRef.current || controller.signal.aborted) {
        if (shot) URL.revokeObjectURL(shot.objectUrl);
        return;
      }
      if (dumpOutcome.status === "rejected") {
        if (shot) URL.revokeObjectURL(shot.objectUrl);
        const err = dumpOutcome.reason;
        setError(err instanceof Error ? err.message : t("ui.captureFailed"));
        return;
      }
      const res = dumpOutcome.value;
      setSnapshot(res);
      replaceScreenshot(shot);
      setCollapsed({});
      setSelectedKey(res.roots.length > 0 ? "0" : null);
      setError(null);
    } finally {
      if (seq === captureSeqRef.current) {
        captureAbortRef.current = null;
        setLoading(false);
      }
    }
  }, [rpc, maxDepth, onlyVisible, includeComposeUnmerged, replaceScreenshot, t]);

  useEffect(() => {
    void capture();
  }, [capture]);

  const roots = snapshot?.roots ?? [];
  const flatNodes = useMemo(() => flattenUiNodes(roots), [roots]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, (typeof flatNodes)[number]>();
    for (const item of flatNodes) map.set(item.key, item);
    return map;
  }, [flatNodes]);

  const searchState = useMemo(() => buildSearchState(roots, search), [roots, search]);
  const visibleKeys = useMemo(
    () => buildVisibleKeyList(roots, collapsed, searchState?.visibleSubtreeKeys ?? null),
    [roots, collapsed, searchState],
  );
  const selectedNode = useMemo(
    () => (selectedKey ? (nodeMap.get(selectedKey)?.node ?? null) : null),
    [nodeMap, selectedKey],
  );
  const breadcrumbs = useMemo(
    () => buildBreadcrumbPath(nodeMap, selectedKey),
    [nodeMap, selectedKey],
  );

  useEffect(() => {
    const nav = breadcrumbRef.current;
    if (nav && selectedKey) nav.scrollLeft = nav.scrollWidth;
  }, [selectedKey]);

  const selectAndReveal = useCallback((key: string) => {
    const ancestors = ancestorKeysOf(key);
    if (ancestors.length > 0) {
      setCollapsed((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const anc of ancestors) {
          if (next[anc]) {
            delete next[anc];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
    setSelectedKey(key);
    setScrollTick((n) => n + 1);
  }, []);

  const expandAll = useCallback(() => setCollapsed({}), []);
  const collapseAll = useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const k of collectParentKeys(roots)) next[k] = true;
    setCollapsed(next);
  }, [roots]);

  const setNodeCollapsed = useCallback((key: string, nextCollapsed: boolean) => {
    setCollapsed((prev) => {
      if (nextCollapsed) return { ...prev, [key]: true };
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const requestScroll = useCallback(() => setScrollTick((n) => n + 1), []);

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

        <div class="flex items-center gap-1.5">
          {searchState && (
            <Badge tone={searchState.matchCount > 0 ? "warning" : "neutral"}>
              {t("ui.matches", { count: searchState.matchCount })}
            </Badge>
          )}
          <div class="relative">
            <IconSearch
              size={12}
              class="pointer-events-none absolute left-2.5 top-2 dm-text-muted"
            />
            <input
              type="text"
              value={search}
              onInput={(e) => setSearch((e.currentTarget as HTMLInputElement).value)}
              placeholder={t("ui.searchPlaceholder")}
              class={`dm-input w-64 xl:w-76 py-1 pl-7 ${search.length > 0 ? "pr-7" : "pr-2.5"} font-mono-tabular text-xs`}
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch("")}
                title={t("common.close")}
                aria-label={t("common.close")}
                class="absolute right-1.5 top-1.5 rounded p-0.5 dm-text-muted transition hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
              >
                <IconX size={12} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Snapshot Summary Strip */}
      {snapshot && (
        <div class="dm-subbar flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-1.5 font-mono-tabular text-[11px]">
          <div class="flex min-w-0 items-center gap-2">
            <IconLayers size={12} class="shrink-0 text-[var(--dm-info-dot)]" />
            <span class="truncate font-medium dm-text">
              {snapshot.foregroundActivity ?? t("ui.noForegroundActivity")}
            </span>
            {snapshot.composeDetected && <Badge tone="info">{t("ui.composeDetected")}</Badge>}
          </div>
          <div class="flex shrink-0 items-center gap-3">
            <span>{t("ui.nodesCount", { count: snapshot.totalNodes })}</span>
            <span class="font-medium text-[var(--dm-success-text)]">
              {t("ui.captureMs", { ms: snapshot.captureDurationMs })}
            </span>
          </div>
        </div>
      )}

      {/* Clickable Ancestor Breadcrumb Strip */}
      {breadcrumbs.length > 0 && (
        <nav
          ref={breadcrumbRef}
          aria-label={t("ui.breadcrumbAria")}
          class="flex shrink-0 items-center gap-1 overflow-x-auto whitespace-nowrap border-b dm-border bg-[var(--dm-surface)] px-3.5 py-1 font-mono-tabular text-[11px]"
        >
          {breadcrumbs.map((seg, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span key={seg.key} class="inline-flex shrink-0 items-center gap-1">
                {idx > 0 && <IconChevronRight size={10} class="dm-text-muted" />}
                <button
                  type="button"
                  onClick={() => selectAndReveal(seg.key)}
                  onMouseEnter={() => setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  class={`rounded px-1.5 py-0.5 transition ${
                    isLast
                      ? "bg-[var(--dm-selected)] font-semibold text-[var(--dm-accent-text)]"
                      : "dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
                  }`}
                >
                  {shortNodeTitle(seg.node)}
                </button>
              </span>
            );
          })}
        </nav>
      )}

      {error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {/* Main 3-Column Drag-Resizable Split: Tree + Wireframe + Node Inspector */}
      {!snapshot || roots.length === 0 ? (
        <div class="p-6">
          <EmptyState title={t("ui.emptyTitle")} description={t("ui.emptyDesc")} />
        </div>
      ) : (
        <TripleSplitPane
          storageKey="ui-inspector"
          defaultLeftRatio={0.4}
          defaultRightRatio={0.26}
          minLeftPx={220}
          minCenterPx={240}
          minRightPx={200}
          collapsibleLeft
          collapsibleRight
          class="min-h-0 flex-1"
          left={
            <UiTreePane
              roots={roots}
              totalCount={flatNodes.length}
              nodeMap={nodeMap}
              visibleKeys={visibleKeys}
              searchState={searchState}
              collapsed={collapsed}
              selectedKey={selectedKey}
              hoveredKey={hoveredKey}
              scrollTick={scrollTick}
              onExpandAll={expandAll}
              onCollapseAll={collapseAll}
              onSetNodeCollapsed={setNodeCollapsed}
              onSelect={setSelectedKey}
              onHover={setHoveredKey}
              onRequestScroll={requestScroll}
            />
          }
          center={
            <UiWireframeCanvas
              flatNodes={flatNodes}
              screenshot={screenshot}
              selectedKey={selectedKey}
              hoveredKey={hoveredKey}
              onSelect={selectAndReveal}
              onHover={setHoveredKey}
            />
          }
          right={<UiNodePropertiesPane node={selectedNode} />}
        />
      )}
    </div>
  );
}
