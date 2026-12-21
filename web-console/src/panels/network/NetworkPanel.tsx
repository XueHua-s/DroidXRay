import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { IconRefresh, IconSearch, IconTrash, IconX, IconZap } from "../../components/Icons";
import { EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import {
  type DroidXRayRpcClient,
  formatBytes,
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
import { NetworkTrafficTable, shortUrlPath } from "./NetworkTrafficTable";

type SubView = "traffic" | "mocks";

export function NetworkPanel({
  rpc,
  networkTick,
  onMockCountChange,
  onToast,
}: {
  rpc: DroidXRayRpcClient;
  networkTick: number;
  onMockCountChange: (count: number) => void;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
  const { t } = useI18n();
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
  const detailSeqRef = useRef(0);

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
      setError(err instanceof Error ? err.message : t("network.fetchFailed"));
    } finally {
      setLoadingList(false);
    }
  }, [rpc, urlFilter, methodFilter, onlyErrors, onMockCountChange, t]);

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

  const selectRecord = useCallback(
    async (reqId: string) => {
      const seq = ++detailSeqRef.current;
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
        if (seq !== detailSeqRef.current) {
          return;
        }
        setDetail(res);
        setAccumulatedBody(res.responseBody ?? "");
      } catch (err) {
        if (seq === detailSeqRef.current) {
          setError(err instanceof Error ? err.message : t("network.detailFailed"));
        }
      } finally {
        if (seq === detailSeqRef.current) {
          setLoadingDetail(false);
        }
      }
    },
    [rpc, t],
  );

  const closeDetail = useCallback(() => {
    detailSeqRef.current++;
    setSelectedId(null);
    setDetail(null);
    setAccumulatedBody("");
    setLoadingDetail(false);
  }, []);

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
      setError(err instanceof Error ? err.message : t("network.chunkFailed"));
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
        t("mock.ruleActiveToast", { ruleId: res.rule.ruleId }),
        `${res.rule.method} ${res.rule.urlPattern}`,
      );
      await fetchMockRules();
    } catch (err) {
      setMockError(err instanceof Error ? err.message : t("mock.upsertFailed"));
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
      onToast("info", t("mock.ruleRemovedToast", { ruleId }));
    } catch (err) {
      setMockError(err instanceof Error ? err.message : t("mock.removeFailed"));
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
      onToast("info", t("mock.rulesClearedToast"));
    } catch (err) {
      setMockError(err instanceof Error ? err.message : t("mock.clearFailed"));
    } finally {
      setMockBusy(false);
    }
  };

  return (
    <div class="flex h-full flex-col overflow-hidden">
      {/* Toolbar */}
      <div class="dm-toolbar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div class="flex items-center gap-2">
          <div class="dm-segmented">
            <button
              type="button"
              onClick={() => setSubView("traffic")}
              class={`dm-tab ${subView === "traffic" ? "dm-tab-active" : ""}`}
            >
              {t("network.traffic", { count: records.length })}
            </button>
            <button
              type="button"
              onClick={() => {
                setSubView("mocks");
                void fetchMockRules();
              }}
              class={`dm-tab ${subView === "mocks" ? "dm-tab-active" : ""}`}
            >
              <IconZap size={12} class="text-[var(--dm-purple-dot)]" />
              {t("network.liveMocks", { count: rules.length })}
            </button>
          </div>
          <span class="hidden font-mono-tabular text-[11px] dm-text-muted xl:inline">
            {t("network.ringBuffer", {
              used: formatBytes(bufferInfo.used),
              max: formatBytes(bufferInfo.max),
              total: bufferInfo.total,
            })}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          {subView === "traffic" && (
            <>
              <div class="relative">
                <IconSearch size={12} class="absolute left-2.5 top-2 dm-text-muted" />
                <input
                  type="text"
                  value={urlFilter}
                  onInput={(e) => setUrlFilter((e.currentTarget as HTMLInputElement).value)}
                  placeholder={t("network.filterUrl")}
                  class="dm-input w-44 py-1 pl-7 pr-6 font-mono-tabular text-xs"
                />
                {urlFilter && (
                  <button
                    type="button"
                    onClick={() => setUrlFilter("")}
                    aria-label={t("common.close")}
                    class="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
                  >
                    <IconX size={11} />
                  </button>
                )}
              </div>

              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter((e.currentTarget as HTMLSelectElement).value)}
                class="dm-input px-2 py-1 font-mono-tabular text-xs"
              >
                <option value="">{t("network.allMethods")}</option>
                {["GET", "POST", "PUT", "DELETE", "PATCH"].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <label
                class={`cursor-pointer px-2 py-1 text-[11px] ${
                  onlyErrors ? "dm-chip dm-chip-active" : "dm-chip"
                }`}
              >
                <input
                  type="checkbox"
                  checked={onlyErrors}
                  onChange={(e) => setOnlyErrors((e.currentTarget as HTMLInputElement).checked)}
                  class="accent-[var(--dm-danger-dot)]"
                />
                {t("network.onlyErrors")}
              </label>

              <label
                class={`cursor-pointer px-2 py-1 text-[11px] ${
                  autoRefresh ? "dm-chip dm-chip-active" : "dm-chip"
                }`}
              >
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh((e.currentTarget as HTMLInputElement).checked)}
                  class="accent-[var(--dm-success-dot)]"
                />
                <span
                  class="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: autoRefresh
                      ? "var(--dm-success-dot)"
                      : "var(--dm-neutral-dot)",
                  }}
                />
                {t("network.autoSse")}
              </label>

              <button
                type="button"
                onClick={() => {
                  setRecords([]);
                  closeDetail();
                }}
                title={t("network.clearView")}
                aria-label={t("network.clearView")}
                class="dm-btn p-1.5"
              >
                <IconTrash size={13} class="dm-text-muted" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              void fetchList();
              void fetchMockRules();
            }}
            class="dm-btn px-2.5 py-1 text-xs"
          >
            <IconRefresh size={12} class={loadingList ? "animate-spin" : ""} />
            {t("common.refresh")}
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
            title={t("network.unavailableTitle")}
            description={unavailableReason ?? t("network.unavailableDesc")}
          />
        </div>
      ) : subView === "mocks" ? (
        <div class="flex-1 min-h-0 overflow-hidden">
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
        <div class="flex-1 min-h-0 overflow-hidden">
          <SplitPane
            storageKey="network-traffic"
            defaultRatio={0.48}
            minFirstPx={280}
            minSecondPx={320}
            secondHidden={!selectedId}
            first={
              <NetworkTrafficTable
                records={records}
                selectedId={selectedId}
                onSelect={(id) => void selectRecord(id)}
                onClose={closeDetail}
              />
            }
            second={
              <NetworkDetailPane
                detail={detail}
                loading={loadingDetail}
                loadingMore={loadingMore}
                accumulatedBody={accumulatedBody}
                onLoadNextChunk={() => void handleLoadNextChunk()}
                onCreateMockFromRequest={handleCreateMockFromRequest}
                onClose={closeDetail}
              />
            }
          />
        </div>
      )}
    </div>
  );
}
