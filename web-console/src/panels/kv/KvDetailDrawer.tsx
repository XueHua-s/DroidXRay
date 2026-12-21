import { useEffect } from "preact/hooks";
import { IconEdit, IconTrash, IconX } from "../../components/Icons";
import { JsonCodeBlock } from "../../components/JsonCodeBlock";
import { Badge, CopyButton } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { KvEngine, KvEntry } from "../../transport";

export function kvEntryValueText(entry: KvEntry): string {
  if (
    entry.typeHint === "raw_mmkv" &&
    entry.value === null &&
    entry.candidates?.utf8 !== undefined &&
    entry.candidates?.utf8 !== null
  ) {
    return entry.candidates.utf8;
  }
  if (Array.isArray(entry.value)) {
    return JSON.stringify(entry.value, null, 2);
  }
  if (entry.value === null || entry.value === undefined) {
    return "";
  }
  return String(entry.value);
}

function getCandidateRows(entry: KvEntry): [string, string][] {
  const c = entry.candidates;
  if (!c) {
    return [];
  }
  const rows: [string, string][] = [];
  if (c.utf8 !== undefined && c.utf8 !== null) rows.push(["utf8", c.utf8]);
  if (c.bool !== undefined && c.bool !== null) rows.push(["bool", String(c.bool)]);
  if (c.int32 !== undefined && c.int32 !== null) rows.push(["int32", String(c.int32)]);
  if (c.int64 !== undefined && c.int64 !== null) rows.push(["int64", String(c.int64)]);
  if (c.float !== undefined && c.float !== null) rows.push(["float", String(c.float)]);
  if (c.double !== undefined && c.double !== null) rows.push(["double", String(c.double)]);
  return rows;
}

export function KvDetailDrawer({
  engine,
  storeName,
  entry,
  saving,
  escapeEnabled,
  onEdit,
  onRemove,
  onClose,
}: {
  engine: KvEngine;
  storeName: string;
  entry: KvEntry;
  saving: boolean;
  escapeEnabled: boolean;
  onEdit: (entry: KvEntry) => void;
  onRemove: (key: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    if (!escapeEnabled) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [escapeEnabled, onClose]);

  const isRawMmkv = entry.typeHint === "raw_mmkv";
  const valueText = kvEntryValueText(entry);
  const candidates = getCandidateRows(entry);

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-surface)]">
      {/* Header */}
      <div class="dm-toolbar flex items-start justify-between gap-2 px-3.5 py-2.5">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="break-all font-mono-tabular text-xs font-semibold dm-text">
              {entry.key}
            </span>
            <Badge tone={isRawMmkv ? "purple" : "info"}>
              {isRawMmkv ? "raw_mmkv" : entry.valueType}
            </Badge>
            {entry.rawByteLength !== undefined && entry.rawByteLength !== null && (
              <Badge tone="neutral">{entry.rawByteLength} B</Badge>
            )}
          </div>
          <div class="mt-0.5 font-mono-tabular text-[10px] dm-text-muted">
            {engine} / {storeName}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title={t("common.close")}
          aria-label={t("common.close")}
          class="dm-btn-ghost shrink-0 p-1"
        >
          <IconX size={14} />
        </button>
      </div>

      {/* Quick Actions */}
      <div class="dm-subbar flex flex-wrap items-center gap-1.5 border-b px-3.5 py-2">
        <CopyButton text={entry.key} label={`${t("common.copy")} ${t("kv.colKey")}`} />
        <CopyButton text={valueText} label={`${t("common.copy")} ${t("kv.value")}`} />
        <button
          type="button"
          onClick={() => onEdit(entry)}
          class="dm-btn-primary px-2.5 py-1 text-[11px]"
        >
          <IconEdit size={11} />
          <span>{t("common.edit")}</span>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => onRemove(entry.key)}
          class="dm-btn-danger px-2.5 py-1 text-[11px]"
        >
          <IconTrash size={11} />
          <span>{t("common.delete")}</span>
        </button>
      </div>

      {/* Body */}
      <div class="flex-1 overflow-y-auto p-3.5 space-y-4">
        <div>
          <JsonCodeBlock
            text={valueText || (entry.value === null ? t("kv.rawBytes") : "")}
            maxHeight="max-h-96"
          />
        </div>

        {candidates.length > 0 && (
          <div class="space-y-1.5">
            <div class="dm-section-title">{t("kv.mmkvCandidates")}</div>
            <div class="overflow-hidden rounded-lg border dm-border bg-[var(--dm-subtle)] divide-y divide-[var(--dm-border)]">
              {candidates.map(([label, val]) => (
                <div
                  key={label}
                  class="flex items-start justify-between gap-2 px-2.5 py-1.5 font-mono-tabular text-[11px]"
                >
                  <div class="flex min-w-0 items-start gap-2">
                    <span class="w-12 shrink-0 font-semibold text-[var(--dm-purple-text)]">
                      {label}
                    </span>
                    <span class="break-all dm-text">{val}</span>
                  </div>
                  <CopyButton text={val} class="shrink-0 py-0.5 text-[10px]" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
