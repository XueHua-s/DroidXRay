import { IconSearch, IconX } from "../../components/Icons";
import { JsonCodeBlock } from "../../components/JsonCodeBlock";
import { Badge, CopyButton } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { type LogEntry, tryPrettyJson } from "../../transport";

export const LEVEL_STYLE: Record<string, { pill: string; row: string }> = {
  V: { pill: "dm-badge-neutral", row: "dm-text-muted" },
  D: { pill: "dm-badge-info", row: "dm-text-secondary" },
  I: { pill: "dm-badge-success", row: "dm-text" },
  W: { pill: "dm-badge-warning", row: "text-[var(--dm-warning-text)]" },
  E: { pill: "dm-badge-danger", row: "text-[var(--dm-danger-text)]" },
  F: { pill: "dm-badge-danger", row: "text-[var(--dm-danger-text)] font-medium" },
};

export function formatLogLine(entry: LogEntry): string {
  return `${entry.timestamp} ${entry.pid}/${entry.tid} ${entry.level}/${entry.tag}: ${entry.message}`;
}

export function LogDetailPane({
  entry,
  onFilterByTag,
  onClose,
}: {
  entry: LogEntry;
  onFilterByTag: (tag: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const st = LEVEL_STYLE[entry.level] ?? LEVEL_STYLE.I;
  const { isJson } = tryPrettyJson(entry.message);
  const fullLine = formatLogLine(entry);

  return (
    <div class="dm-app flex h-full flex-col overflow-hidden">
      <div class="dm-toolbar flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div class="flex min-w-0 items-center gap-2">
          <span
            class={`inline-block shrink-0 rounded border px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold ${st?.pill ?? "dm-badge-neutral"}`}
          >
            {entry.level}
          </span>
          <span
            class="truncate font-mono-tabular text-xs font-semibold text-[var(--dm-accent-text)]"
            title={entry.tag}
          >
            {entry.tag}
          </span>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFilterByTag(entry.tag)}
            title={t("logs.filterByTagTitle", { tag: entry.tag })}
            class="dm-btn px-2 py-1 text-[11px]"
          >
            <IconSearch size={11} class="dm-text-muted" />
            <span>{t("logs.filterTag")}</span>
          </button>
          <CopyButton text={fullLine} />
          <button
            type="button"
            onClick={onClose}
            title={`${t("common.close")} (Esc)`}
            aria-label={t("common.close")}
            class="dm-btn-ghost p-1"
          >
            <IconX size={14} />
          </button>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto p-3.5 space-y-3">
        <dl class="grid grid-cols-2 gap-2 rounded-lg border border-[var(--dm-border)] bg-[var(--dm-surface)] p-2.5 font-mono-tabular text-[11px]">
          <div>
            <dt class="text-[10px] uppercase tracking-wider dm-text-muted">{t("logs.colTime")}</dt>
            <dd class="mt-0.5 dm-text">{entry.timestamp}</dd>
          </div>
          <div>
            <dt class="text-[10px] uppercase tracking-wider dm-text-muted">PID / TID</dt>
            <dd class="mt-0.5 dm-text">
              {entry.pid} / {entry.tid}
            </dd>
          </div>
          <div class="col-span-2 flex items-center justify-between gap-2 border-t border-[var(--dm-border)] pt-2">
            <div class="min-w-0">
              <dt class="text-[10px] uppercase tracking-wider dm-text-muted">{t("logs.colTag")}</dt>
              <dd class="mt-0.5 break-all font-medium text-[var(--dm-accent-text)]">{entry.tag}</dd>
            </div>
            <Badge tone="neutral">
              {t("logs.colLvl")}: {entry.level}
            </Badge>
          </div>
        </dl>

        {isJson ? (
          <JsonCodeBlock text={entry.message} maxHeight="max-h-[60vh]" />
        ) : (
          <div>
            <div class="mb-1.5 flex items-center justify-between">
              <span class="font-mono-tabular text-[10px] uppercase tracking-wider dm-text-muted">
                {t("logs.colMessage")}
              </span>
              <CopyButton text={entry.message} />
            </div>
            <pre
              class={`dm-code max-h-[60vh] overflow-auto p-3 font-mono-tabular text-[11px] leading-relaxed whitespace-pre-wrap break-words ${st?.row ?? "dm-text"}`}
            >
              {entry.message}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
