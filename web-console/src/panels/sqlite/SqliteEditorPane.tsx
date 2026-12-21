import {
  IconChevronsDownUp,
  IconChevronsUpDown,
  IconDownload,
  IconPlay,
} from "../../components/Icons";
import { Badge, ErrorBanner } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { SqliteMutationResponse } from "../../transport";

export type SqlMode = "query" | "mutation";

export function SqliteEditorPane({
  mode,
  onModeChange,
  selectedDb,
  sqlText,
  onSqlTextChange,
  allowFullTableMutation,
  onAllowFullTableMutationChange,
  loading,
  mutating,
  error,
  onDismissError,
  mutationResult,
  runShortcut,
  collapsed,
  onToggleCollapse,
  onExportDb,
  onExecute,
}: {
  mode: SqlMode;
  onModeChange: (next: SqlMode) => void;
  selectedDb: string | null;
  sqlText: string;
  onSqlTextChange: (next: string) => void;
  allowFullTableMutation: boolean;
  onAllowFullTableMutationChange: (next: boolean) => void;
  loading: boolean;
  mutating: boolean;
  error: string | null;
  onDismissError: () => void;
  mutationResult: SqliteMutationResponse | null;
  runShortcut: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onExportDb: () => void;
  onExecute: () => void;
}) {
  const { t } = useI18n();
  const collapseLabel = collapsed ? t("sqlite.expandSql") : t("sqlite.collapseSql");
  const sqlPreview = sqlText.replace(/\s+/g, " ").trim();

  return (
    <div
      class={`dm-toolbar flex flex-col bg-[var(--dm-surface)] ${
        collapsed ? "overflow-hidden px-3 py-1.5" : "h-full gap-2 overflow-y-auto p-3"
      }`}
    >
      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <div class="dm-segmented">
            <button
              type="button"
              onClick={() => onModeChange("query")}
              class={`dm-tab ${mode === "query" ? "dm-tab-active" : ""}`}
            >
              {t("sqlite.readOnlyQuery")}
            </button>
            <button
              type="button"
              onClick={() => onModeChange("mutation")}
              class={`dm-tab ${
                mode === "mutation" ? "dm-tab-active text-[var(--dm-warning-text)]" : ""
              }`}
            >
              {t("sqlite.mutation")}
            </button>
          </div>
          {selectedDb && <Badge tone="neutral">{selectedDb}</Badge>}
          {selectedDb && (
            <button
              type="button"
              onClick={onExportDb}
              class="dm-btn px-2 py-1 text-[11px]"
              title={t("sqlite.exportDb")}
            >
              <IconDownload size={11} />
              <span>{t("sqlite.exportDb")}</span>
            </button>
          )}
        </div>

        {collapsed && sqlPreview && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={sqlPreview}
            class="order-last w-full truncate rounded border border-[var(--dm-border)] bg-[var(--dm-code-bg)] px-2.5 py-0.5 text-left font-mono-tabular text-[11px] dm-text-secondary transition hover:border-[var(--dm-border-strong)] hover:text-[var(--dm-text)] xl:order-none xl:w-auto xl:min-w-0 xl:flex-1"
          >
            {sqlPreview}
          </button>
        )}

        <div class="flex items-center gap-2">
          {!collapsed && mode === "mutation" && (
            <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium dm-badge-warning">
              <input
                type="checkbox"
                checked={allowFullTableMutation}
                onChange={(e) =>
                  onAllowFullTableMutationChange((e.currentTarget as HTMLInputElement).checked)
                }
                class="accent-[var(--dm-warning-dot)]"
              />
              {t("sqlite.allowFullTable")}
            </label>
          )}

          <button
            type="button"
            disabled={!selectedDb || loading || mutating}
            onClick={onExecute}
            class="dm-btn-primary px-3 py-1 text-xs"
          >
            <IconPlay size={12} />
            <span>{t("sqlite.run", { shortcut: runShortcut })}</span>
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapseLabel}
            aria-label={collapseLabel}
            class="dm-btn p-1"
          >
            {collapsed ? <IconChevronsUpDown size={13} /> : <IconChevronsDownUp size={13} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <textarea
          value={sqlText}
          spellcheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          onInput={(e) => onSqlTextChange((e.currentTarget as HTMLTextAreaElement).value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              onExecute();
              return;
            }
            if (e.key === "Tab" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
              e.preventDefault();
              const ta = e.currentTarget as HTMLTextAreaElement;
              const start = ta.selectionStart;
              const end = ta.selectionEnd;
              const next = `${sqlText.slice(0, start)}  ${sqlText.slice(end)}`;
              ta.value = next;
              ta.setSelectionRange(start + 2, start + 2);
              onSqlTextChange(next);
            }
          }}
          placeholder='SELECT * FROM "users" LIMIT 50 OFFSET 0'
          class="dm-input min-h-[52px] w-full flex-1 resize-none bg-[var(--dm-code-bg)] p-2.5 font-mono-tabular text-xs leading-relaxed"
        />
      )}

      {error && (
        <div class={collapsed ? "mt-2 shrink-0" : "shrink-0"}>
          <ErrorBanner message={error} onDismiss={onDismissError} />
        </div>
      )}
      {mutationResult && (
        <div
          class={`dm-callout-success flex shrink-0 items-center justify-between px-3 py-1.5 font-mono-tabular text-xs ${
            collapsed ? "mt-2" : ""
          }`}
        >
          <span>
            {t("sqlite.mutationOk", { rows: mutationResult.affectedRows })}
            {mutationResult.lastInsertRowId !== undefined && mutationResult.lastInsertRowId > 0
              ? ` · ${t("sqlite.lastInsertId", { id: mutationResult.lastInsertRowId })}`
              : ""}
          </span>
          <span class="opacity-80">{mutationResult.durationMs} ms</span>
        </div>
      )}
    </div>
  );
}
