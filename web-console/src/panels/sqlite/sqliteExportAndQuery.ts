import type { SqliteColumnInfo, SqliteTableSchema } from "../../transport";

export const INTERNAL_ROWID_COL = "__dx_rowid__";
export const PAGE_SIZE_OPTIONS = [25, 50, 100, 200] as const;

export type SortDirection = "asc" | "desc";

export interface TableSortState {
  column: string;
  dir: SortDirection;
}

export function quoteSqliteIdent(ident: string): string {
  return `"${ident.replace(/"/g, '""')}"`;
}

export function buildWherePredicate(pkColumns: { name: string; value: unknown }[]): string {
  return pkColumns
    .map((pk) => `${pk.name === "rowid" ? "rowid" : quoteSqliteIdent(pk.name)} = ?`)
    .join(" AND ");
}

export function buildCellUpdateSql(
  tableName: string,
  colName: string,
  pkColumns: { name: string; value: unknown }[],
): string {
  return `UPDATE ${quoteSqliteIdent(tableName)} SET ${quoteSqliteIdent(colName)} = ? WHERE ${buildWherePredicate(pkColumns)}`;
}

export function buildRowDeleteSql(
  tableName: string,
  pkColumns: { name: string; value: unknown }[],
): string {
  return `DELETE FROM ${quoteSqliteIdent(tableName)} WHERE ${buildWherePredicate(pkColumns)}`;
}

export function buildRowInsertSql(tableName: string, columns: string[]): string {
  return `INSERT INTO ${quoteSqliteIdent(tableName)} (${columns.map(quoteSqliteIdent).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`;
}

export function getTablePrimaryKeys(table: SqliteTableSchema | null): SqliteColumnInfo[] {
  if (!table) {
    return [];
  }
  return table.columns
    .filter((c) => c.primaryKeyOrder > 0)
    .sort((a, b) => a.primaryKeyOrder - b.primaryKeyOrder);
}

export function canUseRowidFallback(table: SqliteTableSchema | null): boolean {
  return (
    table !== null &&
    table.type === "table" &&
    getTablePrimaryKeys(table).length === 0 &&
    !/without\s+rowid/i.test(table.sql ?? "")
  );
}

/**
 * Coerce string input to the appropriate SQLite bind value based on column declared type.
 * Falls back to the raw string on NaN / unsafe integer so SQLite handles or reports cleanly.
 */
export function coerceSqliteValue(
  raw: string,
  columnType?: string | null,
  treatAsNull = false,
): unknown {
  if (treatAsNull) {
    return null;
  }
  const typeUpper = (columnType ?? "").trim().toUpperCase();
  const trimmed = raw.trim();

  if (typeUpper.includes("BOOL")) {
    if (/^(true|1)$/i.test(trimmed)) {
      return 1;
    }
    if (/^(false|0)$/i.test(trimmed)) {
      return 0;
    }
    return raw;
  }

  if (typeUpper.includes("INT")) {
    if (/^[+-]?\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isSafeInteger(parsed)) {
        return parsed;
      }
    }
    return raw;
  }

  if (
    typeUpper.includes("REAL") ||
    typeUpper.includes("FLOA") ||
    typeUpper.includes("DOUB") ||
    typeUpper.includes("NUM")
  ) {
    if (trimmed !== "") {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
    return raw;
  }

  return raw;
}

export function cycleSortState(
  current: TableSortState | null,
  column: string,
): TableSortState | null {
  if (!current || current.column !== column) {
    return { column, dir: "asc" };
  }
  if (current.dir === "asc") {
    return { column, dir: "desc" };
  }
  return null;
}

export function buildTableBrowseSql(
  table: SqliteTableSchema,
  options: { filter?: string; sort?: TableSortState | null } = {},
): string {
  const selectCols = canUseRowidFallback(table)
    ? `rowid AS ${quoteSqliteIdent(INTERNAL_ROWID_COL)}, *`
    : "*";
  let sql = `SELECT ${selectCols} FROM ${quoteSqliteIdent(table.name)}`;

  const query = (options.filter ?? "").trim();
  if (query.length > 0 && table.columns.length > 0) {
    const escaped = query.replace(/'/g, "''");
    const predicates = table.columns.map(
      (col) => `CAST(${quoteSqliteIdent(col.name)} AS TEXT) LIKE '%${escaped}%'`,
    );
    sql += ` WHERE ${predicates.join(" OR ")}`;
  }

  const sort = options.sort;
  if (sort && table.columns.some((c) => c.name === sort.column)) {
    sql += ` ORDER BY ${quoteSqliteIdent(sort.column)} ${sort.dir === "desc" ? "DESC" : "ASC"}`;
  }

  return sql;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerUrlDownload(url: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function sanitizeFileStem(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_") || "query_result";
}

function visibleColumnIndices(columns: string[]): { name: string; idx: number }[] {
  return columns
    .map((name, idx) => ({ name, idx }))
    .filter((entry) => entry.name !== INTERNAL_ROWID_COL);
}

function escapeCsvField(val: unknown): string {
  if (val === null || val === undefined) {
    return "";
  }
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRowsToCsv(columns: string[], rows: unknown[][], baseName: string): void {
  const visible = visibleColumnIndices(columns);
  const lines = [
    visible.map((c) => escapeCsvField(c.name)).join(","),
    ...rows.map((row) => visible.map((c) => escapeCsvField(row[c.idx])).join(",")),
  ];
  const blob = new Blob([`${lines.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" });
  triggerBlobDownload(blob, `${sanitizeFileStem(baseName)}.csv`);
}

export function exportRowsToJson(columns: string[], rows: unknown[][], baseName: string): void {
  const visible = visibleColumnIndices(columns);
  const payload = rows.map((row) => {
    const obj: Record<string, unknown> = {};
    for (const col of visible) {
      obj[col.name] = row[col.idx] ?? null;
    }
    return obj;
  });
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
    type: "application/json;charset=utf-8",
  });
  triggerBlobDownload(blob, `${sanitizeFileStem(baseName)}.json`);
}
