import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { IconRefresh, IconSearch, IconX } from "../../components/Icons";
import { CopyButton, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import type { DroidXRayRpcClient, LogLevelCode, LogsQueryResponse } from "../../transport";
import { CrashSnapshotCard } from "./CrashSnapshotCard";
import { formatLogLine, LEVEL_STYLE, LogDetailPane } from "./LogDetailPane";

const LEVELS: LogLevelCode[] = ["V", "D", "I", "W", "E"];

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function LogsPanel({
  rpc,
  liveErrorCount,
  expandCrashSignal,
  onClearLiveErrors,
}: {
  rpc: DroidXRayRpcClient;
  liveErrorCount: number;
  expandCrashSignal: number;
  onClearLiveErrors: () => void;
}) {
  const { t } = useI18n();
  const [minLevel, setMinLevel] = useState<LogLevelCode>("I");
  const [tagContains, setTagContains] = useState("");
  const [messageContains, setMessageContains] = useState("");
  const [limit, setLimit] = useState(120);
  const [wrapLines, setWrapLines] = useState(true);

  const [data, setData] = useState<LogsQueryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [crashExpanded, setCrashExpanded] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const args: Record<string, unknown> = {
        minLevel,
        includeLastCrash: true,
        limit,
      };
      if (tagContains.trim()) {
        args.tagContains = tagContains.trim();
      }
      if (messageContains.trim()) {
        args.messageContains = messageContains.trim();
      }
      const res = await rpc.callTool<LogsQueryResponse>("logs_query_recent", args);
      setData(res);
      setSelectedIdx((prev) => (prev !== null && prev < (res.entries?.length ?? 0) ? prev : null));
      setError(null);
      onClearLiveErrors();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("logs.queryFailed"));
    } finally {
      setLoading(false);
    }
  }, [rpc, minLevel, tagContains, messageContains, limit, onClearLiveErrors, t]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    if (expandCrashSignal > 0) {
      setCrashExpanded(true);
    }
  }, [expandCrashSignal]);

  const entries = data?.entries ?? [];
  const selectedLog = selectedIdx !== null ? (entries[selectedIdx] ?? null) : null;

  useEffect(() => {
    if (selectedIdx === null || !listRef.current) {
      return;
    }
    const row = listRef.current.querySelector<HTMLTableRowElement>(
      `tr[data-log-idx="${selectedIdx}"]`,
    );
    row?.scrollIntoView({ block: "nearest" });
  }, [selectedIdx]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="dialog"],[role="alertdialog"]')) {
        return;
      }
      if (e.key === "Escape" && selectedIdx !== null && !isEditableTarget(e.target)) {
        e.preventDefault();
        setSelectedIdx(null);
        return;
      }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !isEditableTarget(e.target)) {
        if (entries.length === 0) {
          return;
        }
        e.preventDefault();
        setSelectedIdx((prev) => {
          if (e.key === "ArrowDown") {
            return prev === null ? 0 : Math.min(entries.length - 1, prev + 1);
          }
          return prev === null ? entries.length - 1 : Math.max(0, prev - 1);
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entries.length, selectedIdx]);

  const visibleLogsText = useMemo(() => entries.map(formatLogLine).join("\n"), [entries]);

  const crash = data?.lastCrash ?? null;

  return (
    <div class="flex h-full flex-col overflow-hidden">
      {/* Filter Toolbar */}
      <div class="dm-toolbar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div class="flex items-center gap-1">
          <span class="mr-1 text-[11px] dm-text-muted">{t("logs.minLevel")}</span>
          {LEVELS.map((lvl) => {
            const active = minLevel === lvl;
            const style = LEVEL_STYLE[lvl]?.pill ?? "dm-badge-neutral";
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setMinLevel(lvl)}
                class={`rounded-md border px-2 py-0.5 font-mono-tabular text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dm-accent)] ${
                  active
                    ? `${style} shadow-[var(--dm-shadow-sm)]`
                    : "border-[var(--dm-border)] bg-[var(--dm-subtle)] dm-text-muted hover:text-[var(--dm-text)]"
                }`}
              >
                {lvl}
              </button>
            );
          })}
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="relative">
            <input
              type="text"
              value={tagContains}
              onInput={(e) => setTagContains((e.currentTarget as HTMLInputElement).value)}
              placeholder={t("logs.tagPlaceholder")}
              class="dm-input w-36 py-1 pl-2.5 pr-6 font-mono-tabular text-xs"
            />
            {tagContains && (
              <button
                type="button"
                onClick={() => setTagContains("")}
                aria-label={t("common.close")}
                class="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
              >
                <IconX size={11} />
              </button>
            )}
          </div>

          <div class="relative">
            <IconSearch size={12} class="absolute left-2.5 top-2 dm-text-muted" />
            <input
              type="text"
              value={messageContains}
              onInput={(e) => setMessageContains((e.currentTarget as HTMLInputElement).value)}
              placeholder={t("logs.searchPlaceholder")}
              class="dm-input w-48 py-1 pl-7 pr-6 font-mono-tabular text-xs"
            />
            {messageContains && (
              <button
                type="button"
                onClick={() => setMessageContains("")}
                aria-label={t("common.close")}
                class="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
              >
                <IconX size={11} />
              </button>
            )}
          </div>

          <select
            value={limit}
            onChange={(e) => setLimit(Number((e.currentTarget as HTMLSelectElement).value))}
            class="dm-input px-2 py-1 font-mono-tabular text-xs"
          >
            {[50, 80, 120, 200].map((n) => (
              <option key={n} value={n}>
                {t("logs.rowsOption", { count: n })}
              </option>
            ))}
          </select>

          {entries.length > 0 && (
            <CopyButton
              text={visibleLogsText}
              label={t("logs.copyVisible")}
              class="px-2 py-1 text-[11px]"
            />
          )}

          {liveErrorCount > 0 && (
            <button
              type="button"
              onClick={() => void fetchLogs()}
              class="dm-btn-danger px-2 py-1 font-mono-tabular text-[11px]"
            >
              {t("logs.newErrorLogs", { count: liveErrorCount })}
            </button>
          )}

          <button type="button" onClick={() => void fetchLogs()} class="dm-btn px-2.5 py-1 text-xs">
            <IconRefresh size={12} class={loading ? "animate-spin" : ""} />
            {t("common.refresh")}
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      {data && (
        <div class="dm-subbar flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-1 font-mono-tabular text-[10px]">
          <span>
            {t("logs.singlePidStream")} <strong class="dm-text">{data.pid}</strong>
          </span>
          <div class="flex items-center gap-3">
            <label class="inline-flex cursor-pointer items-center gap-1 dm-text-secondary">
              <input
                type="checkbox"
                checked={wrapLines}
                onChange={(e) => setWrapLines((e.currentTarget as HTMLInputElement).checked)}
                class="accent-[var(--dm-accent)]"
              />
              {t("logs.wrapLines")}
            </label>
            <span>
              {t("logs.statsCount", {
                returned: data.returnedCount,
                matched: data.matchedCount,
                buffered: data.bufferedCount,
              })}
            </span>
          </div>
        </div>
      )}

      {error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {/* Pinned Collapsible Last Uncaught Crash Card */}
      {crash && (
        <CrashSnapshotCard
          crash={crash}
          expanded={crashExpanded}
          onToggleExpanded={() => setCrashExpanded((v) => !v)}
        />
      )}

      {/* Log Stream + Click-to-Inspect Split Drawer */}
      <div class="flex-1 min-h-0 overflow-hidden">
        <SplitPane
          storageKey="logs-detail"
          defaultRatio={0.62}
          minFirstPx={320}
          minSecondPx={250}
          secondHidden={!selectedLog}
          first={
            <div ref={listRef} class="h-full overflow-auto bg-[var(--dm-surface)] p-2">
              {entries.length === 0 ? (
                <div class="p-4">
                  <EmptyState title={t("logs.emptyTitle")} description={t("logs.emptyDesc")} />
                </div>
              ) : (
                <table class="dm-table font-mono-tabular text-[11px]">
                  <thead>
                    <tr>
                      <th class="whitespace-nowrap px-2 py-1.5">{t("logs.colTime")}</th>
                      <th class="whitespace-nowrap px-1.5 py-1.5 text-center">
                        {t("logs.colLvl")}
                      </th>
                      <th class="w-40 whitespace-nowrap px-2 py-1.5">{t("logs.colTag")}</th>
                      <th class="w-full px-2 py-1.5">{t("logs.colMessage")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry, idx) => {
                      const st = LEVEL_STYLE[entry.level] ?? LEVEL_STYLE.I;
                      const isSelected = idx === selectedIdx;
                      const isErrorRow = entry.level === "E" || entry.level === "F";
                      return (
                        <tr
                          key={`${entry.timestamp}-${idx}`}
                          data-log-idx={idx}
                          aria-selected={isSelected}
                          onClick={() => setSelectedIdx(idx)}
                          class={`cursor-pointer ${
                            isSelected
                              ? "dm-row-selected"
                              : isErrorRow
                                ? "bg-[var(--dm-danger-bg)]"
                                : ""
                          }`}
                        >
                          <td class="whitespace-nowrap px-2 py-1 align-top dm-text-muted">
                            {entry.timestamp}
                          </td>
                          <td class="px-1.5 py-1 align-top text-center">
                            <span
                              class={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${st?.pill ?? "dm-badge-neutral"}`}
                            >
                              {entry.level}
                            </span>
                          </td>
                          <td class="max-w-[180px] truncate px-2 py-1 align-top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTagContains(entry.tag);
                              }}
                              title={t("logs.filterByTagTitle", { tag: entry.tag })}
                              class="max-w-full truncate text-left font-medium text-[var(--dm-accent-text)] hover:underline"
                            >
                              {entry.tag}
                            </button>
                          </td>
                          <td
                            class={`px-2 py-1 align-top ${
                              wrapLines
                                ? "whitespace-pre-wrap [overflow-wrap:anywhere]"
                                : "w-full max-w-0 truncate"
                            } ${st?.row ?? "dm-text"}`}
                          >
                            {entry.message}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          }
          second={
            selectedLog ? (
              <LogDetailPane
                entry={selectedLog}
                onFilterByTag={(tag) => setTagContains(tag)}
                onClose={() => setSelectedIdx(null)}
              />
            ) : null
          }
        />
      </div>
    </div>
  );
}
