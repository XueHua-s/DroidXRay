import { useEffect, useMemo, useState } from "preact/hooks";
import {
  IconCheck,
  IconDownload,
  IconEdit,
  IconPlus,
  IconSearch,
  IconTrash,
  IconX,
} from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import type { SqliteQueryResponse, SqliteTableSchema } from "../../transport";
import { SqliteInsertRowModal } from "./SqliteInsertRowModal";
import {
  canUseRowidFallback,
  coerceSqliteValue,
  exportRowsToCsv,
  exportRowsToJson,
  getTablePrimaryKeys,
  INTERNAL_ROWID_COL,
  PAGE_SIZE_OPTIONS,
  quoteSqliteIdent,
  type TableSortState,
} from "./sqliteExportAndQuery";

export { quoteSqliteIdent };

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) {
    return "NULL";
  }
  if (typeof val === "object") {
    return JSON.stringify(val);
  }
  return String(val);
}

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
  onDeleteRow,
  onInsertRow,
  onClearTable,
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
  onDeleteRow: (pkColumns: { name: string; value: unknown }[]) => Promise<void>;
  onInsertRow: (values: Record<string, unknown>) => Promise<void>;
  onClearTable: () => Promise<void>;
  onPageChange: (nextOffset: number) => void;
}) {
  const { locale, t } = useI18n();
  const [editing, setEditing] = useState<{
    rowIdx: number;
    colIdx: number;
    draft: string;
    isNull: boolean;
  } | null>(null);
  const [insertOpen, setInsertOpen] = useState(false);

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
    const ids = identityCols.map((p) => ({ name: p.name, value: row[p.idx] }));
    const value = coerceSqliteValue(editing.draft, colTypeMap.get(colName), editing.isNull);
    await onCommitCellEdit(editing.rowIdx, colName, value, ids);
    setEditing(null);
  };

  const canBrowseTable = tableSchema !== null;
  const canClearTable = tableSchema !== null && tableSchema.type === "table";

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-surface)]">
      {/* Metadata, Filter, Export & Pagination bar */}
      <div class="dm-subbar flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]">
        <div class="flex flex-wrap items-center gap-2 font-mono-tabular">
          <span class="font-medium dm-text">
            {t("sqlite.rowsMeta", { count: result.rowCount, offset: result.offset })}
          </span>
          <span class="font-medium text-[var(--dm-success-text)]">{result.durationMs} ms</span>
          {editable ? (
            <Badge tone="success">
              {t("sqlite.inlineEditEnabled", {
                pks: usingRowid ? "rowid" : pkCols.map((p) => p.name).join(", "),
              })}
            </Badge>
          ) : (
            tableSchema && <Badge tone="neutral">{t("sqlite.readOnlyResult")}</Badge>
          )}
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          {canBrowseTable && (
            <div class="relative">
              <IconSearch size={11} class="absolute left-2 top-1.5 dm-text-muted" />
              <input
                type="text"
                value={tableFilter}
                onInput={(e) => onTableFilterChange((e.currentTarget as HTMLInputElement).value)}
                placeholder={ml(locale, "filterRows")}
                class="dm-input w-36 py-0.5 pl-6 pr-5 font-mono-tabular text-[11px]"
              />
              {tableFilter && (
                <button
                  type="button"
                  onClick={() => onTableFilterChange("")}
                  aria-label={t("common.close")}
                  class="absolute right-1 top-1 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
                >
                  <IconX size={10} />
                </button>
              )}
            </div>
          )}

          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number((e.currentTarget as HTMLSelectElement).value))}
            title={t("logs.rowsOption", { count: pageSize })}
            class="dm-input px-1.5 py-0.5 font-mono-tabular text-[11px]"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {t("logs.rowsOption", { count: size })}
              </option>
            ))}
          </select>

          <div class="flex items-center gap-1 font-mono-tabular">
            <button
              type="button"
              disabled={result.rows.length === 0}
              onClick={() => exportRowsToCsv(result.columns, result.rows, exportBaseName)}
              title={ml(locale, "exportCsvTitle")}
              class="dm-btn px-2 py-0.5 text-[11px]"
            >
              <IconDownload size={10} />
              <span>CSV</span>
            </button>
            <button
              type="button"
              disabled={result.rows.length === 0}
              onClick={() => exportRowsToJson(result.columns, result.rows, exportBaseName)}
              title={ml(locale, "exportJsonTitle")}
              class="dm-btn px-2 py-0.5 text-[11px]"
            >
              <IconDownload size={10} />
              <span>JSON</span>
            </button>
          </div>

          {editable && (
            <button
              type="button"
              onClick={() => setInsertOpen(true)}
              class="dm-btn-primary px-2 py-0.5 text-[11px]"
            >
              <IconPlus size={11} />
              <span>{t("sqlite.insertRow")}</span>
            </button>
          )}

          {canClearTable && (
            <button
              type="button"
              disabled={mutating}
              onClick={() => void onClearTable()}
              class="dm-btn-danger px-2 py-0.5 text-[11px]"
            >
              <IconTrash size={11} />
              <span>{ml(locale, "clearTable")}</span>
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
                        title={ml(locale, "sortHint")}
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
                return (
                  <tr key={rowIdx}>
                    {visibleCols.map((col) => {
                      const cell = row[col.idx];
                      const isEditingCell =
                        editing?.rowIdx === rowIdx && editing?.colIdx === col.idx;
                      const isNull = cell === null || cell === undefined;
                      return (
                        <td
                          key={col.idx}
                          onDblClick={() => startEdit(rowIdx, col.idx, cell)}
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
                                  onClick={() => startEdit(rowIdx, col.idx, cell)}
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
                          onClick={() => void onDeleteRow(rowIds)}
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

      <SqliteInsertRowModal
        open={insertOpen}
        tableSchema={tableSchema}
        mutating={mutating}
        onClose={() => setInsertOpen(false)}
        onInsertRow={onInsertRow}
      />
    </div>
  );
}
