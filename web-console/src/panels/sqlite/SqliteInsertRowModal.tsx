import { useEffect, useState } from "preact/hooks";
import { Modal } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { SqliteTableSchema } from "../../transport";
import { coerceSqliteValue } from "./sqliteExportAndQuery";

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

  useEffect(() => {
    if (!open || !tableSchema) {
      return;
    }
    const initial: Record<string, string> = {};
    for (const col of tableSchema.columns) {
      initial[col.name] = "";
    }
    setDraft(initial);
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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("sqlite.insertModalTitle", { table: tableSchema?.name ?? "" })}
      subtitle={t("sqlite.insertModalSubtitle")}
      maxWidth="max-w-lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} class="space-y-3">
        {tableSchema?.columns.map((col) => (
          <div key={col.name}>
            <label
              for={`insert-col-${col.name}`}
              class="flex items-center justify-between text-[11px]"
            >
              <span class="font-mono-tabular font-medium dm-text">
                {col.name} {col.primaryKeyOrder > 0 ? "(PK)" : ""}
              </span>
              <span class="font-mono-tabular text-[10px] dm-text-muted">
                {col.type || "ANY"}
                {col.notNull ? " · NOT NULL" : ""}
              </span>
            </label>
            <input
              id={`insert-col-${col.name}`}
              type="text"
              value={draft[col.name] ?? ""}
              placeholder={
                col.defaultValue
                  ? t("sqlite.defaultValue", { value: col.defaultValue })
                  : t("sqlite.optionalNull")
              }
              onInput={(e) =>
                setDraft({
                  ...draft,
                  [col.name]: (e.currentTarget as HTMLInputElement).value,
                })
              }
              class="dm-input mt-1 w-full px-2.5 py-1.5 font-mono-tabular text-xs"
            />
          </div>
        ))}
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
