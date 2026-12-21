import { IconRefresh, IconSearch, IconTrash, IconX, IconZap } from "../../components/Icons";
import { EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import { type DroidXRayRpcClient, formatBytes } from "../../transport";
import { MockRulesPane } from "./MockRulesPane";
import { NetworkDetailPane } from "./NetworkDetailPane";
import { NetworkTrafficTable } from "./NetworkTrafficTable";
import { useNetworkWorkspace } from "./useNetworkWorkspace";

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
  const ws = useNetworkWorkspace({ rpc, networkTick, onMockCountChange, onToast });

  return (
    <div class="flex h-full flex-col overflow-hidden">
      {/* Toolbar */}
      <div class="dm-toolbar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div class="flex items-center gap-2">
          <div class="dm-segmented">
            <button
              type="button"
              onClick={() => ws.setSubView("traffic")}
              class={`dm-tab ${ws.subView === "traffic" ? "dm-tab-active" : ""}`}
            >
              {t("network.traffic", { count: ws.records.length })}
            </button>
            <button
              type="button"
              onClick={() => {
                ws.setSubView("mocks");
                void ws.fetchMockRules();
              }}
              class={`dm-tab ${ws.subView === "mocks" ? "dm-tab-active" : ""}`}
            >
              <IconZap size={12} class="text-[var(--dm-purple-dot)]" />
              {t("network.liveMocks", { count: ws.rules.length })}
            </button>
          </div>
          <span class="hidden font-mono-tabular text-[11px] dm-text-muted xl:inline">
            {t("network.ringBuffer", {
              used: formatBytes(ws.bufferInfo.used),
              max: formatBytes(ws.bufferInfo.max),
              total: ws.bufferInfo.total,
            })}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          {ws.subView === "traffic" && (
            <>
              <div class="relative">
                <IconSearch size={12} class="absolute left-2.5 top-2 dm-text-muted" />
                <input
                  type="text"
                  value={ws.urlFilter}
                  onInput={(e) => ws.setUrlFilter((e.currentTarget as HTMLInputElement).value)}
                  placeholder={t("network.filterUrl")}
                  class="dm-input w-44 py-1 pl-7 pr-6 font-mono-tabular text-xs"
                />
                {ws.urlFilter && (
                  <button
                    type="button"
                    onClick={() => ws.setUrlFilter("")}
                    aria-label={t("common.close")}
                    class="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
                  >
                    <IconX size={11} />
                  </button>
                )}
              </div>

              <select
                value={ws.methodFilter}
                onChange={(e) => ws.setMethodFilter((e.currentTarget as HTMLSelectElement).value)}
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
                  ws.onlyErrors ? "dm-chip dm-chip-active" : "dm-chip"
                }`}
              >
                <input
                  type="checkbox"
                  checked={ws.onlyErrors}
                  onChange={(e) => ws.setOnlyErrors((e.currentTarget as HTMLInputElement).checked)}
                  class="accent-[var(--dm-danger-dot)]"
                />
                {t("network.onlyErrors")}
              </label>

              <label
                class={`cursor-pointer px-2 py-1 text-[11px] ${
                  ws.autoRefresh ? "dm-chip dm-chip-active" : "dm-chip"
                }`}
              >
                <input
                  type="checkbox"
                  checked={ws.autoRefresh}
                  onChange={(e) => ws.setAutoRefresh((e.currentTarget as HTMLInputElement).checked)}
                  class="accent-[var(--dm-success-dot)]"
                />
                <span
                  class="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: ws.autoRefresh
                      ? "var(--dm-success-dot)"
                      : "var(--dm-neutral-dot)",
                  }}
                />
                {t("network.autoSse")}
              </label>

              <button
                type="button"
                onClick={ws.clearLocalView}
                title={t("network.clearView")}
                aria-label={t("network.clearView")}
                class="dm-btn p-1.5"
              >
                <IconTrash size={13} class="dm-text-muted" />
              </button>
            </>
          )}

          <button type="button" onClick={ws.refreshAll} class="dm-btn px-2.5 py-1 text-xs">
            <IconRefresh size={12} class={ws.loadingList ? "animate-spin" : ""} />
            {t("common.refresh")}
          </button>
        </div>
      </div>

      {ws.error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={ws.error} onDismiss={ws.clearError} />
        </div>
      )}

      {!ws.available ? (
        <div class="p-6">
          <EmptyState
            title={t("network.unavailableTitle")}
            description={ws.unavailableReason ?? t("network.unavailableDesc")}
          />
        </div>
      ) : ws.subView === "mocks" ? (
        <div class="flex-1 min-h-0 overflow-hidden">
          <MockRulesPane
            rules={ws.rules}
            initialDraft={ws.mockDraft}
            busy={ws.mockBusy}
            error={ws.mockError}
            onClearError={ws.clearMockError}
            onSaveRule={ws.saveRule}
            onDeleteRule={ws.deleteRule}
            onClearAll={ws.clearAllRules}
          />
        </div>
      ) : (
        <div class="flex-1 min-h-0 overflow-hidden">
          <SplitPane
            storageKey="network-traffic"
            defaultRatio={0.48}
            minFirstPx={280}
            minSecondPx={320}
            secondHidden={!ws.selectedId}
            first={
              <NetworkTrafficTable
                records={ws.records}
                selectedId={ws.selectedId}
                onSelect={(id) => void ws.selectRecord(id)}
                onClose={ws.closeDetail}
              />
            }
            second={
              <NetworkDetailPane
                detail={ws.detail}
                loading={ws.loadingDetail}
                loadingMore={ws.loadingMore}
                accumulatedBody={ws.accumulatedBody}
                onLoadNextChunk={() => void ws.loadNextChunk()}
                onCreateMockFromRequest={ws.createMockFromRequest}
                onClose={ws.closeDetail}
              />
            }
          />
        </div>
      )}
    </div>
  );
}
