import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { IconEdit, IconPlus, IconRefresh, IconSearch, IconTrash } from "../../components/Icons";
import { Badge, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import { type TranslationKey, useI18n } from "../../i18n";
import type {
  DroidXRayRpcClient,
  KvEngine,
  KvEntriesResponse,
  KvEntry,
  KvStoreDescriptor,
  KvStoresResponse,
  KvValueType,
} from "../../transport";
import { KvEntryModal } from "./KvEntryModal";

const ENGINE_META: { id: KvEngine; labelKey: TranslationKey }[] = [
  { id: "SP", labelKey: "kv.sp" },
  { id: "DATASTORE", labelKey: "kv.datastore" },
  { id: "MMKV", labelKey: "kv.mmkv" },
];

function renderCandidateChips(entry: KvEntry) {
  const c = entry.candidates;
  if (!c) {
    return null;
  }
  const items: [string, string][] = [];
  if (c.utf8 !== undefined && c.utf8 !== null) {
    items.push(["utf8", `"${c.utf8}"`]);
  }
  if (c.bool !== undefined && c.bool !== null) {
    items.push(["bool", String(c.bool)]);
  }
  if (c.int32 !== undefined && c.int32 !== null) {
    items.push(["i32", String(c.int32)]);
  }
  if (c.int64 !== undefined && c.int64 !== null) {
    items.push(["i64", String(c.int64)]);
  }
  if (c.float !== undefined && c.float !== null) {
    items.push(["f32", String(c.float)]);
  }
  if (c.double !== undefined && c.double !== null) {
    items.push(["f64", String(c.double)]);
  }
  if (items.length === 0) {
    return null;
  }
  return (
    <div class="mt-1.5 flex flex-wrap gap-1">
      {items.map(([label, val]) => (
        <span
          key={label}
          class="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono-tabular text-[10px] dm-badge-purple"
        >
          <span class="font-semibold opacity-75">{label}:</span>
          <span>{val}</span>
        </span>
      ))}
    </div>
  );
}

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
  const [stores, setStores] = useState<KvStoreDescriptor[]>([]);
  const [engine, setEngine] = useState<KvEngine>(initialTarget?.engine ?? "SP");
  const [storeName, setStoreName] = useState<string>(initialTarget?.storeName ?? "");
  const [keyContains, setKeyContains] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 100;

  const [entriesRes, setEntriesRes] = useState<KvEntriesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KvEntry | null>(null);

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
    }
  }, [initialTarget]);

  const engineStores = useMemo(() => stores.filter((s) => s.engine === engine), [stores, engine]);

  useEffect(() => {
    if (engineStores.length === 0) {
      setStoreName("");
      setEntriesRes(null);
      return;
    }
    if (!engineStores.some((s) => s.storeName === storeName)) {
      const firstAvail = engineStores.find((s) => s.available) ?? engineStores[0];
      if (firstAvail) {
        setStoreName(firstAvail.storeName);
        setOffset(0);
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

  const handleRemoveKey = async (key: string) => {
    setSaving(true);
    try {
      await rpc.callTool("kv_mutate_entry", {
        engine,
        storeName,
        action: "REMOVE",
        key,
      });
      onToast("info", t("kv.removedToast", { key }));
      await loadEntries();
      await loadStores();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("kv.removeFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleClearStore = async () => {
    if (!storeName) {
      return;
    }
    if (!window.confirm(t("kv.confirmClear", { engine, storeName }))) {
      return;
    }
    setSaving(true);
    try {
      await rpc.callTool("kv_mutate_entry", {
        engine,
        storeName,
        action: "CLEAR_STORE",
      });
      onToast("info", t("kv.clearedToast", { storeName }));
      await loadEntries();
      await loadStores();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("kv.clearFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-bg)]">
      {/* Engine Tabs + Store Controls */}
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
          <select
            value={storeName}
            onChange={(e) => {
              setStoreName((e.currentTarget as HTMLSelectElement).value);
              setOffset(0);
            }}
            class="dm-input max-w-[220px] px-2.5 py-1 font-mono-tabular text-xs"
          >
            {engineStores.length === 0 ? (
              <option value="">{t("kv.noStores")}</option>
            ) : (
              engineStores.map((s) => (
                <option key={s.storeName} value={s.storeName}>
                  {s.storeName}
                  {s.entryCount !== null ? ` (${s.entryCount})` : ""}
                  {!s.available ? ` ${t("kv.unavailableTag")}` : ""}
                </option>
              ))
            )}
          </select>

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
              class="dm-input w-44 py-1 pl-7 pr-2 font-mono-tabular text-xs"
            />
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
            onClick={() => void handleClearStore()}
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

      {/* Main Table */}
      <div class="flex-1 overflow-y-auto bg-[var(--dm-surface)]">
        {!storeName ? (
          <div class="p-6">
            <EmptyState
              title={t("kv.noStoresTitle", { engine })}
              description={
                engine === "DATASTORE"
                  ? t("kv.datastoreHint")
                  : engine === "MMKV"
                    ? t("kv.mmkvHint")
                    : t("kv.spHint")
              }
            />
          </div>
        ) : selectedDescriptor && !selectedDescriptor.available ? (
          <div class="p-6">
            <EmptyState
              title={t("kv.storeUnavailableTitle", { engine, storeName })}
              description={selectedDescriptor.note ?? t("kv.storeUnavailableDesc")}
            />
          </div>
        ) : (entriesRes?.entries?.length ?? 0) === 0 ? (
          <div class="p-6">
            <EmptyState
              title={t("kv.noMatchTitle")}
              description={t("kv.noMatchDesc", { storeName })}
            />
          </div>
        ) : (
          <table class="dm-table font-mono-tabular text-[11px]">
            <thead>
              <tr>
                <th class="w-1/4 px-3.5 py-2 font-semibold">{t("kv.colKey")}</th>
                <th class="w-32 px-2.5 py-2 font-semibold">{t("kv.colType")}</th>
                <th class="px-2.5 py-2 font-semibold">{t("kv.colValue")}</th>
                <th class="w-24 px-3 py-2 text-right font-semibold">{t("kv.colActions")}</th>
              </tr>
            </thead>
            <tbody>
              {entriesRes?.entries.map((entry) => {
                const isRawMmkv = entry.typeHint === "raw_mmkv";
                return (
                  <tr key={entry.key}>
                    <td class="px-3.5 py-2 align-top font-semibold dm-text break-all">
                      {entry.key}
                    </td>
                    <td class="px-2.5 py-2 align-top">
                      <Badge tone={isRawMmkv ? "purple" : "info"}>
                        {isRawMmkv ? "raw_mmkv" : entry.valueType}
                      </Badge>
                      {entry.rawByteLength !== undefined && entry.rawByteLength !== null && (
                        <div class="mt-0.5 text-[10px] dm-text-muted">{entry.rawByteLength} B</div>
                      )}
                    </td>
                    <td class="px-2.5 py-2 align-top dm-text-secondary break-all">
                      <div
                        class={
                          entry.value === null || entry.value === undefined
                            ? "italic dm-text-muted"
                            : "dm-text"
                        }
                      >
                        {Array.isArray(entry.value)
                          ? JSON.stringify(entry.value)
                          : entry.value === null || entry.value === undefined
                            ? t("kv.rawBytes")
                            : String(entry.value)}
                      </div>
                      {isRawMmkv && renderCandidateChips(entry)}
                    </td>
                    <td class="px-3 py-2 align-top text-right">
                      <div class="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEntry(entry);
                            setModalOpen(true);
                          }}
                          title={t("kv.editKey")}
                          aria-label={t("kv.editKey")}
                          class="dm-btn p-1"
                        >
                          <IconEdit size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleRemoveKey(entry.key)}
                          title={t("kv.removeKey")}
                          aria-label={t("kv.removeKey")}
                          class="dm-btn-danger p-1"
                        >
                          <IconTrash size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Footer */}
      {entriesRes && (
        <div class="dm-subbar flex items-center justify-between border-t px-3.5 py-1.5 font-mono-tabular text-[11px]">
          <span>
            {t("kv.showingKeys", {
              shown: entriesRes.entries.length,
              total: entriesRes.totalKeys,
              offset: entriesRes.offset,
            })}
          </span>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              disabled={offset <= 0}
              onClick={() => setOffset(Math.max(0, offset - limit))}
              class="dm-btn px-2 py-0.5 text-[11px]"
            >
              {t("common.prev")}
            </button>
            <button
              type="button"
              disabled={!entriesRes.hasMore}
              onClick={() => setOffset(offset + limit)}
              class="dm-btn px-2 py-0.5 text-[11px]"
            >
              {t("common.next")}
            </button>
          </div>
        </div>
      )}

      <KvEntryModal
        open={modalOpen}
        engine={engine}
        storeName={storeName}
        entry={editingEntry}
        saving={saving}
        onSave={handleSaveEntry}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
