import { useEffect, useState } from "preact/hooks";
import { IconEdit } from "../../components/Icons";
import { JsonCodeBlock } from "../../components/JsonCodeBlock";
import { JsonEditor } from "../../components/JsonEditor";
import { Modal } from "../../components/Modal";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { tryPrettyJson } from "../../transport";
import { coerceSqliteValue } from "./sqliteExportAndQuery";

export interface InspectedCell {
  column: string;
  columnType?: string;
  rowIndex: number;
  value: string;
  isNull: boolean;
  editable?: boolean;
  pkColumns?: { name: string; value: unknown }[];
  rawRowIndex?: number;
}

/**
 * Dual-mode SQLite cell inspector and multiline/JSON editor dialog.
 *
 * Pre-formats JSON strings as `initialDraft` so `JsonEditor`'s Reset action restores
 * the original database value, automatically clears the `NULL` flag once text is
 * typed, and coerces edited text back to the declared SQLite column affinity on save.
 */
export function SqliteCellModal({
  cell,
  mutating = false,
  onCommitEdit,
  onClose,
}: {
  cell: InspectedCell | null;
  mutating?: boolean;
  onCommitEdit?: (
    rowIndex: number,
    colName: string,
    newValue: unknown,
    pkColumns: { name: string; value: unknown }[],
  ) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const [initialDraft, setInitialDraft] = useState("");
  const [isNullDraft, setIsNullDraft] = useState(false);
  const [editMode, setEditMode] = useState(false);

  useEffect(() => {
    if (!cell) {
      return;
    }
    const initial = cell.isNull ? "" : tryPrettyJson(cell.value).formatted;
    setInitialDraft(initial);
    setDraft(initial);
    setIsNullDraft(cell.isNull);
    setEditMode(Boolean(cell.editable));
  }, [cell]);

  const canEditCell = Boolean(
    cell &&
      onCommitEdit &&
      cell.pkColumns &&
      cell.pkColumns.length > 0 &&
      cell.rawRowIndex !== undefined,
  );
  const activeEdit = editMode && canEditCell;

  const handleSave = async () => {
    if (!cell || !onCommitEdit || !cell.pkColumns || cell.rawRowIndex === undefined || mutating) {
      return;
    }
    const coerced = coerceSqliteValue(draft, cell.columnType, isNullDraft);
    await onCommitEdit(cell.rawRowIndex, cell.column, coerced, cell.pkColumns);
    onClose();
  };

  const charCount = cell
    ? activeEdit
      ? isNullDraft
        ? 0
        : draft.length
      : cell.isNull
        ? 0
        : cell.value.length
    : 0;

  return (
    <Modal
      open={cell !== null}
      onClose={onClose}
      title={cell ? cell.column : t("sqlite.inspectCell")}
      subtitle={
        cell ? t("sqlite.cellMeta", { row: cell.rowIndex + 1, count: charCount }) : undefined
      }
      maxWidth="max-w-2xl"
    >
      {cell && (
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              {cell.columnType && <Badge tone="info">{cell.columnType}</Badge>}
              {(activeEdit ? isNullDraft : cell.isNull) && <Badge tone="neutral">NULL</Badge>}
            </div>

            {activeEdit ? (
              <label class="dm-chip cursor-pointer px-2.5 py-1 font-mono-tabular text-[11px] font-medium">
                <input
                  type="checkbox"
                  checked={isNullDraft}
                  disabled={mutating}
                  onChange={(e) => setIsNullDraft((e.currentTarget as HTMLInputElement).checked)}
                  class="accent-[var(--dm-accent)]"
                />
                <span>NULL</span>
              </label>
            ) : canEditCell ? (
              <button
                type="button"
                onClick={() => setEditMode(true)}
                class="dm-btn px-2.5 py-1 text-[11px]"
              >
                <IconEdit size={11} class="dm-text-muted" />
                <span>{t("common.edit")}</span>
              </button>
            ) : null}
          </div>

          {activeEdit ? (
            <div class={isNullDraft ? "opacity-55 transition-opacity" : ""}>
              <JsonEditor
                allowPlainText
                value={draft}
                onChange={(next) => {
                  setDraft(next);
                  if (isNullDraft) {
                    setIsNullDraft(false);
                  }
                }}
                defaultValue={initialDraft}
                readOnly={mutating}
                minHeightClass="min-h-[240px]"
                onSubmitShortcut={() => void handleSave()}
                shortcutHint="⌘/Ctrl+↵"
              />
            </div>
          ) : cell.isNull ? (
            <div class="dm-code p-3 font-mono-tabular text-xs italic dm-text-muted">NULL</div>
          ) : (
            <JsonCodeBlock text={cell.value} maxHeight="max-h-[60vh]" />
          )}

          <div class="flex justify-end gap-2">
            {activeEdit ? (
              <>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={onClose}
                  class="dm-btn px-3 py-1.5 text-xs"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => void handleSave()}
                  class="dm-btn-primary px-3.5 py-1.5 text-xs"
                >
                  {t("sqlite.commitUpdate")}
                </button>
              </>
            ) : (
              <button type="button" onClick={onClose} class="dm-btn px-3 py-1.5 text-xs">
                {t("common.close")}
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
