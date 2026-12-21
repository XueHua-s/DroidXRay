import { IconPlus, IconRefresh, IconSearch, IconX } from "../../components/Icons";
import { ConfirmModal } from "../../components/Modal";
import { ErrorBanner } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { type TranslationKey, useI18n } from "../../i18n";
import type { DroidXRayRpcClient, KvEngine } from "../../transport";
import { KvDetailDrawer } from "./KvDetailDrawer";
import { KvEntriesTable } from "./KvEntriesTable";
import { KvEntryModal } from "./KvEntryModal";
import { KvStoreSidebar } from "./KvStoreSidebar";
import { useKvWorkspace } from "./useKvWorkspace";

const ENGINE_META: { id: KvEngine; labelKey: TranslationKey }[] = [
  { id: "SP", labelKey: "kv.sp" },
  { id: "DATASTORE", labelKey: "kv.datastore" },
  { id: "MMKV", labelKey: "kv.mmkv" },
];

export function KvPanel({
  rpc,
  initialTarget,
  onToast,
}: {
  rpc: DroidXRayRpcClient;
  initialTarget?: { engine: KvEngine; storeName: string } | null;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
  const { t } = useI18n();
  const ws = useKvWorkspace({ rpc, initialTarget, onToast });

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-bg)]">
      {/* Engine Tabs + Key Controls */}
      <div class="dm-toolbar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div class="dm-segmented">
          {ENGINE_META.map((item) => {
            const count = ws.stores.filter((s) => s.engine === item.id && s.available).length;
            const active = ws.engine === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => ws.selectEngine(item.id)}
                class={`dm-tab ${active ? "dm-tab-active" : ""}`}
              >
                <span>{t(item.labelKey)}</span>
                <span class="font-mono-tabular text-[10px] dm-text-muted">({count})</span>
              </button>
            );
          })}
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="relative">
            <IconSearch
              size={12}
              class="pointer-events-none absolute left-2.5 top-2 dm-text-muted"
            />
            <input
              type="text"
              value={ws.keyContains}
              onInput={(e) => ws.setKeyContains((e.currentTarget as HTMLInputElement).value)}
              placeholder={t("kv.searchKey")}
              class="dm-input w-48 py-1 pl-7 pr-6 font-mono-tabular text-xs"
            />
            {ws.keyContains && (
              <button
                type="button"
                onClick={() => ws.setKeyContains("")}
                aria-label={t("common.close")}
                class="absolute right-1.5 top-1.5 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
              >
                <IconX size={11} />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!ws.storeName || !ws.selectedDescriptor?.available}
            onClick={ws.openAddModal}
            class="dm-btn-primary px-2.5 py-1 text-xs"
          >
            <IconPlus size={12} />
            <span>{t("kv.addKey")}</span>
          </button>

          <button
            type="button"
            disabled={!ws.storeName || !ws.selectedDescriptor?.available || ws.saving}
            onClick={() => ws.setPendingConfirm({ kind: "clearStore" })}
            class="dm-btn-danger px-2.5 py-1 text-[11px]"
          >
            {t("kv.clearStore")}
          </button>

          <button
            type="button"
            onClick={ws.refreshAll}
            class="dm-btn p-1.5"
            title={t("kv.refreshTitle")}
            aria-label={t("kv.refreshTitle")}
          >
            <IconRefresh
              size={13}
              class={ws.loading ? "animate-spin text-[var(--dm-accent)]" : ""}
            />
          </button>
        </div>
      </div>

      {ws.error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={ws.error} onDismiss={ws.clearError} />
        </div>
      )}

      <div class="min-h-0 flex-1 overflow-hidden">
        <SplitPane
          storageKey="kv-stores"
          defaultFirstPx={210}
          minFirstPx={165}
          maxFirstPx={340}
          collapsibleFirst
          first={
            <KvStoreSidebar
              engine={ws.engine}
              stores={ws.engineStores}
              selectedStore={ws.storeName}
              loading={ws.loading}
              onSelectStore={ws.selectStore}
              onRefresh={ws.refreshAll}
            />
          }
          second={
            <SplitPane
              storageKey="kv-detail"
              defaultRatio={0.58}
              minFirstPx={280}
              minSecondPx={260}
              secondHidden={!ws.selectedEntry}
              first={
                <KvEntriesTable
                  engine={ws.engine}
                  storeName={ws.storeName}
                  selectedDescriptor={ws.selectedDescriptor}
                  entriesRes={ws.entriesRes}
                  allEntriesCount={ws.allEntriesCount}
                  visibleEntries={ws.visibleEntries}
                  typeCounts={ws.typeCounts}
                  typeFilter={ws.typeFilter}
                  selectedKey={ws.selectedKey}
                  saving={ws.saving}
                  offset={ws.offset}
                  limit={ws.limit}
                  onTypeFilterChange={ws.setTypeFilter}
                  onSelectKey={ws.setSelectedKey}
                  onEditEntry={ws.openEditModal}
                  onRequestRemoveKey={(key) => ws.setPendingConfirm({ kind: "removeKey", key })}
                  onOffsetChange={ws.setOffset}
                />
              }
              second={
                ws.selectedEntry ? (
                  <KvDetailDrawer
                    engine={ws.engine}
                    storeName={ws.storeName}
                    entry={ws.selectedEntry}
                    saving={ws.saving}
                    escapeEnabled={!ws.modalOpen && ws.pendingConfirm === null}
                    onEdit={ws.openEditModal}
                    onRemove={(key) => ws.setPendingConfirm({ kind: "removeKey", key })}
                    onClose={() => ws.setSelectedKey(null)}
                  />
                ) : null
              }
            />
          }
        />
      </div>

      <KvEntryModal
        open={ws.modalOpen}
        engine={ws.engine}
        storeName={ws.storeName}
        entry={ws.editingEntry}
        saving={ws.saving}
        onSave={ws.saveEntry}
        onClose={() => ws.setModalOpen(false)}
      />

      <ConfirmModal
        open={ws.pendingConfirm !== null}
        danger
        busy={ws.saving}
        title={ws.pendingConfirm?.kind === "clearStore" ? t("kv.clearStore") : t("kv.removeKey")}
        description={
          ws.pendingConfirm?.kind === "clearStore"
            ? t("kv.confirmClear", { engine: ws.engine, storeName: ws.storeName })
            : ws.pendingConfirm
              ? t("kv.confirmRemoveKey", {
                  key: ws.pendingConfirm.key,
                  engine: ws.engine,
                  store: ws.storeName,
                })
              : ""
        }
        confirmLabel={
          ws.pendingConfirm?.kind === "clearStore" ? t("kv.clearStore") : t("common.delete")
        }
        onConfirm={ws.confirmPending}
        onClose={() => ws.setPendingConfirm(null)}
      />
    </div>
  );
}
