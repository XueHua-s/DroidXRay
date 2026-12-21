import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { useI18n } from "../../i18n";
import type {
  DroidXRayRpcClient,
  KvEngine,
  KvEntriesResponse,
  KvEntry,
  KvStoreDescriptor,
  KvStoresResponse,
  KvValueType,
} from "../../transport";
import { entryTypeTag } from "./KvEntriesTable";

export type KvConfirm = { kind: "clearStore" } | { kind: "removeKey"; key: string };

const PAGE_LIMIT = 100;

/**
 * Stateful Key-Value workspace controller across SharedPreferences, Preferences DataStore,
 * and Tencent MMKV. Encapsulates store discovery, engine-switch store fallback, client-side
 * type facets, entry CRUD RPCs, and modal/confirmation state.
 */
export function useKvWorkspace({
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
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);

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
      const args: Record<string, unknown> = { engine, storeName, limit: PAGE_LIMIT, offset };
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

  const selectEngine = (next: KvEngine) => {
    setEngine(next);
    setOffset(0);
    setSelectedKey(null);
    setTypeFilter("ALL");
  };

  const selectStore = (next: string) => {
    setStoreName(next);
    setOffset(0);
    setSelectedKey(null);
    setTypeFilter("ALL");
  };

  const openAddModal = () => {
    setEditingEntry(null);
    setModalOpen(true);
  };

  const openEditModal = (entry: KvEntry) => {
    setEditingEntry(entry);
    setModalOpen(true);
  };

  const refreshAll = () => {
    void loadStores();
    void loadEntries();
  };

  const saveEntry = async (key: string, valueType: KvValueType, value: unknown) => {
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

  const confirmPending = async () => {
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

  return {
    stores,
    engine,
    selectEngine,
    storeName,
    selectStore,
    engineStores,
    selectedDescriptor,
    keyContains,
    setKeyContains: (next: string) => {
      setKeyContains(next);
      setOffset(0);
    },
    typeFilter,
    setTypeFilter,
    selectedKey,
    setSelectedKey,
    selectedEntry,
    offset,
    setOffset,
    limit: PAGE_LIMIT,
    entriesRes,
    allEntriesCount: allEntries.length,
    typeCounts,
    visibleEntries,
    loading,
    saving,
    error,
    clearError: () => setError(null),
    modalOpen,
    setModalOpen,
    editingEntry,
    openAddModal,
    openEditModal,
    pendingConfirm,
    setPendingConfirm,
    refreshAll,
    saveEntry,
    confirmPending,
  };
}
