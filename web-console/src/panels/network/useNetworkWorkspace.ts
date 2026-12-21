import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { useI18n } from "../../i18n";
import {
  type DroidXRayRpcClient,
  type MockRule,
  type MockRulesListResponse,
  type MockRuleUpsertResponse,
  type NetworkDetailResponse,
  type NetworkListResponse,
  type NetworkRecordSummary,
  tryPrettyJson,
} from "../../transport";
import type { MockRuleDraft } from "./MockRulesPane";
import { shortUrlPath } from "./NetworkTrafficTable";

export type NetworkSubView = "traffic" | "mocks";

/**
 * Stateful network traffic and live-mock workspace controller.
 * Encapsulates OkHttp traffic listing, SSE auto-refresh, chunked body reassembly,
 * stale detail-response suppression, and mock rule CRUD RPCs.
 */
export function useNetworkWorkspace({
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
  const [subView, setSubView] = useState<NetworkSubView>("traffic");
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

  // Monotonic sequence token discarding out-of-order `network_get_detail` responses
  // when the user rapidly steps across waterfall rows or closes the detail pane.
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
      // OkHttp may be absent; traffic list handles the unavailable state.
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

  const loadNextChunk = async () => {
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

  const createMockFromRequest = (req: NetworkDetailResponse, body: string) => {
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

  const saveRule = async (draft: MockRuleDraft) => {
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

  const deleteRule = async (ruleId: string) => {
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

  const clearAllRules = async () => {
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

  const clearLocalView = () => {
    setRecords([]);
    closeDetail();
  };

  const refreshAll = () => {
    void fetchList();
    void fetchMockRules();
  };

  return {
    subView,
    setSubView,
    autoRefresh,
    setAutoRefresh,
    urlFilter,
    setUrlFilter,
    methodFilter,
    setMethodFilter,
    onlyErrors,
    setOnlyErrors,
    records,
    available,
    unavailableReason,
    bufferInfo,
    loadingList,
    error,
    clearError: () => setError(null),
    selectedId,
    detail,
    accumulatedBody,
    loadingDetail,
    loadingMore,
    rules,
    mockDraft,
    mockBusy,
    mockError,
    clearMockError: () => setMockError(null),
    fetchMockRules,
    selectRecord,
    closeDetail,
    loadNextChunk,
    createMockFromRequest,
    saveRule,
    deleteRule,
    clearAllRules,
    clearLocalView,
    refreshAll,
  };
}
