import { useState } from "preact/hooks";
import { IconCheck, IconEdit, IconPlus, IconTrash, IconX } from "../../components/Icons";
import { Badge, Modal } from "../../components/ShellPrimitives";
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
    <div class="flex h-full flex-col overflow-hidden">
      {/* Metadata & Pagination bar */}
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2633] bg-[#10151e] px-3 py-1.5 text-[11px]">
        <div class="flex items-center gap-2 font-mono-tabular">
          <span class="text-zinc-300">
            {result.rowCount} rows (offset {result.offset})
          </span>
          <span class="text-emerald-400">{result.durationMs} ms</span>
          {editable ? (
            <Badge tone="emerald">
              Inline Edit Enabled (PK: {pkCols.map((p) => p.name).join(", ")})
            </Badge>
          ) : (
            tableSchema && (
              <Badge tone="zinc">Read-Only Result (select table with PK to edit)</Badge>
            )
          )}
        </div>

        <div class="flex items-center gap-2">
          {editable && (
            <button
              type="button"
              onClick={handleOpenInsert}
              class="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
            >
              <IconPlus size={11} />
              Insert Row
            </button>
          )}
          <div class="flex items-center gap-1 font-mono-tabular">
            <button
              type="button"
              disabled={result.offset <= 0}
              onClick={() => onPageChange(Math.max(0, result.offset - result.limit))}
              class="rounded border border-[#253042] bg-[#141a24] px-2 py-0.5 text-zinc-300 hover:border-zinc-500 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={!result.hasMore}
              onClick={() => onPageChange(result.offset + result.limit)}
              class="rounded border border-[#253042] bg-[#141a24] px-2 py-0.5 text-zinc-300 hover:border-zinc-500 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      <div class="flex-1 overflow-auto">
        <table class="w-full border-collapse text-left font-mono-tabular text-[11px]">
          <thead class="sticky top-0 z-10 border-b border-[#1e2633] bg-[#0e131b] text-[10px] uppercase tracking-wider text-zinc-400">
            <tr>
              {result.columns.map((col) => (
                <th key={col} class="whitespace-nowrap border-r border-[#18202c] px-2.5 py-2">
                  {col}
                  {pkCols.some((p) => p.name === col) && (
                    <span class="ml-1 text-amber-400">PK</span>
                  )}
                </th>
              ))}
              {editable && <th class="w-16 px-2 py-2 text-right">Row</th>}
            </tr>
          </thead>
          <tbody class="divide-y divide-[#171d28]">
            {result.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={result.columns.length + (editable ? 1 : 0)}
                  class="px-4 py-8 text-center text-zinc-500"
                >
                  Query returned 0 rows.
                </td>
              </tr>
            ) : (
              result.rows.map((row, rowIdx) => {
                const rowPks = editable
                  ? pkIndices.map((p) => ({ name: p.name, value: row[p.idx] }))
                  : [];
                return (
                  <tr key={rowIdx} class="hover:bg-[#131924]">
                    {row.map((cell, colIdx) => {
                      const isEditingCell =
                        editing?.rowIdx === rowIdx && editing?.colIdx === colIdx;
                      const isNull = cell === null || cell === undefined;
                      return (
                        <td
                          key={colIdx}
                          onDblClick={() => startEdit(rowIdx, colIdx, cell)}
                          title={editable ? "Double-click to edit cell" : undefined}
                          class={`max-w-[260px] border-r border-[#171d28] px-2.5 py-1.5 align-top ${
                            editable ? "cursor-text" : ""
                          }`}
                        >
                          {isEditingCell ? (
                            <div class="flex items-center gap-1">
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
                                class="w-36 rounded border border-emerald-500 bg-[#0a0c10] px-1.5 py-0.5 text-[11px] text-zinc-100 focus:outline-none disabled:opacity-50"
                              />
                              <label class="flex items-center gap-0.5 text-[10px] text-zinc-400">
                                <input
                                  type="checkbox"
                                  checked={editing.isNull}
                                  onChange={(e) =>
                                    setEditing({
                                      ...editing,
                                      isNull: (e.currentTarget as HTMLInputElement).checked,
                                    })
                                  }
                                />
                                NULL
                              </label>
                              <button
                                type="button"
                                disabled={mutating}
                                onClick={() => void commitEdit()}
                                class="rounded bg-emerald-500/20 p-0.5 text-emerald-300 hover:bg-emerald-500/35"
                                title="Commit UPDATE"
                              >
                                <IconCheck size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditing(null)}
                                class="rounded bg-zinc-700/40 p-0.5 text-zinc-300"
                                title="Cancel"
                              >
                                <IconX size={12} />
                              </button>
                            </div>
                          ) : (
                            <div class="group flex items-center justify-between gap-1">
                              <span
                                class={`truncate ${isNull ? "italic text-zinc-600" : "text-zinc-200"}`}
                              >
                                {formatCellValue(cell)}
                              </span>
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => startEdit(rowIdx, colIdx, cell)}
                                  class="invisible shrink-0 rounded p-0.5 text-zinc-500 hover:text-emerald-300 group-hover:visible"
                                  title="Edit cell"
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
                      <td class="px-2 py-1 text-right">
                        <button
                          type="button"
                          disabled={mutating}
                          onClick={() => void onDeleteRow(rowPks)}
                          title="Delete row by PK"
                          class="rounded p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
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
        title={`Insert Row into ${tableSchema?.name ?? ""}`}
        subtitle="Leave auto-increment primary keys blank to let SQLite assign defaults."
        maxWidth="max-w-lg"
      >
        <form onSubmit={(e) => void handleConfirmInsert(e)} class="space-y-2.5">
          {tableSchema?.columns.map((col) => (
            <div key={col.name}>
              <label
                for={`insert-col-${col.name}`}
                class="flex items-center justify-between text-[11px] text-zinc-300"
              >
                <span class="font-mono-tabular">
                  {col.name} {col.primaryKeyOrder > 0 ? "(PK)" : ""}
                </span>
                <span class="font-mono-tabular text-[10px] text-zinc-500">
                  {col.type || "ANY"}
                  {col.notNull ? " · NOT NULL" : ""}
                </span>
              </label>
              <input
                id={`insert-col-${col.name}`}
                type="text"
                value={insertDraft[col.name] ?? ""}
                placeholder={col.defaultValue ? `default: ${col.defaultValue}` : "optional / NULL"}
                onInput={(e) =>
                  setInsertDraft({
                    ...insertDraft,
                    [col.name]: (e.currentTarget as HTMLInputElement).value,
                  })
                }
                class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2.5 py-1.5 font-mono-tabular text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          ))}
          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInsertOpen(false)}
              class="rounded border border-[#2a3444] bg-[#151b26] px-3 py-1.5 text-xs text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutating}
              class="rounded border border-emerald-500/45 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/30"
            >
              Execute INSERT
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
