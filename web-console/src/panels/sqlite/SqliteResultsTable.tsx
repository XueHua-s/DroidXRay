import { useEffect, useMemo, useState } from "preact/hooks";
import { IconCheck, IconEdit, IconMaximize, IconTrash, IconX } from "../../components/Icons";
import { useI18n } from "../../i18n";
import type { SqliteQueryResponse, SqliteTableSchema } from "../../transport";
import { type InspectedCell, SqliteCellModal } from "./SqliteCellModal";
import { SqliteInsertRowModal } from "./SqliteInsertRowModal";
import { SqliteResultsToolbar } from "./SqliteResultsToolbar";
import {
  canUseRowidFallback,
  coerceSqliteValue,
  getTablePrimaryKeys,
  INTERNAL_ROWID_COL,
  type TableSortState,
} from "./sqliteExportAndQuery";

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) {
    return "NULL";
  }
  if (typeof val === "object") {
    return JSON.stringify(val);
  }
  return String(val);
}

function shouldEditInModal(formatted: string, isNull: boolean): boolean {
  return (
    !isNull && (formatted.length > 60 || formatted.includes("\n") || /^\s*[[{]/.test(formatted))
  );
}

/**
 * Paginated SQLite result grid coordinating sortable columns, row deletion, and
 * mutually exclusive inline-vs-modal cell editing.
 *
 * Invariants:
 * 1. Mutation safety: Inline edits and row deletes activate ONLY on base tables
 *    (`tableSchema.type === "table"`) when every declared PK column (or hidden
 *    `__dx_rowid__` fallback on non-`WITHOUT ROWID` tables) is present in `result`.
 * 2. Editor routing: Long (`> 60` chars), multiline, or JSON (`{`/`[`) values
 *    bypass the compact inline `<input>` and open `SqliteCellModal` directly,
 *    clearing active inline `editing` state so two editors never conflict.
 */
export function SqliteResultsTable({
  result,
  tableSchema,
  canInlineEdit,
  mutating,
  tableFilter,
  onTableFilterChange,
  tableSort,
  onToggleSort,
  pageSize,
  onPageSizeChange,
  exportBaseName,
  onCommitCellEdit,
  onRequestDeleteRow,
  onInsertRow,
  onRequestClearTable,
  onPageChange,
}: {
  result: SqliteQueryResponse;
  tableSchema: SqliteTableSchema | null;
  canInlineEdit: boolean;
  mutating: boolean;
  tableFilter: string;
  onTableFilterChange: (next: string) => void;
  tableSort: TableSortState | null;
  onToggleSort: (column: string) => void;
  pageSize: number;
  onPageSizeChange: (nextSize: number) => void;
  exportBaseName: string;
  onCommitCellEdit: (
    rowIndex: number,
    colName: string,
    newValue: unknown,
    pkColumns: { name: string; value: unknown }[],
  ) => Promise<void>;
  onRequestDeleteRow: (pkColumns: { name: string; value: unknown }[], keyLabel: string) => void;
  onInsertRow: (values: Record<string, unknown>) => Promise<void>;
  onRequestClearTable: () => void;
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
  const [inspectedCell, setInspectedCell] = useState<InspectedCell | null>(null);

  useEffect(() => {
    setEditing(null);
  }, [result]);

  const pkCols = useMemo(() => getTablePrimaryKeys(tableSchema), [tableSchema]);
  const colTypeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const col of tableSchema?.columns ?? []) {
      map.set(col.name, col.type);
    }
    return map;
  }, [tableSchema]);

  const pkIndices = pkCols.map((pk) => ({
    name: pk.name,
    idx: result.columns.indexOf(pk.name),
  }));
  const hasExplicitPk = pkCols.length > 0 && pkIndices.every((p) => p.idx >= 0);
  const rowidIdx = result.columns.indexOf(INTERNAL_ROWID_COL);
  const usingRowid = !hasExplicitPk && canUseRowidFallback(tableSchema) && rowidIdx >= 0;
  const identityCols = hasExplicitPk
    ? pkIndices
    : usingRowid
      ? [{ name: "rowid", idx: rowidIdx }]
      : [];

  const editable =
    canInlineEdit &&
    tableSchema !== null &&
    tableSchema.type === "table" &&
    identityCols.length > 0;

  const visibleCols = useMemo(
    () =>
      result.columns
        .map((name, idx) => ({ name, idx }))
        .filter((col) => col.name !== INTERNAL_ROWID_COL),
    [result.columns],
  );

  const openCellModal = (
    rowIdx: number,
    colName: string,
    value: string,
    isNull: boolean,
    inEditMode: boolean,
    rowIds: { name: string; value: unknown }[],
  ) => {
    setEditing(null);
    setInspectedCell({
      column: colName,
      columnType: colTypeMap.get(colName),
      rowIndex: result.offset + rowIdx,
      rawRowIndex: rowIdx,
      value,
      isNull,
      editable: editable && inEditMode,
      pkColumns: editable ? rowIds : undefined,
    });
  };

  const startEdit = (
    rowIdx: number,
    colIdx: number,
    currentVal: unknown,
    rowIds: { name: string; value: unknown }[],
  ) => {
    if (!editable) {
      return;
    }
    const isNull = currentVal === null || currentVal === undefined;
    const rawStr = isNull ? "" : formatCellValue(currentVal);
    const colName = result.columns[colIdx];
    if (colName && shouldEditInModal(rawStr, isNull)) {
      openCellModal(rowIdx, colName, rawStr, isNull, true, rowIds);
      return;
    }
    setEditing({
      rowIdx,
      colIdx,
      draft: rawStr,
      isNull,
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
    const ids = identityCols.map((p) => ({ name: p.name, value: row[p.idx] }));
    const value = coerceSqliteValue(editing.draft, colTypeMap.get(colName), editing.isNull);
    await onCommitCellEdit(editing.rowIdx, colName, value, ids);
    setEditing(null);
  };

  const canBrowseTable = tableSchema !== null;

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-surface)]">
      <SqliteResultsToolbar
        result={result}
        tableSchema={tableSchema}
        editable={editable}
        identityBadgeText={usingRowid ? "rowid" : pkCols.map((p) => p.name).join(", ")}
        mutating={mutating}
        tableFilter={tableFilter}
        onTableFilterChange={onTableFilterChange}
        pageSize={pageSize}
        onPageSizeChange={onPageSizeChange}
        exportBaseName={exportBaseName}
        onOpenInsert={() => setInsertOpen(true)}
        onRequestClearTable={onRequestClearTable}
        onPageChange={onPageChange}
      />

      {/* Results Grid */}
      <div class="flex-1 overflow-auto">
        <table class="dm-table font-mono-tabular text-[11px]">
          <thead>
            <tr>
              {visibleCols.map((col) => {
                const isPk = pkCols.some((p) => p.name === col.name);
                const activeSort = tableSort?.column === col.name ? tableSort.dir : null;
                return (
                  <th
                    key={col.name}
                    class="whitespace-nowrap border-r dm-border px-2.5 py-2 font-semibold"
                  >
                    {canBrowseTable ? (
                      <button
                        type="button"
                        onClick={() => onToggleSort(col.name)}
                        title={t("sqlite.sortHint")}
                        class="inline-flex items-center gap-1 text-left uppercase tracking-wider hover:text-[var(--dm-text)] focus-visible:outline-none focus-visible:underline"
                      >
                        <span>{col.name}</span>
                        {isPk && (
                          <span class="inline-block rounded border px-1 py-px text-[9px] font-semibold dm-badge-warning">
                            PK
                          </span>
                        )}
                        {activeSort && (
                          <span class="text-[var(--dm-accent-text)]">
                            {activeSort === "asc" ? "↑" : "↓"}
                          </span>
                        )}
                      </button>
                    ) : (
                      <>
                        <span>{col.name}</span>
                        {isPk && (
                          <span class="ml-1.5 inline-block rounded border px-1 py-px text-[9px] font-semibold dm-badge-warning">
                            PK
                          </span>
                        )}
                      </>
                    )}
                  </th>
                );
              })}
              {editable && (
                <th class="w-16 px-2.5 py-2 text-right font-semibold">{t("kv.colActions")}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {result.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleCols.length + (editable ? 1 : 0)}
                  class="px-4 py-8 text-center dm-text-muted"
                >
                  {t("sqlite.zeroRows")}
                </td>
              </tr>
            ) : (
              result.rows.map((row, rowIdx) => {
                const rowIds = editable
                  ? identityCols.map((p) => ({ name: p.name, value: row[p.idx] }))
                  : [];
                const rowKeyLabel = rowIds
                  .map((p) => `${p.name}=${formatCellValue(p.value)}`)
                  .join(", ");
                const deleteTip = t("sqlite.deleteRowTooltip", { key: rowKeyLabel });
                return (
                  <tr key={rowIdx}>
                    {visibleCols.map((col) => {
                      const cell = row[col.idx];
                      const isEditingCell =
                        editing?.rowIdx === rowIdx && editing?.colIdx === col.idx;
                      const isNull = cell === null || cell === undefined;
                      const formatted = formatCellValue(cell);
                      const isLong = !isNull && (formatted.length > 36 || formatted.includes("\n"));
                      return (
                        <td
                          key={col.idx}
                          onDblClick={() => startEdit(rowIdx, col.idx, cell, rowIds)}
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
                                onClick={() =>
                                  openCellModal(
                                    rowIdx,
                                    col.name,
                                    editing.draft,
                                    editing.isNull,
                                    true,
                                    rowIds,
                                  )
                                }
                                class="dm-btn p-1"
                                title={t("jsonEditor.expand")}
                                aria-label={t("jsonEditor.expand")}
                              >
                                <IconMaximize size={11} />
                              </button>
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
                                {formatted}
                              </span>
                              <span class="flex shrink-0 items-center gap-0.5">
                                {!isNull && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openCellModal(
                                        rowIdx,
                                        col.name,
                                        formatted,
                                        isNull,
                                        false,
                                        rowIds,
                                      );
                                    }}
                                    class={`rounded p-0.5 dm-text-muted hover:bg-[var(--dm-active)] hover:text-[var(--dm-accent-text)] ${
                                      isLong
                                        ? "opacity-65 group-hover:opacity-100"
                                        : "invisible group-hover:visible"
                                    }`}
                                    title={t("sqlite.inspectCell")}
                                    aria-label={t("sqlite.inspectCell")}
                                  >
                                    <IconMaximize size={10} />
                                  </button>
                                )}
                                {editable && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      startEdit(rowIdx, col.idx, cell, rowIds);
                                    }}
                                    class="invisible rounded p-0.5 dm-text-muted hover:bg-[var(--dm-active)] hover:text-[var(--dm-accent-text)] group-hover:visible"
                                    title={t("sqlite.editCell")}
                                    aria-label={t("sqlite.editCell")}
                                  >
                                    <IconEdit size={11} />
                                  </button>
                                )}
                              </span>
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
                          onClick={() => onRequestDeleteRow(rowIds, rowKeyLabel)}
                          title={deleteTip}
                          aria-label={deleteTip}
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

      <SqliteInsertRowModal
        open={insertOpen}
        tableSchema={tableSchema}
        mutating={mutating}
        onClose={() => setInsertOpen(false)}
        onInsertRow={onInsertRow}
      />

      <SqliteCellModal
        cell={inspectedCell}
        mutating={mutating}
        onCommitEdit={onCommitCellEdit}
        onClose={() => setInspectedCell(null)}
      />
    </div>
  );
}
