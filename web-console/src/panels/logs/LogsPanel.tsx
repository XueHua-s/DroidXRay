import { useCallback, useEffect, useState } from "preact/hooks";
import {
  IconAlert,
  IconChevronDown,
  IconChevronRight,
  IconRefresh,
  IconSearch,
} from "../../components/Icons";
import { Badge, CopyButton, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import {
  type DroidMcpRpcClient,
  formatShortDateTime,
  type LogLevelCode,
  type LogsQueryResponse,
} from "../../transport";

const LEVELS: LogLevelCode[] = ["V", "D", "I", "W", "E"];

const LEVEL_STYLE: Record<string, { pill: string; row: string }> = {
  V: { pill: "border-zinc-700 bg-zinc-800/60 text-zinc-400", row: "text-zinc-400" },
  D: { pill: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300", row: "text-zinc-300" },
  I: { pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300", row: "text-zinc-200" },
  W: { pill: "border-amber-500/35 bg-amber-500/12 text-amber-300", row: "text-amber-200/95" },
  E: { pill: "border-rose-500/40 bg-rose-500/15 text-rose-300", row: "text-rose-200" },
  F: { pill: "border-rose-500/60 bg-rose-500/25 text-rose-200", row: "text-rose-100" },
};

export function LogsPanel({
  rpc,
  liveErrorCount,
  expandCrashSignal,
  onClearLiveErrors,
}: {
  rpc: DroidMcpRpcClient;
  liveErrorCount: number;
  expandCrashSignal: number;
  onClearLiveErrors: () => void;
}) {
  const [minLevel, setMinLevel] = useState<LogLevelCode>("I");
  const [tagContains, setTagContains] = useState("");
  const [messageContains, setMessageContains] = useState("");
  const [limit, setLimit] = useState(120);

  const [data, setData] = useState<LogsQueryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [crashExpanded, setCrashExpanded] = useState(false);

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
      setError(err instanceof Error ? err.message : "Failed to query single-PID logs");
    } finally {
      setLoading(false);
    }
  }, [rpc, minLevel, tagContains, messageContains, limit, onClearLiveErrors]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    if (expandCrashSignal > 0) {
      setCrashExpanded(true);
    }
  }, [expandCrashSignal]);

  const crash = data?.lastCrash ?? null;

  return (
    <div class="flex h-full flex-col overflow-hidden">
      {/* Filter Toolbar */}
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2633] bg-[#0e131b] px-3.5 py-2">
        <div class="flex items-center gap-1">
          <span class="mr-1 text-[11px] text-zinc-500">Min Level:</span>
          {LEVELS.map((lvl) => {
            const active = minLevel === lvl;
            const style = LEVEL_STYLE[lvl]?.pill ?? "";
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setMinLevel(lvl)}
                class={`rounded border px-2 py-0.5 font-mono-tabular text-xs font-semibold transition ${
                  active
                    ? `${style} ring-1 ring-white/25`
                    : "border-[#232c3b] bg-[#121721] text-zinc-500 hover:text-zinc-300"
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
            placeholder="Tag filter..."
            class="w-36 rounded border border-[#253042] bg-[#0a0c10] px-2.5 py-1 font-mono-tabular text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
          />

          <div class="relative">
            <IconSearch size={12} class="absolute left-2 top-2 text-zinc-500" />
            <input
              type="text"
              value={messageContains}
              onInput={(e) => setMessageContains((e.currentTarget as HTMLInputElement).value)}
              placeholder="Search message..."
              class="w-48 rounded border border-[#253042] bg-[#0a0c10] py-1 pl-7 pr-2 font-mono-tabular text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <select
            value={limit}
            onChange={(e) => setLimit(Number((e.currentTarget as HTMLSelectElement).value))}
            class="rounded border border-[#253042] bg-[#0a0c10] px-2 py-1 font-mono-tabular text-xs text-zinc-200"
          >
            {[50, 80, 120, 200].map((n) => (
              <option key={n} value={n}>
                {n} rows
              </option>
            ))}
          </select>

          {liveErrorCount > 0 && (
            <button
              type="button"
              onClick={() => void fetchLogs()}
              class="inline-flex items-center gap-1 rounded border border-rose-500/45 bg-rose-500/15 px-2 py-1 font-mono-tabular text-[11px] font-medium text-rose-200 hover:bg-rose-500/25"
            >
              +{liveErrorCount} new E log{liveErrorCount > 1 ? "s" : ""}
            </button>
          )}

          <button
            type="button"
            onClick={() => void fetchLogs()}
            class="inline-flex items-center gap-1 rounded border border-[#253042] bg-[#151b26] px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-500"
          >
            <IconRefresh size={12} class={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      {data && (
        <div class="flex items-center justify-between border-b border-[#1e2633] bg-[#0c1016] px-3.5 py-1 font-mono-tabular text-[10px] text-zinc-500">
          <span>
            Single-PID isolated stream · PID <strong class="text-zinc-300">{data.pid}</strong>
          </span>
          <span>
            Returned {data.returnedCount} / {data.matchedCount} matched ({data.bufferedCount}{" "}
            buffered)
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
        <div class="mx-3 mt-3 rounded-md border border-rose-500/40 bg-rose-500/8 overflow-hidden shrink-0">
          <div class="flex items-center justify-between gap-2 px-3 py-2">
            <button
              type="button"
              onClick={() => setCrashExpanded((v) => !v)}
              class="flex flex-1 items-center gap-2 min-w-0 text-left hover:opacity-90 focus:outline-none"
            >
              {crashExpanded ? (
                <IconChevronDown size={13} class="text-rose-300" />
              ) : (
                <IconChevronRight size={13} class="text-rose-300" />
              )}
              <IconAlert size={14} class="text-rose-400" />
              <span class="text-xs font-semibold text-rose-200">Last Uncaught Crash</span>
              <Badge tone="rose">{crash.threadName}</Badge>
              <span class="truncate font-mono-tabular text-xs text-rose-100">
                {crash.exceptionClass}
                {crash.message ? `: ${crash.message}` : ""}
              </span>
            </button>
            <div class="flex items-center gap-2 shrink-0">
              <span class="font-mono-tabular text-[10px] text-rose-300/80">
                {formatShortDateTime(crash.timestampMs)}
              </span>
              <CopyButton text={crash.stackTrace} label="Copy Stack" />
            </div>
          </div>

          {crashExpanded && (
            <pre class="max-h-56 overflow-auto border-t border-rose-500/25 bg-[#0a0c10] p-3 font-mono-tabular text-[11px] leading-relaxed text-rose-200/95">
              {crash.stackTrace}
            </pre>
          )}
        </div>
      )}

      {/* Log Stream */}
      <div class="flex-1 overflow-auto p-2">
        {(data?.entries?.length ?? 0) === 0 ? (
          <div class="p-4">
            <EmptyState
              title="No logs matched the current filters"
              description="Lower the minimum severity level (e.g. V or D) or clear the tag/message filters."
            />
          </div>
        ) : (
          <table class="w-full border-collapse text-left font-mono-tabular text-[11px]">
            <thead class="sticky top-0 z-10 border-b border-[#1e2633] bg-[#0e131b] text-[10px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th class="w-36 px-2 py-1.5">Time</th>
                <th class="w-12 px-1.5 py-1.5 text-center">Lvl</th>
                <th class="w-40 px-2 py-1.5">Tag</th>
                <th class="px-2 py-1.5">Message</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#151b25]">
              {data?.entries.map((entry, idx) => {
                const st = LEVEL_STYLE[entry.level] ?? LEVEL_STYLE.I;
                return (
                  <tr
                    key={`${entry.timestamp}-${idx}`}
                    class={`hover:bg-[#131924] ${entry.level === "E" || entry.level === "F" ? "bg-rose-500/5" : ""}`}
                  >
                    <td class="whitespace-nowrap px-2 py-1 align-top text-zinc-500">
                      {entry.timestamp}
                    </td>
                    <td class="px-1.5 py-1 align-top text-center">
                      <span
                        class={`inline-block rounded border px-1.5 py-0.2 text-[10px] font-bold ${st?.pill ?? ""}`}
                      >
                        {entry.level}
                      </span>
                    </td>
                    <td
                      class="max-w-[180px] truncate px-2 py-1 align-top text-cyan-300/90"
                      title={entry.tag}
                    >
                      {entry.tag}
                    </td>
                    <td
                      class={`px-2 py-1 align-top break-words whitespace-pre-wrap ${st?.row ?? ""}`}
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
