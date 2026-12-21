import { useState } from "preact/hooks";
import { IconCheck, IconEdit, IconPlus, IconTrash, IconX } from "../../components/Icons";
import { Badge, Modal } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import type { SqliteQueryResponse, SqliteTableSchema } from "../../transport";

export function quoteSqliteIdent(ident: string): string {
  return `"${ident.replace(/"/g, '""')}"`;
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) {
    return "NULL";
  }
  if (typeof val === "object") {
    return JSON.stringify(val);
  }
  return String(val);
}

function parseInlineInput(raw: string, treatAsNull: boolean): unknown {
  if (treatAsNull) {
    return null;
  }
  return raw;
}

export function SqliteResultsTable({
  result,
  tableSchema,
  canInlineEdit,
  mutating,
  onCommitCellEdit,
  onDeleteRow,
  onInsertRow,
  onPageChange,
}: {
  result: SqliteQueryResponse;
  tableSchema: SqliteTableSchema | null;
  canInlineEdit: boolean;
  mutating: boolean;
  onCommitCellEdit: (
    rowIndex: number,
    colName: string,
    newValue: unknown,
    pkColumns: { name: string; value: unknown }[],
  ) => Promise<void>;
  onDeleteRow: (pkColumns: { name: string; value: unknown }[]) => Promise<void>;
  onInsertRow: (values: Record<string, unknown>) => Promise<void>;
  onPageChange: (nextOffset: number) => void;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<{
    rowIdx: number;
    colIdx: number;
    draft: string;
    isNull: boolean;
  } | null>(null);
  const [insertOpen, setInsertOpen] = useState(false);
  const [insertDraft, setInsertDraft] = useState<Record<string, string>>({});

  const pkCols =
    tableSchema?.columns
      .filter((c) => c.primaryKeyOrder > 0)
      .sort((a, b) => a.primaryKeyOrder - b.primaryKeyOrder) ?? [];

  const pkIndices = pkCols.map((pk) => ({
    name: pk.name,
    idx: result.columns.indexOf(pk.name),
  }));
  const editable =
    canInlineEdit &&
    tableSchema !== null &&
    tableSchema.type === "table" &&
    pkCols.length > 0 &&
    pkIndices.every((p) => p.idx >= 0);

  const startEdit = (rowIdx: number, colIdx: number, currentVal: unknown) => {
    if (!editable) {
      return;
    }
    setEditing({
      rowIdx,
      colIdx,
      draft: currentVal === null || currentVal === undefined ? "" : String(currentVal),
      isNull: currentVal === null || currentVal === undefined,
    });
  };

  const commitEdit = async () => {
    if (!editing) {
      return;
    }
    const row = result.rows[editing.rowIdx];
    const colName = result.columns[editing.colIdx];
    if (!row || !colName) {
      return;
    }
    const pks = pkIndices.map((p) => ({ name: p.name, value: row[p.idx] }));
    const value = parseInlineInput(editing.draft, editing.isNull);
    await onCommitCellEdit(editing.rowIdx, colName, value, pks);
    setEditing(null);
  };

  const handleOpenInsert = () => {
    if (!tableSchema) {
      return;
    }
    const initial: Record<string, string> = {};
    for (const col of tableSchema.columns) {
      initial[col.name] = "";
    }
    setInsertDraft(initial);
    setInsertOpen(true);
  };

  const handleConfirmInsert = async (e: Event) => {
    e.preventDefault();
    if (!tableSchema) {
      return;
    }
    const payload: Record<string, unknown> = {};
    for (const col of tableSchema.columns) {
      const val = insertDraft[col.name];
      if (val !== undefined && val !== "") {
        payload[col.name] = val;
      }
    }
    await onInsertRow(payload);
    setInsertOpen(false);
  };

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-surface)]">
      {/* Metadata & Pagination bar */}
      <div class="dm-subbar flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]">
        <div class="flex flex-wrap items-center gap-2 font-mono-tabular">
          <span class="font-medium dm-text">
            {t("sqlite.rowsMeta", { count: result.rowCount, offset: result.offset })}
          </span>
          <span class="font-medium text-[var(--dm-success-text)]">{result.durationMs} ms</span>
          {editable ? (
            <Badge tone="success">
              {t("sqlite.inlineEditEnabled", { pks: pkCols.map((p) => p.name).join(", ") })}
            </Badge>
          ) : (
            tableSchema && <Badge tone="neutral">{t("sqlite.readOnlyResult")}</Badge>
          )}
        </div>

        <div class="flex items-center gap-2">
          {editable && (
            <button
              type="button"
              onClick={handleOpenInsert}
              class="dm-btn-primary px-2.5 py-1 text-[11px]"
            >
              <IconPlus size={11} />
              <span>{t("sqlite.insertRow")}</span>
            </button>
          )}
          <div class="flex items-center gap-1 font-mono-tabular">
            <button
              type="button"
              disabled={result.offset <= 0}
              onClick={() => onPageChange(Math.max(0, result.offset - result.limit))}
              class="dm-btn px-2 py-0.5 text-[11px]"
            >
              {t("common.prev")}
            </button>
            <button
              type="button"
              disabled={!result.hasMore}
              onClick={() => onPageChange(result.offset + result.limit)}
              class="dm-btn px-2 py-0.5 text-[11px]"
            >
              {t("common.next")}
            </button>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      <div class="flex-1 overflow-auto">
        <table class="dm-table font-mono-tabular text-[11px]">
          <thead>
            <tr>
              {result.columns.map((col) => (
                <th
                  key={col}
                  class="whitespace-nowrap border-r dm-border px-2.5 py-2 font-semibold"
                >
                  <span>{col}</span>
                  {pkCols.some((p) => p.name === col) && (
                    <span class="ml-1.5 inline-block rounded border px-1 py-px text-[9px] font-semibold dm-badge-warning">
                      PK
                    </span>
                  )}
                </th>
              ))}
              {editable && (
                <th class="w-16 px-2.5 py-2 text-right font-semibold">{t("kv.colActions")}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {result.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={result.columns.length + (editable ? 1 : 0)}
                  class="px-4 py-8 text-center dm-text-muted"
                >
                  {t("sqlite.zeroRows")}
                </td>
              </tr>
            ) : (
              result.rows.map((row, rowIdx) => {
                const rowPks = editable
                  ? pkIndices.map((p) => ({ name: p.name, value: row[p.idx] }))
                  : [];
                return (
                  <tr key={rowIdx}>
                    {row.map((cell, colIdx) => {
                      const isEditingCell =
                        editing?.rowIdx === rowIdx && editing?.colIdx === colIdx;
                      const isNull = cell === null || cell === undefined;
                      return (
                        <td
                          key={colIdx}
                          onDblClick={() => startEdit(rowIdx, colIdx, cell)}
                          title={editable ? t("sqlite.doubleClickEdit") : undefined}
                          class={`max-w-[260px] border-r dm-border px-2.5 py-1.5 align-top ${
                            isEditingCell
                              ? "bg-[var(--dm-selected)] ring-1 ring-inset ring-[var(--dm-selected-border)]"
                              : editable
                                ? "cursor-text"
                                : ""
                          }`}
                        >
                          {isEditingCell ? (
                            <div class="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editing.draft}
                                disabled={editing.isNull}
                                onInput={(e) =>
                                  setEditing({
                                    ...editing,
                                    draft: (e.currentTarget as HTMLInputElement).value,
                                  })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    void commitEdit();
                                  } else if (e.key === "Escape") {
                                    setEditing(null);
                                  }
                                }}
                                class="dm-input w-36 px-1.5 py-0.5 text-[11px]"
                              />
                              <label class="flex shrink-0 cursor-pointer items-center gap-1 text-[10px] font-medium dm-text-secondary">
                                <input
                                  type="checkbox"
                                  checked={editing.isNull}
                                  onChange={(e) =>
                                    setEditing({
                                      ...editing,
                                      isNull: (e.currentTarget as HTMLInputElement).checked,
                                    })
                                  }
                                  class="accent-[var(--dm-accent)]"
                                />
                                NULL
                              </label>
                              <button
                                type="button"
                                disabled={mutating}
                                onClick={() => void commitEdit()}
                                class="rounded border p-1 transition hover:brightness-95 dm-badge-success disabled:opacity-45"
                                title={t("sqlite.commitUpdate")}
                                aria-label={t("sqlite.commitUpdate")}
                              >
                                <IconCheck size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditing(null)}
                                class="dm-btn p-1"
                                title={t("common.cancel")}
                                aria-label={t("common.cancel")}
                              >
                                <IconX size={12} />
                              </button>
                            </div>
                          ) : (
                            <div class="group flex items-center justify-between gap-1">
                              <span
                                class={`truncate ${isNull ? "italic dm-text-muted" : "dm-text"}`}
                              >
                                {formatCellValue(cell)}
                              </span>
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => startEdit(rowIdx, colIdx, cell)}
                                  class="invisible shrink-0 rounded p-0.5 dm-text-muted hover:bg-[var(--dm-active)] hover:text-[var(--dm-accent-text)] group-hover:visible"
                                  title={t("sqlite.editCell")}
                                  aria-label={t("sqlite.editCell")}
                                >
                                  <IconEdit size={11} />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                    {editable && (
                      <td class="px-2.5 py-1 text-right">
                        <button
                          type="button"
                          disabled={mutating}
                          onClick={() => void onDeleteRow(rowPks)}
                          title={t("sqlite.deleteRow")}
                          aria-label={t("sqlite.deleteRow")}
                          class="dm-btn-ghost p-1 hover:bg-[var(--dm-danger-bg)] hover:text-[var(--dm-danger-text)]"
                        >
                          <IconTrash size={12} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Insert Row Modal */}
      <Modal
        open={insertOpen}
        onClose={() => setInsertOpen(false)}
        title={t("sqlite.insertModalTitle", { table: tableSchema?.name ?? "" })}
        subtitle={t("sqlite.insertModalSubtitle")}
        maxWidth="max-w-lg"
      >
        <form onSubmit={(e) => void handleConfirmInsert(e)} class="space-y-3">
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
                value={insertDraft[col.name] ?? ""}
                placeholder={
                  col.defaultValue
                    ? t("sqlite.defaultValue", { value: col.defaultValue })
                    : t("sqlite.optionalNull")
                }
                onInput={(e) =>
                  setInsertDraft({
                    ...insertDraft,
                    [col.name]: (e.currentTarget as HTMLInputElement).value,
                  })
                }
                class="dm-input mt-1 w-full px-2.5 py-1.5 font-mono-tabular text-xs"
              />
            </div>
          ))}
          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInsertOpen(false)}
              class="dm-btn px-3 py-1.5 text-xs"
            >
              {t("common.cancel")}
            </button>
            <button type="submit" disabled={mutating} class="dm-btn-primary px-3.5 py-1.5 text-xs">
              {t("sqlite.executeInsert")}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
