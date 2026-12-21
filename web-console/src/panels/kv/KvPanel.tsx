import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { IconPlus, IconRefresh, IconSearch, IconX } from "../../components/Icons";
import { ConfirmModal, ErrorBanner } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { type TranslationKey, useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import type {
  DroidXRayRpcClient,
  KvEngine,
  KvEntriesResponse,
  KvEntry,
  KvStoreDescriptor,
  KvStoresResponse,
  KvValueType,
} from "../../transport";
import { KvDetailDrawer } from "./KvDetailDrawer";
import { entryTypeTag, KvEntriesTable } from "./KvEntriesTable";
import { KvEntryModal } from "./KvEntryModal";
import { KvStoreSidebar } from "./KvStoreSidebar";

const ENGINE_META: { id: KvEngine; labelKey: TranslationKey }[] = [
  { id: "SP", labelKey: "kv.sp" },
  { id: "DATASTORE", labelKey: "kv.datastore" },
  { id: "MMKV", labelKey: "kv.mmkv" },
];

type KvConfirm = { kind: "clearStore" } | { kind: "removeKey"; key: string };

export function KvPanel({
  rpc,
  initialTarget,
  onToast,
}: {
  rpc: DroidXRayRpcClient;
  initialTarget?: { engine: KvEngine; storeName: string } | null;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
  const { locale, t } = useI18n();
  const [stores, setStores] = useState<KvStoreDescriptor[]>([]);
  const [engine, setEngine] = useState<KvEngine>(initialTarget?.engine ?? "SP");
  const [storeName, setStoreName] = useState<string>(initialTarget?.storeName ?? "");
  const [keyContains, setKeyContains] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const limit = 100;

  const [entriesRes, setEntriesRes] = useState<KvEntriesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KvEntry | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<KvConfirm | null>(null);

  const loadStores = useCallback(async () => {
    setLoading(true);
    try {
      const res = await rpc.callTool<KvStoresResponse>("kv_list_stores_and_keys", {});
      setStores(res.stores ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("kv.listFailed"));
    } finally {
      setLoading(false);
    }
  }, [rpc, t]);

  useEffect(() => {
    void loadStores();
  }, [loadStores]);

  useEffect(() => {
    if (initialTarget) {
      setEngine(initialTarget.engine);
      setStoreName(initialTarget.storeName);
      setOffset(0);
      setSelectedKey(null);
      setTypeFilter("ALL");
    }
  }, [initialTarget]);

  const engineStores = useMemo(() => stores.filter((s) => s.engine === engine), [stores, engine]);

  useEffect(() => {
    if (engineStores.length === 0) {
      setStoreName("");
      setEntriesRes(null);
      setSelectedKey(null);
      return;
    }
    if (!engineStores.some((s) => s.storeName === storeName)) {
      const firstAvail = engineStores.find((s) => s.available) ?? engineStores[0];
      if (firstAvail) {
        setStoreName(firstAvail.storeName);
        setOffset(0);
        setSelectedKey(null);
        setTypeFilter("ALL");
      }
    }
  }, [engineStores, storeName]);

  const selectedDescriptor = useMemo(
    () => engineStores.find((s) => s.storeName === storeName) ?? null,
    [engineStores, storeName],
  );

  const loadEntries = useCallback(async () => {
    if (!storeName || (selectedDescriptor && !selectedDescriptor.available)) {
      setEntriesRes(null);
      return;
    }
    setLoading(true);
    try {
      const args: Record<string, unknown> = { engine, storeName, limit, offset };
      if (keyContains.trim()) {
        args.keyContains = keyContains.trim();
      }
      const res = await rpc.callTool<KvEntriesResponse>("kv_list_stores_and_keys", args);
      setEntriesRes(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("kv.readFailed"));
    } finally {
      setLoading(false);
    }
  }, [rpc, engine, storeName, keyContains, offset, selectedDescriptor, t]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const allEntries = entriesRes?.entries ?? [];

  const typeCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of allEntries) {
      const tag = entryTypeTag(entry);
      map.set(tag, (map.get(tag) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [allEntries]);

  const visibleEntries = useMemo(
    () =>
      typeFilter === "ALL" ? allEntries : allEntries.filter((e) => entryTypeTag(e) === typeFilter),
    [allEntries, typeFilter],
  );

  const selectedEntry = useMemo(
    () => (selectedKey ? (allEntries.find((e) => e.key === selectedKey) ?? null) : null),
    [allEntries, selectedKey],
  );

  const handleSaveEntry = async (key: string, valueType: KvValueType, value: unknown) => {
    setSaving(true);
    try {
      await rpc.callTool("kv_mutate_entry", {
        engine,
        storeName,
        action: "SET",
        key,
        valueType,
        value,
      });
      setModalOpen(false);
      onToast("success", t("kv.savedToast", { engine, storeName }), `${key} (${valueType})`);
      await loadEntries();
      await loadStores();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("kv.writeFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPending = async () => {
    if (!pendingConfirm || !storeName) {
      return;
    }
    setSaving(true);
    try {
      if (pendingConfirm.kind === "clearStore") {
        await rpc.callTool("kv_mutate_entry", { engine, storeName, action: "CLEAR_STORE" });
        setSelectedKey(null);
        onToast("info", t("kv.clearedToast", { storeName }));
      } else {
        await rpc.callTool("kv_mutate_entry", {
          engine,
          storeName,
          action: "REMOVE",
          key: pendingConfirm.key,
        });
        if (selectedKey === pendingConfirm.key) {
          setSelectedKey(null);
        }
        onToast("info", t("kv.removedToast", { key: pendingConfirm.key }));
      }
      setPendingConfirm(null);
      await loadEntries();
      await loadStores();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pendingConfirm.kind === "clearStore"
            ? t("kv.clearFailed")
            : t("kv.removeFailed"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-bg)]">
      {/* Engine Tabs + Key Controls */}
      <div class="dm-toolbar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div class="dm-segmented">
          {ENGINE_META.map((item) => {
            const count = stores.filter((s) => s.engine === item.id && s.available).length;
            const active = engine === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setEngine(item.id);
                  setOffset(0);
                  setSelectedKey(null);
                  setTypeFilter("ALL");
                }}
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
              value={keyContains}
              onInput={(e) => {
                setKeyContains((e.currentTarget as HTMLInputElement).value);
                setOffset(0);
              }}
              placeholder={t("kv.searchKey")}
              class="dm-input w-48 py-1 pl-7 pr-6 font-mono-tabular text-xs"
            />
            {keyContains && (
              <button
                type="button"
                onClick={() => {
                  setKeyContains("");
                  setOffset(0);
                }}
                aria-label={t("common.close")}
                class="absolute right-1.5 top-1.5 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
              >
                <IconX size={11} />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!storeName || !selectedDescriptor?.available}
            onClick={() => {
              setEditingEntry(null);
              setModalOpen(true);
            }}
            class="dm-btn-primary px-2.5 py-1 text-xs"
          >
            <IconPlus size={12} />
            <span>{t("kv.addKey")}</span>
          </button>

          <button
            type="button"
            disabled={!storeName || !selectedDescriptor?.available || saving}
            onClick={() => setPendingConfirm({ kind: "clearStore" })}
            class="dm-btn-danger px-2.5 py-1 text-[11px]"
          >
            {t("kv.clearStore")}
          </button>

          <button
            type="button"
            onClick={() => {
              void loadStores();
              void loadEntries();
            }}
            class="dm-btn p-1.5"
            title={t("kv.refreshTitle")}
            aria-label={t("kv.refreshTitle")}
          >
            <IconRefresh size={13} class={loading ? "animate-spin text-[var(--dm-accent)]" : ""} />
          </button>
        </div>
      </div>

      {error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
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
              engine={engine}
              stores={engineStores}
              selectedStore={storeName}
              loading={loading}
              onSelectStore={(next) => {
                setStoreName(next);
                setOffset(0);
                setSelectedKey(null);
                setTypeFilter("ALL");
              }}
              onRefresh={() => {
                void loadStores();
                void loadEntries();
              }}
            />
          }
          second={
            <SplitPane
              storageKey="kv-detail"
              defaultRatio={0.58}
              minFirstPx={280}
              minSecondPx={260}
              secondHidden={!selectedEntry}
              first={
                <KvEntriesTable
                  engine={engine}
                  storeName={storeName}
                  selectedDescriptor={selectedDescriptor}
                  entriesRes={entriesRes}
                  allEntriesCount={allEntries.length}
                  visibleEntries={visibleEntries}
                  typeCounts={typeCounts}
                  typeFilter={typeFilter}
                  selectedKey={selectedKey}
                  saving={saving}
                  offset={offset}
                  limit={limit}
                  onTypeFilterChange={setTypeFilter}
                  onSelectKey={setSelectedKey}
                  onEditEntry={(entry) => {
                    setEditingEntry(entry);
                    setModalOpen(true);
                  }}
                  onRequestRemoveKey={(key) => setPendingConfirm({ kind: "removeKey", key })}
                  onOffsetChange={setOffset}
                />
              }
              second={
                selectedEntry ? (
                  <KvDetailDrawer
                    engine={engine}
                    storeName={storeName}
                    entry={selectedEntry}
                    saving={saving}
                    escapeEnabled={!modalOpen && pendingConfirm === null}
                    onEdit={(entry) => {
                      setEditingEntry(entry);
                      setModalOpen(true);
                    }}
                    onRemove={(key) => setPendingConfirm({ kind: "removeKey", key })}
                    onClose={() => setSelectedKey(null)}
                  />
                ) : null
              }
            />
          }
        />
      </div>

      <KvEntryModal
        open={modalOpen}
        engine={engine}
        storeName={storeName}
        entry={editingEntry}
        saving={saving}
        onSave={handleSaveEntry}
        onClose={() => setModalOpen(false)}
      />

      <ConfirmModal
        open={pendingConfirm !== null}
        danger
        busy={saving}
        title={pendingConfirm?.kind === "clearStore" ? t("kv.clearStore") : t("kv.removeKey")}
        description={
          pendingConfirm?.kind === "clearStore"
            ? t("kv.confirmClear", { engine, storeName })
            : pendingConfirm
              ? ml(locale, "confirmRemoveKey", {
                  key: pendingConfirm.key,
                  engine,
                  store: storeName,
                })
              : ""
        }
        confirmLabel={
          pendingConfirm?.kind === "clearStore" ? t("kv.clearStore") : t("common.delete")
        }
        onConfirm={handleConfirmPending}
        onClose={() => setPendingConfirm(null)}
      />
    </div>
  );
}
