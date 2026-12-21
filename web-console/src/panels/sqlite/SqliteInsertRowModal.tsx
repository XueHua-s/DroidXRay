import { useEffect, useState } from "preact/hooks";
import { JsonEditor } from "../../components/JsonEditor";
import { Modal } from "../../components/Modal";
import { useI18n } from "../../i18n";
import type { SqliteTableSchema } from "../../transport";
import { coerceSqliteValue } from "./sqliteExportAndQuery";

function supportsJsonMultiline(columnType?: string | null): boolean {
  const upper = (columnType ?? "").trim().toUpperCase();
  return (
    upper === "" ||
    upper.includes("TEXT") ||
    upper.includes("CHAR") ||
    upper.includes("CLOB") ||
    upper.includes("JSON")
  );
}

/**
 * Schema-driven SQLite `INSERT` dialog supporting opt-in multiline `<JsonEditor>`
 * fields for text/JSON columns. Blank inputs are intentionally omitted from the
 * bound column map so SQLite evaluates `DEFAULT`, `AUTOINCREMENT`, or `NULL`.
 */
export function SqliteInsertRowModal({
  open,
  tableSchema,
  mutating,
  onClose,
  onInsertRow,
}: {
  open: boolean;
  tableSchema: SqliteTableSchema | null;
  mutating: boolean;
  onClose: () => void;
  onInsertRow: (values: Record<string, unknown>) => Promise<void>;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [expandedCols, setExpandedCols] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open || !tableSchema) {
      return;
    }
    const initial: Record<string, string> = {};
    for (const col of tableSchema.columns) {
      initial[col.name] = "";
    }
    setDraft(initial);
    setExpandedCols({});
  }, [open, tableSchema]);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    if (!tableSchema) {
      return;
    }
    const payload: Record<string, unknown> = {};
    for (const col of tableSchema.columns) {
      const val = draft[col.name];
      if (val !== undefined && val !== "") {
        payload[col.name] = coerceSqliteValue(val, col.type, false);
      }
    }
    await onInsertRow(payload);
    onClose();
  };

  const hasExpanded = Object.values(expandedCols).some(Boolean);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("sqlite.insertModalTitle", { table: tableSchema?.name ?? "" })}
      subtitle={t("sqlite.insertModalSubtitle")}
      maxWidth={hasExpanded ? "max-w-xl" : "max-w-lg"}
    >
      <form onSubmit={(e) => void handleSubmit(e)} class="space-y-3">
        {tableSchema?.columns.map((col) => {
          const isRequired = col.notNull && !col.defaultValue && col.primaryKeyOrder === 0;
          const canExpandJson = supportsJsonMultiline(col.type);
          const isExpanded = Boolean(expandedCols[col.name]);
          const placeholder = col.defaultValue
            ? t("sqlite.defaultValue", { value: col.defaultValue })
            : isRequired
              ? t("sqlite.requiredField")
              : t("sqlite.optionalNull");

          return (
            <div key={col.name}>
              <div class="flex items-center justify-between gap-2 text-[11px]">
                <label for={`insert-col-${col.name}`} class="font-mono-tabular font-medium dm-text">
                  {col.name}
                  {col.primaryKeyOrder > 0 ? " (PK)" : ""}
                  {isRequired && (
                    <span class="ml-0.5 text-[var(--dm-danger-text)]" aria-hidden="true">
                      *
                    </span>
                  )}
                </label>
                <div class="flex items-center gap-1.5">
                  <span class="font-mono-tabular text-[10px] dm-text-muted">
                    {col.type || "ANY"}
                    {col.notNull ? " · NOT NULL" : ""}
                  </span>
                  {canExpandJson && (
                    <button
                      type="button"
                      aria-pressed={isExpanded}
                      title={t("jsonEditor.expandedTitle")}
                      onClick={() =>
                        setExpandedCols((prev) => ({ ...prev, [col.name]: !prev[col.name] }))
                      }
                      class={`dm-chip px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium ${
                        isExpanded ? "dm-chip-active font-semibold" : ""
                      }`}
                    >
                      {"{ } JSON"}
                    </button>
                  )}
                </div>
              </div>

              {isExpanded ? (
                <div class="mt-1">
                  <JsonEditor
                    id={`insert-col-${col.name}`}
                    value={draft[col.name] ?? ""}
                    onChange={(next) => setDraft({ ...draft, [col.name]: next })}
                    defaultValue=""
                    placeholder={placeholder}
                    allowPlainText
                    minHeightClass="min-h-[120px]"
                  />
                </div>
              ) : (
                <input
                  id={`insert-col-${col.name}`}
                  type="text"
                  value={draft[col.name] ?? ""}
                  placeholder={placeholder}
                  onInput={(e) =>
                    setDraft({
                      ...draft,
                      [col.name]: (e.currentTarget as HTMLInputElement).value,
                    })
                  }
                  class="dm-input mt-1 w-full px-2.5 py-1.5 font-mono-tabular text-xs"
                />
              )}
            </div>
          );
        })}
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} class="dm-btn px-3 py-1.5 text-xs">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={mutating} class="dm-btn-primary px-3.5 py-1.5 text-xs">
            {t("sqlite.executeInsert")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
