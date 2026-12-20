import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { IconEdit, IconPlus, IconRefresh, IconSearch, IconTrash } from "../../components/Icons";
import { Badge, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import type {
  DroidMcpRpcClient,
  KvEngine,
  KvEntriesResponse,
  KvEntry,
  KvStoreDescriptor,
  KvStoresResponse,
  KvValueType,
} from "../../transport";
import { KvEntryModal } from "./KvEntryModal";

const ENGINE_META: { id: KvEngine; label: string }[] = [
  { id: "SP", label: "SharedPreferences" },
  { id: "DATASTORE", label: "Preferences DataStore" },
  { id: "MMKV", label: "Tencent MMKV" },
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
  return (
    <div class="mt-1 flex flex-wrap gap-1">
      {items.map(([label, val]) => (
        <span
          key={label}
          class="rounded border border-violet-500/25 bg-violet-500/10 px-1.5 py-0.5 font-mono-tabular text-[10px] text-violet-200"
        >
          <span class="text-violet-400">{label}:</span> {val}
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
  rpc: DroidMcpRpcClient;
  initialTarget?: { engine: KvEngine; storeName: string } | null;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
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
      setError(err instanceof Error ? err.message : "Failed to list KV stores");
    } finally {
      setLoading(false);
    }
  }, [rpc]);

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
      setError(err instanceof Error ? err.message : "Failed to read KV entries");
    } finally {
      setLoading(false);
    }
  }, [rpc, engine, storeName, keyContains, offset, selectedDescriptor]);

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
      onToast("success", `Saved ${engine}/${storeName}`, `${key} (${valueType})`);
      await loadEntries();
      await loadStores();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to write KV entry");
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
      onToast("info", `Removed key "${key}"`);
      await loadEntries();
      await loadStores();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove key");
    } finally {
      setSaving(false);
    }
  };

  const handleClearStore = async () => {
    if (!storeName) {
      return;
    }
    if (!window.confirm(`Clear ALL keys in ${engine} store "${storeName}"?`)) {
      return;
    }
    setSaving(true);
    try {
      await rpc.callTool("kv_mutate_entry", {
        engine,
        storeName,
        action: "CLEAR_STORE",
      });
      onToast("info", `Cleared store ${storeName}`);
      await loadEntries();
      await loadStores();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear store");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="flex h-full flex-col overflow-hidden">
      {/* Engine Tabs + Store Controls */}
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2633] bg-[#0e131b] px-3.5 py-2">
        <div class="flex items-center gap-1.5">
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
                class={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium ${
                  active
                    ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                    : "text-zinc-400 hover:bg-[#161d29] hover:text-zinc-200"
                }`}
              >
                <span>{item.label}</span>
                <span class="font-mono-tabular text-[10px] opacity-75">({count})</span>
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
            class="max-w-[220px] rounded border border-[#253042] bg-[#0a0c10] px-2.5 py-1 font-mono-tabular text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
          >
            {engineStores.length === 0 ? (
              <option value="">No stores</option>
            ) : (
              engineStores.map((s) => (
                <option key={s.storeName} value={s.storeName}>
                  {s.storeName}
                  {s.entryCount !== null ? ` (${s.entryCount})` : ""}
                  {!s.available ? " [unavailable]" : ""}
                </option>
              ))
            )}
          </select>

          <div class="relative">
            <IconSearch size={12} class="absolute left-2 top-2 text-zinc-500" />
            <input
              type="text"
              value={keyContains}
              onInput={(e) => {
                setKeyContains((e.currentTarget as HTMLInputElement).value);
                setOffset(0);
              }}
              placeholder="Search key..."
              class="w-40 rounded border border-[#253042] bg-[#0a0c10] py-1 pl-7 pr-2 font-mono-tabular text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={!storeName || !selectedDescriptor?.available}
            onClick={() => {
              setEditingEntry(null);
              setModalOpen(true);
            }}
            class="inline-flex items-center gap-1 rounded border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <IconPlus size={12} />
            Add Key
          </button>

          <button
            type="button"
            disabled={!storeName || !selectedDescriptor?.available || saving}
            onClick={() => void handleClearStore()}
            class="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
          >
            Clear Store
          </button>

          <button
            type="button"
            onClick={() => {
              void loadStores();
              void loadEntries();
            }}
            class="rounded border border-[#253042] bg-[#151b26] p-1 text-zinc-300 hover:border-zinc-500"
            title="Refresh KV store"
          >
            <IconRefresh size={13} class={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {/* Main Table */}
      <div class="flex-1 overflow-y-auto">
        {!storeName ? (
          <div class="p-6">
            <EmptyState
              title={`No ${engine} stores available`}
              description={
                engine === "DATASTORE"
                  ? 'Register Preferences DataStore instances with DroidMcpDataStore.register("name", dataStore).'
                  : engine === "MMKV"
                    ? "Ensure MMKV is on the classpath and initialized by the host app."
                    : "No SharedPreferences XML files discovered yet."
              }
            />
          </div>
        ) : selectedDescriptor && !selectedDescriptor.available ? (
          <div class="p-6">
            <EmptyState
              title={`${engine} store "${storeName}" is unavailable`}
              description={selectedDescriptor.note ?? "Engine dependency not initialized."}
            />
          </div>
        ) : (entriesRes?.entries?.length ?? 0) === 0 ? (
          <div class="p-6">
            <EmptyState
              title="No keys match current filter"
              description={`Store "${storeName}" has 0 matching entries.`}
            />
          </div>
        ) : (
          <table class="w-full border-collapse text-left font-mono-tabular text-[11px]">
            <thead class="sticky top-0 z-10 border-b border-[#1e2633] bg-[#0e131b] text-[10px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th class="w-1/4 px-3.5 py-2">Key</th>
                <th class="w-28 px-2.5 py-2">Type</th>
                <th class="px-2.5 py-2">Value / MMKV Multi-View Candidates</th>
                <th class="w-24 px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#171d28]">
              {entriesRes?.entries.map((entry) => {
                const isRawMmkv = entry.typeHint === "raw_mmkv";
                return (
                  <tr key={entry.key} class="hover:bg-[#131924]">
                    <td class="px-3.5 py-2 align-top font-semibold text-zinc-100 break-all">
                      {entry.key}
                    </td>
                    <td class="px-2.5 py-2 align-top">
                      <Badge tone={isRawMmkv ? "violet" : "cyan"}>
                        {isRawMmkv ? "raw_mmkv" : entry.valueType}
                      </Badge>
                      {entry.rawByteLength !== undefined && entry.rawByteLength !== null && (
                        <div class="mt-0.5 text-[10px] text-zinc-500">{entry.rawByteLength} B</div>
                      )}
                    </td>
                    <td class="px-2.5 py-2 align-top text-zinc-200 break-all">
                      <div>
                        {Array.isArray(entry.value)
                          ? JSON.stringify(entry.value)
                          : entry.value === null || entry.value === undefined
                            ? "(raw bytes)"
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
                          title="Edit key"
                          class="rounded border border-[#2a3444] bg-[#151b26] p-1 text-zinc-300 hover:border-emerald-500/50 hover:text-emerald-200"
                        >
                          <IconEdit size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleRemoveKey(entry.key)}
                          title="Remove key"
                          class="rounded border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20"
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
        <div class="flex items-center justify-between border-t border-[#1e2633] bg-[#0e131b] px-3.5 py-1.5 font-mono-tabular text-[11px] text-zinc-400">
          <span>
            Showing {entriesRes.entries.length} of {entriesRes.totalKeys} keys (offset{" "}
            {entriesRes.offset})
          </span>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              disabled={offset <= 0}
              onClick={() => setOffset(Math.max(0, offset - limit))}
              class="rounded border border-[#253042] bg-[#141a24] px-2 py-0.5 text-zinc-300 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={!entriesRes.hasMore}
              onClick={() => setOffset(offset + limit)}
              class="rounded border border-[#253042] bg-[#141a24] px-2 py-0.5 text-zinc-300 disabled:opacity-40"
            >
              Next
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
