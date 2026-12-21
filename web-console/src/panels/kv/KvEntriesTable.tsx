import { useState } from "preact/hooks";
import { IconCheck, IconCopy, IconEdit, IconTrash } from "../../components/Icons";
import { Badge, EmptyState } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import {
  copyTextToClipboard,
  type KvEngine,
  type KvEntriesResponse,
  type KvEntry,
  type KvStoreDescriptor,
} from "../../transport";
import { kvEntryValueText } from "./KvDetailDrawer";

export function entryTypeTag(entry: KvEntry): string {
  return entry.typeHint === "raw_mmkv" ? "raw_mmkv" : entry.valueType;
}

function renderCandidateChips(entry: KvEntry) {
  const c = entry.candidates;
  if (!c) {
    return null;
  }
  const items: [string, string][] = [];
  if (c.utf8 !== undefined && c.utf8 !== null) items.push(["utf8", `"${c.utf8}"`]);
  if (c.bool !== undefined && c.bool !== null) items.push(["bool", String(c.bool)]);
  if (c.int32 !== undefined && c.int32 !== null) items.push(["i32", String(c.int32)]);
  if (c.int64 !== undefined && c.int64 !== null) items.push(["i64", String(c.int64)]);
  if (c.float !== undefined && c.float !== null) items.push(["f32", String(c.float)]);
  if (c.double !== undefined && c.double !== null) items.push(["f64", String(c.double)]);
  if (items.length === 0) {
    return null;
  }
  return (
    <div class="mt-1 flex flex-wrap gap-1">
      {items.slice(0, 4).map(([label, val]) => (
        <span
          key={label}
          class="inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono-tabular text-[10px] dm-badge-purple"
        >
          <span class="shrink-0 whitespace-nowrap font-semibold opacity-75">{label}:</span>
          <span class="max-w-[140px] truncate">{val}</span>
        </span>
      ))}
    </div>
  );
}

export function KvEntriesTable({
  engine,
  storeName,
  selectedDescriptor,
  entriesRes,
  allEntriesCount,
  visibleEntries,
  typeCounts,
  typeFilter,
  selectedKey,
  saving,
  offset,
  limit,
  onTypeFilterChange,
  onSelectKey,
  onEditEntry,
  onRequestRemoveKey,
  onOffsetChange,
}: {
  engine: KvEngine;
  storeName: string;
  selectedDescriptor: KvStoreDescriptor | null;
  entriesRes: KvEntriesResponse | null;
  allEntriesCount: number;
  visibleEntries: KvEntry[];
  typeCounts: [string, number][];
  typeFilter: string;
  selectedKey: string | null;
  saving: boolean;
  offset: number;
  limit: number;
  onTypeFilterChange: (next: string) => void;
  onSelectKey: (key: string | null) => void;
  onEditEntry: (entry: KvEntry) => void;
  onRequestRemoveKey: (key: string) => void;
  onOffsetChange: (nextOffset: number) => void;
}) {
  const { t } = useI18n();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleQuickCopy = async (e: MouseEvent, entry: KvEntry) => {
    e.stopPropagation();
    const ok = await copyTextToClipboard(kvEntryValueText(entry));
    if (ok) {
      setCopiedKey(entry.key);
      setTimeout(() => setCopiedKey((prev) => (prev === entry.key ? null : prev)), 1400);
    }
  };

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-surface)]">
      {typeCounts.length > 1 && (
        <div class="dm-subbar flex flex-wrap items-center gap-1 border-b px-3 py-1.5">
          <button
            type="button"
            onClick={() => onTypeFilterChange("ALL")}
            class={`dm-chip px-2 py-0.5 font-mono-tabular text-[10px] ${
              typeFilter === "ALL" ? "dm-chip-active font-semibold" : ""
            }`}
          >
            {t("kv.allTypes")} ({allEntriesCount})
          </button>
          {typeCounts.map(([tag, count]) => (
            <button
              key={tag}
              type="button"
              onClick={() => onTypeFilterChange(tag)}
              class={`dm-chip px-2 py-0.5 font-mono-tabular text-[10px] ${
                typeFilter === tag ? "dm-chip-active font-semibold" : ""
              }`}
            >
              {tag} ({count})
            </button>
          ))}
        </div>
      )}

      <div class="flex-1 overflow-auto">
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
        ) : visibleEntries.length === 0 ? (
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
                <th class="min-w-[124px] w-[30%] whitespace-nowrap px-3 py-2 font-semibold">
                  {t("kv.colKey")}
                </th>
                <th class="w-24 whitespace-nowrap px-2 py-2 font-semibold">{t("kv.colType")}</th>
                <th class="min-w-[150px] whitespace-nowrap px-2 py-2 font-semibold">
                  {t("kv.colValue")}
                </th>
                <th class="w-24 whitespace-nowrap px-2.5 py-2 text-right font-semibold">
                  {t("kv.colActions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleEntries.map((entry) => {
                const isRawMmkv = entry.typeHint === "raw_mmkv";
                const isSelected = selectedKey === entry.key;
                return (
                  <tr
                    key={entry.key}
                    onClick={() => onSelectKey(isSelected ? null : entry.key)}
                    class={`cursor-pointer ${isSelected ? "dm-row-selected" : ""}`}
                  >
                    <td class="min-w-[124px] px-3 py-2 align-top font-semibold dm-text break-words">
                      {entry.key}
                    </td>
                    <td class="px-2 py-2 align-top">
                      <Badge tone={isRawMmkv ? "purple" : "info"}>
                        {isRawMmkv ? "raw_mmkv" : entry.valueType}
                      </Badge>
                      {entry.rawByteLength !== undefined && entry.rawByteLength !== null && (
                        <div class="mt-0.5 text-[10px] dm-text-muted">{entry.rawByteLength} B</div>
                      )}
                    </td>
                    <td class="px-2 py-2 align-top dm-text-secondary break-all">
                      <div
                        class={`line-clamp-2 ${
                          entry.value === null || entry.value === undefined || entry.value === ""
                            ? "italic dm-text-muted"
                            : "dm-text"
                        }`}
                      >
                        {Array.isArray(entry.value)
                          ? JSON.stringify(entry.value)
                          : entry.value === null || entry.value === undefined
                            ? t("kv.rawBytes")
                            : entry.value === ""
                              ? t("common.empty")
                              : String(entry.value)}
                      </div>
                      {isRawMmkv && renderCandidateChips(entry)}
                    </td>
                    <td class="px-2.5 py-2 align-top text-right">
                      <div class="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => void handleQuickCopy(e, entry)}
                          title={`${t("common.copy")} ${t("kv.value")}`}
                          aria-label={`${t("common.copy")} ${t("kv.value")}`}
                          class="dm-btn p-1"
                        >
                          {copiedKey === entry.key ? (
                            <IconCheck size={12} class="text-[var(--dm-success-dot)]" />
                          ) : (
                            <IconCopy size={12} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditEntry(entry);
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
                          onClick={(e) => {
                            e.stopPropagation();
                            onRequestRemoveKey(entry.key);
                          }}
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

      {entriesRes && (
        <div class="dm-subbar flex items-center justify-between border-t px-3.5 py-1.5 font-mono-tabular text-[11px]">
          <span>
            {t("kv.showingKeys", {
              shown: visibleEntries.length,
              total: entriesRes.totalKeys,
              offset: entriesRes.offset,
            })}
          </span>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              disabled={offset <= 0}
              onClick={() => onOffsetChange(Math.max(0, offset - limit))}
              class="dm-btn px-2 py-0.5 text-[11px]"
            >
              {t("common.prev")}
            </button>
            <button
              type="button"
              disabled={!entriesRes.hasMore}
              onClick={() => onOffsetChange(offset + limit)}
              class="dm-btn px-2 py-0.5 text-[11px]"
            >
              {t("common.next")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
