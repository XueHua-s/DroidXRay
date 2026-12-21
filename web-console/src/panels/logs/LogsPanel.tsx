import { useCallback, useEffect, useState } from "preact/hooks";
import {
  IconAlert,
  IconChevronDown,
  IconChevronRight,
  IconRefresh,
  IconSearch,
} from "../../components/Icons";
import { Badge, CopyButton, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import {
  type DroidXRayRpcClient,
  formatShortDateTime,
  type LogLevelCode,
  type LogsQueryResponse,
} from "../../transport";

const LEVELS: LogLevelCode[] = ["V", "D", "I", "W", "E"];

const LEVEL_STYLE: Record<string, { pill: string; row: string }> = {
  V: { pill: "dm-badge-neutral", row: "dm-text-muted" },
  D: { pill: "dm-badge-info", row: "dm-text-secondary" },
  I: { pill: "dm-badge-success", row: "dm-text" },
  W: { pill: "dm-badge-warning", row: "text-[var(--dm-warning-text)]" },
  E: { pill: "dm-badge-danger", row: "text-[var(--dm-danger-text)]" },
  F: { pill: "dm-badge-danger", row: "text-[var(--dm-danger-text)] font-medium" },
};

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
  const { locale, t } = useI18n();
  const [minLevel, setMinLevel] = useState<LogLevelCode>("I");
  const [tagContains, setTagContains] = useState("");
  const [messageContains, setMessageContains] = useState("");
  const [limit, setLimit] = useState(120);

  const [data, setData] = useState<LogsQueryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [crashExpanded, setCrashExpanded] = useState(false);
  const [preCrashLogsOpen, setPreCrashLogsOpen] = useState(false);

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

  const crash = data?.lastCrash ?? null;
  const preCrashLogs = crash?.recentLogs ?? [];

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
          <input
            type="text"
            value={tagContains}
            onInput={(e) => setTagContains((e.currentTarget as HTMLInputElement).value)}
            placeholder={t("logs.tagPlaceholder")}
            class="dm-input w-36 px-2.5 py-1 font-mono-tabular text-xs"
          />

          <div class="relative">
            <IconSearch size={12} class="absolute left-2.5 top-2 dm-text-muted" />
            <input
              type="text"
              value={messageContains}
              onInput={(e) => setMessageContains((e.currentTarget as HTMLInputElement).value)}
              placeholder={t("logs.searchPlaceholder")}
              class="dm-input w-48 py-1 pl-7 pr-2 font-mono-tabular text-xs"
            />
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
        <div class="dm-subbar flex items-center justify-between border-b px-3.5 py-1 font-mono-tabular text-[10px]">
          <span>
            {t("logs.singlePidStream")} <strong class="dm-text">{data.pid}</strong>
          </span>
          <span>
            {t("logs.statsCount", {
              returned: data.returnedCount,
              matched: data.matchedCount,
              buffered: data.bufferedCount,
            })}
          </span>
        </div>
      )}

      {error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {/* Pinned Collapsible Last Uncaught Crash Card */}
      {crash && (
        <div class="dm-callout-danger mx-3 mt-3 overflow-hidden shrink-0">
          <div class="flex items-center justify-between gap-2 px-3 py-2">
            <button
              type="button"
              onClick={() => setCrashExpanded((v) => !v)}
              class="flex flex-1 items-center gap-2 min-w-0 text-left hover:opacity-90 focus:outline-none"
            >
              {crashExpanded ? (
                <IconChevronDown size={13} class="shrink-0" />
              ) : (
                <IconChevronRight size={13} class="shrink-0" />
              )}
              <IconAlert size={14} class="shrink-0" />
              <span class="text-xs font-semibold">{t("logs.lastCrash")}</span>
              <Badge tone="danger">{crash.threadName}</Badge>
              <span class="truncate font-mono-tabular text-xs">
                {crash.exceptionClass}
                {crash.message ? `: ${crash.message}` : ""}
              </span>
            </button>
            <div class="flex items-center gap-2 shrink-0">
              <span class="font-mono-tabular text-[10px] opacity-80">
                {formatShortDateTime(crash.timestampMs)}
              </span>
              <CopyButton text={crash.stackTrace} label={t("logs.copyStack")} />
            </div>
          </div>

          {crashExpanded && (
            <>
              <pre class="dm-code max-h-56 overflow-auto rounded-none border-x-0 border-b-0 p-3 font-mono-tabular text-[11px] leading-relaxed text-[var(--dm-danger-text)]">
                {crash.stackTrace}
              </pre>
              {preCrashLogs.length > 0 && (
                <div class="border-t dm-border bg-[var(--dm-surface)]">
                  <button
                    type="button"
                    onClick={() => setPreCrashLogsOpen((v) => !v)}
                    class="flex w-full items-center gap-1.5 bg-[var(--dm-subtle)] px-3 py-1.5 text-left font-mono-tabular text-[11px] font-medium dm-text-secondary hover:text-[var(--dm-text)]"
                  >
                    {preCrashLogsOpen ? (
                      <IconChevronDown size={12} class="shrink-0" />
                    ) : (
                      <IconChevronRight size={12} class="shrink-0" />
                    )}
                    <span>{ml(locale, "preCrashLogs", { count: preCrashLogs.length })}</span>
                  </button>
                  {preCrashLogsOpen && (
                    <div class="max-h-48 overflow-auto border-t dm-border">
                      <table class="dm-table font-mono-tabular text-[10px]">
                        <tbody>
                          {preCrashLogs.map((entry, idx) => {
                            const st = LEVEL_STYLE[entry.level] ?? LEVEL_STYLE.I;
                            return (
                              <tr key={`${entry.timestamp}-${idx}`}>
                                <td class="whitespace-nowrap px-2 py-0.5 align-top dm-text-muted">
                                  {entry.timestamp}
                                </td>
                                <td class="px-1.5 py-0.5 align-top text-center">
                                  <span
                                    class={`inline-block rounded border px-1 py-0 text-[9px] font-bold ${st?.pill ?? "dm-badge-neutral"}`}
                                  >
                                    {entry.level}
                                  </span>
                                </td>
                                <td
                                  class="max-w-[140px] truncate px-2 py-0.5 align-top font-medium text-[var(--dm-accent-text)]"
                                  title={entry.tag}
                                >
                                  {entry.tag}
                                </td>
                                <td
                                  class={`px-2 py-0.5 align-top break-words whitespace-pre-wrap ${st?.row ?? "dm-text"}`}
                                >
                                  {entry.message}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Log Stream */}
      <div class="flex-1 overflow-auto bg-[var(--dm-surface)] p-2">
        {(data?.entries?.length ?? 0) === 0 ? (
          <div class="p-4">
            <EmptyState title={t("logs.emptyTitle")} description={t("logs.emptyDesc")} />
          </div>
        ) : (
          <table class="dm-table font-mono-tabular text-[11px]">
            <thead>
              <tr>
                <th class="w-36 px-2 py-1.5">{t("logs.colTime")}</th>
                <th class="w-12 px-1.5 py-1.5 text-center">{t("logs.colLvl")}</th>
                <th class="w-40 px-2 py-1.5">{t("logs.colTag")}</th>
                <th class="px-2 py-1.5">{t("logs.colMessage")}</th>
              </tr>
            </thead>
            <tbody>
              {data?.entries.map((entry, idx) => {
                const st = LEVEL_STYLE[entry.level] ?? LEVEL_STYLE.I;
                return (
                  <tr
                    key={`${entry.timestamp}-${idx}`}
                    class={
                      entry.level === "E" || entry.level === "F"
                        ? "bg-[var(--dm-danger-bg)]"
                        : undefined
                    }
                  >
                    <td class="whitespace-nowrap px-2 py-1 align-top dm-text-muted">
                      {entry.timestamp}
                    </td>
                    <td class="px-1.5 py-1 align-top text-center">
                      <span
                        class={`inline-block rounded border px-1.5 py-0.2 text-[10px] font-bold ${st?.pill ?? "dm-badge-neutral"}`}
                      >
                        {entry.level}
                      </span>
                    </td>
                    <td
                      class="max-w-[180px] truncate px-2 py-1 align-top font-medium text-[var(--dm-accent-text)]"
                      title={entry.tag}
                    >
                      {entry.tag}
                    </td>
                    <td
                      class={`px-2 py-1 align-top break-words whitespace-pre-wrap ${st?.row ?? "dm-text"}`}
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
    </div>
  );
}
