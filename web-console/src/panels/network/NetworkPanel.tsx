import { useCallback, useEffect, useState } from "preact/hooks";
import { IconRefresh, IconSearch, IconTrash, IconZap } from "../../components/Icons";
import { Badge, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import {
  type DroidMcpRpcClient,
  formatBytes,
  formatDuration,
  formatTime,
  type MockRule,
  type MockRulesListResponse,
  type MockRuleUpsertResponse,
  type NetworkDetailResponse,
  type NetworkListResponse,
  type NetworkRecordSummary,
  tryPrettyJson,
} from "../../transport";
import { type MockRuleDraft, MockRulesPane } from "./MockRulesPane";
import { NetworkDetailPane } from "./NetworkDetailPane";

type SubView = "traffic" | "mocks";

function statusClass(code: number | null): string {
  if (code === null || code >= 500) {
    return "text-rose-300";
  }
  if (code >= 400) {
    return "text-amber-300";
  }
  if (code >= 200 && code < 300) {
    return "text-emerald-300";
  }
  return "text-cyan-300";
}

function shortUrlPath(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

export function NetworkPanel({
  rpc,
  networkTick,
  onMockCountChange,
  onToast,
}: {
  rpc: DroidMcpRpcClient;
  networkTick: number;
  onMockCountChange: (count: number) => void;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
  const [subView, setSubView] = useState<SubView>("traffic");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [urlFilter, setUrlFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [onlyErrors, setOnlyErrors] = useState(false);

  const [records, setRecords] = useState<NetworkRecordSummary[]>([]);
  const [available, setAvailable] = useState(true);
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [bufferInfo, setBufferInfo] = useState({ used: 0, max: 4_194_304, total: 0 });
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<NetworkDetailResponse | null>(null);
  const [accumulatedBody, setAccumulatedBody] = useState("");
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [rules, setRules] = useState<MockRule[]>([]);
  const [mockDraft, setMockDraft] = useState<MockRuleDraft | null>(null);
  const [mockBusy, setMockBusy] = useState(false);
  const [mockError, setMockError] = useState<string | null>(null);

  const fetchList = useCallback(async () => {
    setLoadingList(true);
    try {
      const args: Record<string, unknown> = { limit: 50, onlyErrors };
      if (urlFilter.trim()) {
        args.urlContains = urlFilter.trim();
      }
      if (methodFilter) {
        args.method = methodFilter;
      }
      const res = await rpc.callTool<NetworkListResponse>("network_list_recent", args);
      setAvailable(res.available !== false);
      setUnavailableReason(res.reason ?? null);
      setRecords(res.records ?? []);
      setBufferInfo({
        used: res.bufferBytesUsed ?? 0,
        max: res.bufferBytesMax ?? 4_194_304,
        total: res.totalBuffered ?? 0,
      });
      onMockCountChange(res.activeMockCount ?? 0);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch network records");
    } finally {
      setLoadingList(false);
    }
  }, [rpc, urlFilter, methodFilter, onlyErrors, onMockCountChange]);

  const fetchMockRules = useCallback(async () => {
    try {
      const res = await rpc.callTool<MockRulesListResponse>("network_remove_mock_rules", {});
      const list = res.rules ?? [];
      setRules(list);
      onMockCountChange(list.length);
    } catch {
      // OkHttp may be absent; traffic list handles unavailable message.
    }
  }, [rpc, onMockCountChange]);

  useEffect(() => {
    void fetchList();
    void fetchMockRules();
  }, [fetchList, fetchMockRules]);

  useEffect(() => {
    if (networkTick > 0 && autoRefresh) {
      void fetchList();
      void fetchMockRules();
    }
  }, [networkTick, autoRefresh, fetchList, fetchMockRules]);

  const selectRecord = async (reqId: string) => {
    setSelectedId(reqId);
    setLoadingDetail(true);
    setDetail(null);
    setAccumulatedBody("");
    try {
      const res = await rpc.callTool<NetworkDetailResponse>("network_get_detail", {
        requestId: reqId,
        bodyOffset: 0,
        maxBodyLength: 20480,
      });
      setDetail(res);
      setAccumulatedBody(res.responseBody ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transaction detail");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleLoadNextChunk = async () => {
    if (!detail?.truncated || detail.nextBodyOffset === null) {
      return;
    }
    setLoadingMore(true);
    try {
      const next = await rpc.callTool<NetworkDetailResponse>("network_get_detail", {
        requestId: detail.requestId,
        bodyOffset: detail.nextBodyOffset,
        maxBodyLength: 20480,
      });
      setDetail(next);
      setAccumulatedBody((prev) => prev + (next.responseBody ?? ""));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load next response chunk");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleCreateMockFromRequest = (req: NetworkDetailResponse, body: string) => {
    const pretty = tryPrettyJson(body).formatted || '{"ok": true}';
    setMockDraft({
      ruleId: "",
      method: req.method || "ANY",
      urlPattern: shortUrlPath(req.url),
      statusCode: req.statusCode ?? 200,
      delayMs: 0,
      times: -1,
      headersText: JSON.stringify(
        { "Content-Type": req.contentType ?? "application/json" },
        null,
        2,
      ),
      responseBody: pretty,
    });
    setSubView("mocks");
  };

  const handleSaveRule = async (draft: MockRuleDraft) => {
    setMockBusy(true);
    setMockError(null);
    try {
      const parsedHeaders = draft.headersText.trim()
        ? (JSON.parse(draft.headersText) as Record<string, string>)
        : { "Content-Type": "application/json" };
      const args: Record<string, unknown> = {
        method: draft.method,
        urlPattern: draft.urlPattern.trim(),
        statusCode: draft.statusCode,
        delayMs: draft.delayMs,
        times: draft.times,
        responseHeaders: parsedHeaders,
        responseBody: draft.responseBody,
      };
      if (draft.ruleId.trim()) {
        args.ruleId = draft.ruleId.trim();
      }
      const res = await rpc.callTool<MockRuleUpsertResponse>("network_upsert_mock_rule", args);
      onToast(
        "success",
        `Mock rule ${res.rule.ruleId} active`,
        `${res.rule.method} ${res.rule.urlPattern}`,
      );
      await fetchMockRules();
    } catch (err) {
      setMockError(err instanceof Error ? err.message : "Failed to upsert mock rule");
    } finally {
      setMockBusy(false);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    setMockBusy(true);
    try {
      const res = await rpc.callTool<MockRulesListResponse>("network_remove_mock_rules", {
        ruleId,
      });
      setRules(res.rules ?? []);
      onMockCountChange((res.rules ?? []).length);
      onToast("info", `Removed mock rule ${ruleId}`);
    } catch (err) {
      setMockError(err instanceof Error ? err.message : "Failed to remove mock rule");
    } finally {
      setMockBusy(false);
    }
  };

  const handleClearAllRules = async () => {
    setMockBusy(true);
    try {
      const res = await rpc.callTool<MockRulesListResponse>("network_remove_mock_rules", {
        clearAll: true,
      });
      setRules(res.rules ?? []);
      onMockCountChange(0);
      onToast("info", "Cleared all mock rules");
    } catch (err) {
      setMockError(err instanceof Error ? err.message : "Failed to clear mock rules");
    } finally {
      setMockBusy(false);
    }
  };

  return (
    <div class="flex h-full flex-col overflow-hidden">
      {/* Toolbar */}
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2633] bg-[#0e131b] px-3.5 py-2">
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubView("traffic")}
            class={`rounded px-2.5 py-1 text-xs font-medium ${
              subView === "traffic"
                ? "border border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                : "text-zinc-400 hover:bg-[#161d29] hover:text-zinc-200"
            }`}
          >
            Traffic ({records.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubView("mocks");
              void fetchMockRules();
            }}
            class={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium ${
              subView === "mocks"
                ? "border border-violet-500/40 bg-violet-500/15 text-violet-200"
                : "text-zinc-400 hover:bg-[#161d29] hover:text-zinc-200"
            }`}
          >
            <IconZap size={12} />
            Live Mocks ({rules.length})
          </button>
          <span class="ml-2 hidden font-mono-tabular text-[11px] text-zinc-500 xl:inline">
            Ring: {formatBytes(bufferInfo.used)} / {formatBytes(bufferInfo.max)} ({bufferInfo.total}{" "}
            buffered)
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          {subView === "traffic" && (
            <>
              <div class="relative">
                <IconSearch size={12} class="absolute left-2 top-2 text-zinc-500" />
                <input
                  type="text"
                  value={urlFilter}
                  onInput={(e) => setUrlFilter((e.currentTarget as HTMLInputElement).value)}
                  placeholder="Filter URL..."
                  class="w-44 rounded border border-[#253042] bg-[#0a0c10] py-1 pl-7 pr-2 font-mono-tabular text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter((e.currentTarget as HTMLSelectElement).value)}
                class="rounded border border-[#253042] bg-[#0a0c10] px-2 py-1 font-mono-tabular text-xs text-zinc-200 focus:border-cyan-500 focus:outline-none"
              >
                <option value="">All Methods</option>
                {["GET", "POST", "PUT", "DELETE", "PATCH"].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <label class="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#253042] bg-[#131923] px-2 py-1 text-[11px] text-zinc-300">
                <input
                  type="checkbox"
                  checked={onlyErrors}
                  onChange={(e) => setOnlyErrors((e.currentTarget as HTMLInputElement).checked)}
                  class="accent-rose-500"
                />
                Errors (&ge;400)
              </label>

              <label class="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#253042] bg-[#131923] px-2 py-1 text-[11px] text-zinc-300">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh((e.currentTarget as HTMLInputElement).checked)}
                  class="accent-emerald-500"
                />
                <span
                  class={`h-1.5 w-1.5 rounded-full ${autoRefresh ? "bg-emerald-400" : "bg-zinc-600"}`}
                />
                Auto SSE
              </label>

              <button
                type="button"
                onClick={() => {
                  setRecords([]);
                  setSelectedId(null);
                  setDetail(null);
                }}
                title="Clear local view"
                class="rounded border border-[#253042] bg-[#131923] p-1 text-zinc-400 hover:text-zinc-200"
              >
                <IconTrash size={13} />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              void fetchList();
              void fetchMockRules();
            }}
            class="inline-flex items-center gap-1 rounded border border-[#253042] bg-[#151b26] px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-500"
          >
            <IconRefresh size={12} class={loadingList ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {!available ? (
        <div class="p-6">
          <EmptyState
            title="OkHttp Network Probe Unavailable"
            description={
              unavailableReason ??
              "Attach .addInterceptor(DroidMcpOkHttp.interceptor()) to your OkHttpClient.Builder to capture traffic and inject live mocks."
            }
          />
        </div>
      ) : subView === "mocks" ? (
        <div class="flex-1 overflow-hidden">
          <MockRulesPane
            rules={rules}
            initialDraft={mockDraft}
            busy={mockBusy}
            error={mockError}
            onClearError={() => setMockError(null)}
            onSaveRule={handleSaveRule}
            onDeleteRule={handleDeleteRule}
            onClearAll={handleClearAllRules}
          />
        </div>
      ) : (
        <div class="grid flex-1 overflow-hidden lg:grid-cols-12">
          {/* Waterfall Table */}
          <div class="overflow-y-auto border-r border-[#1e2633] lg:col-span-6">
            {records.length === 0 ? (
              <div class="p-6">
                <EmptyState
                  title="No HTTP transactions captured yet"
                  description="Trigger network requests in the Android app or verify DroidMcpOkHttp.interceptor() is installed on your OkHttpClient."
                />
              </div>
            ) : (
              <table class="w-full border-collapse text-left font-mono-tabular text-[11px]">
                <thead class="sticky top-0 z-10 border-b border-[#1e2633] bg-[#0e131b] text-[10px] uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th class="px-2.5 py-2">Status</th>
                    <th class="px-2 py-2">Method</th>
                    <th class="px-2 py-2">URL</th>
                    <th class="px-2 py-2 text-right">Time</th>
                    <th class="px-2.5 py-2 text-right">Size</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#171d28]">
                  {records.map((rec) => {
                    const selected = rec.requestId === selectedId;
                    return (
                      <tr
                        key={rec.requestId}
                        onClick={() => void selectRecord(rec.requestId)}
                        class={`cursor-pointer transition ${
                          selected
                            ? "bg-cyan-500/12 text-zinc-100"
                            : "hover:bg-[#131924] text-zinc-300"
                        }`}
                      >
                        <td class={`px-2.5 py-1.5 font-semibold ${statusClass(rec.statusCode)}`}>
                          <div class="flex items-center gap-1">
                            <span>{rec.statusCode ?? "ERR"}</span>
                            {rec.mocked && <Badge tone="violet">M</Badge>}
                          </div>
                        </td>
                        <td class="px-2 py-1.5 text-zinc-400">{rec.method}</td>
                        <td class="max-w-[260px] truncate px-2 py-1.5" title={rec.url}>
                          <div>{shortUrlPath(rec.url)}</div>
                          <div class="text-[10px] text-zinc-500">{formatTime(rec.timestampMs)}</div>
                        </td>
                        <td class="px-2 py-1.5 text-right text-zinc-400">
                          {formatDuration(rec.durationMs)}
                        </td>
                        <td class="px-2.5 py-1.5 text-right text-zinc-400">
                          {formatBytes(rec.responseBytes)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Detail Inspector */}
          <div class="overflow-hidden lg:col-span-6">
            <NetworkDetailPane
              detail={detail}
              loading={loadingDetail}
              loadingMore={loadingMore}
              accumulatedBody={accumulatedBody}
              onLoadNextChunk={() => void handleLoadNextChunk()}
              onCreateMockFromRequest={handleCreateMockFromRequest}
            />
          </div>
        </div>
      )}
    </div>
  );
}
