import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { useI18n } from "../../i18n";
import type {
  DroidXRayRpcClient,
  SqliteDatabaseInfo,
  SqliteListDbsResponse,
  SqliteMutationResponse,
  SqliteQueryResponse,
  SqliteSchemaResponse,
  SqliteTableSchema,
} from "../../transport";
import type { SqlMode } from "./SqliteEditorPane";
import {
  buildCellUpdateSql,
  buildRowDeleteSql,
  buildRowInsertSql,
  buildTableBrowseSql,
  cycleSortState,
  quoteSqliteIdent,
  type TableSortState,
  triggerUrlDownload,
} from "./sqliteExportAndQuery";

export type SqlitePendingConfirm =
  | { kind: "clearTable"; tableName: string }
  | {
      kind: "deleteRow";
      tableName: string;
      pkColumns: { name: string; value: unknown }[];
      keyLabel: string;
    };

/**
 * Stateful SQLite workspace controller encapsulating database/schema discovery,
 * query/mutation RPCs, PK-and-rowid SQL generation, debounced filtering, sorting,
 * pagination, and destructive confirmation flows.
 */
export function useSqliteWorkspace({
  rpc,
  initialDb,
  onToast,
}: {
  rpc: DroidXRayRpcClient;
  initialDb?: string | null;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
  const { t } = useI18n();
  const [databases, setDatabases] = useState<SqliteDatabaseInfo[]>([]);
  const [selectedDb, setSelectedDb] = useState<string | null>(initialDb ?? null);
  const [schema, setSchema] = useState<SqliteSchemaResponse | null>(null);
  const [activeTable, setActiveTable] = useState<string | null>(null);

  const [mode, setMode] = useState<SqlMode>("query");
  const [sqlText, setSqlText] = useState("SELECT name, type FROM sqlite_master WHERE type='table'");
  const [allowFullTableMutation, setAllowFullTableMutation] = useState(false);
  const [pageSize, setPageSize] = useState(50);
  const [tableFilter, setTableFilter] = useState("");
  const [tableSort, setTableSort] = useState<TableSortState | null>(null);

  const [queryResult, setQueryResult] = useState<SqliteQueryResponse | null>(null);
  const [mutationResult, setMutationResult] = useState<SqliteMutationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<SqlitePendingConfirm | null>(null);

  // Suppresses the debounced filter effect on programmatic table/sort/page transitions
  // that already issued an immediate browse query, preventing duplicate RPC round-trips.
  const skipFilterEffectRef = useRef(true);

  const loadDatabases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await rpc.callTool<SqliteListDbsResponse>("db_inspect_schema", {});
      const list = res.databases ?? [];
      setDatabases(list);
      setError(null);
      if (initialDb && list.some((d) => d.name === initialDb)) {
        setSelectedDb(initialDb);
      } else if (!selectedDb && list.length > 0 && list[0]) {
        setSelectedDb(list[0].name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sqlite.inspectFailed"));
    } finally {
      setLoading(false);
    }
  }, [rpc, initialDb, selectedDb, t]);

  useEffect(() => {
    void loadDatabases();
  }, [loadDatabases]);

  useEffect(() => {
    if (initialDb) {
      setSelectedDb(initialDb);
    }
  }, [initialDb]);

  const loadSchema = useCallback(
    async (dbName: string) => {
      setLoading(true);
      try {
        const res = await rpc.callTool<SqliteSchemaResponse>("db_inspect_schema", { dbName });
        setSchema(res);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : t("sqlite.schemaFailed", { dbName }));
        setSchema(null);
      } finally {
        setLoading(false);
      }
    },
    [rpc, t],
  );

  useEffect(() => {
    if (selectedDb) {
      skipFilterEffectRef.current = true;
      setActiveTable(null);
      setTableFilter("");
      setTableSort(null);
      setQueryResult(null);
      setMutationResult(null);
      void loadSchema(selectedDb);
    }
  }, [selectedDb, loadSchema]);

  const runQuery = useCallback(
    async (dbName: string, sql: string, offset = 0, limit = 50) => {
      setLoading(true);
      setError(null);
      setMutationResult(null);
      try {
        const res = await rpc.callTool<SqliteQueryResponse>("db_execute_query", {
          dbName,
          sql,
          limit,
          offset,
        });
        setQueryResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : t("sqlite.queryFailed"));
      } finally {
        setLoading(false);
      }
    },
    [rpc, t],
  );

  const activeTableSchema = useMemo(
    () => schema?.tables.find((tbl) => tbl.name === activeTable) ?? null,
    [schema, activeTable],
  );

  const browseTable = useCallback(
    async (
      dbName: string,
      table: SqliteTableSchema,
      offset: number,
      limit: number,
      filter: string,
      sort: TableSortState | null,
    ) => {
      const baseSql = buildTableBrowseSql(table, { filter, sort });
      setSqlText(`${baseSql} LIMIT ${limit} OFFSET ${offset}`);
      await runQuery(dbName, baseSql, offset, limit);
    },
    [runQuery],
  );

  useEffect(() => {
    if (skipFilterEffectRef.current) {
      skipFilterEffectRef.current = false;
      return;
    }
    if (!selectedDb || !activeTableSchema) return;
    const timer = setTimeout(() => {
      void browseTable(selectedDb, activeTableSchema, 0, pageSize, tableFilter, tableSort);
    }, 200);
    return () => clearTimeout(timer);
  }, [tableFilter, selectedDb, activeTableSchema, pageSize, tableSort, browseTable]);

  const runTableMutation = async (opts: {
    sql: string;
    bindArgs?: unknown[];
    allowFull?: boolean;
    toastKind: "success" | "info";
    toastTitle: string;
    fallbackErr: string;
    resetOffset?: boolean;
  }) => {
    if (!selectedDb || !activeTableSchema) return;
    setMutating(true);
    setError(null);
    try {
      const res = await rpc.callTool<SqliteMutationResponse>("db_execute_mutation", {
        dbName: selectedDb,
        sql: opts.sql,
        ...(opts.bindArgs ? { bindArgs: opts.bindArgs } : {}),
        ...(opts.allowFull ? { allowFullTableMutation: true } : {}),
      });
      setMutationResult(res);
      onToast(
        opts.toastKind,
        opts.toastTitle,
        t("sqlite.affectedRows", { rows: res.affectedRows }),
      );
      await browseTable(
        selectedDb,
        activeTableSchema,
        opts.resetOffset ? 0 : (queryResult?.offset ?? 0),
        pageSize,
        tableFilter,
        tableSort,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : opts.fallbackErr);
    } finally {
      setMutating(false);
    }
  };

  const selectTable = (table: SqliteTableSchema) => {
    if (!selectedDb) return;
    skipFilterEffectRef.current = true;
    setActiveTable(table.name);
    setTableFilter("");
    setTableSort(null);
    setMode("query");
    void browseTable(selectedDb, table, 0, pageSize, "", null);
  };

  const toggleSort = (column: string) => {
    if (!selectedDb || !activeTableSchema) return;
    const nextSort = cycleSortState(tableSort, column);
    setTableSort(nextSort);
    skipFilterEffectRef.current = true;
    void browseTable(selectedDb, activeTableSchema, 0, pageSize, tableFilter, nextSort);
  };

  const changePageSize = (nextSize: number) => {
    setPageSize(nextSize);
    if (!selectedDb) return;
    if (activeTableSchema) {
      skipFilterEffectRef.current = true;
      void browseTable(selectedDb, activeTableSchema, 0, nextSize, tableFilter, tableSort);
    } else if (sqlText.trim()) {
      void runQuery(selectedDb, sqlText.trim(), 0, nextSize);
    }
  };

  const executeEditor = async () => {
    if (!selectedDb || !sqlText.trim()) return;
    if (mode === "query") {
      await runQuery(selectedDb, sqlText.trim(), 0, pageSize);
      return;
    }
    setMutating(true);
    setError(null);
    try {
      const res = await rpc.callTool<SqliteMutationResponse>("db_execute_mutation", {
        dbName: selectedDb,
        sql: sqlText.trim(),
        allowFullTableMutation,
      });
      setMutationResult(res);
      onToast("success", t("sqlite.mutationCommitted", { rows: res.affectedRows }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sqlite.mutationFailed"));
    } finally {
      setMutating(false);
    }
  };

  const commitCellEdit = (
    _rowIndex: number,
    colName: string,
    newValue: unknown,
    pkColumns: { name: string; value: unknown }[],
  ) => {
    const table = activeTableSchema?.name ?? "";
    return runTableMutation({
      sql: buildCellUpdateSql(table, colName, pkColumns),
      bindArgs: [newValue, ...pkColumns.map((pk) => pk.value)],
      toastKind: "success",
      toastTitle: t("sqlite.updatedCell", { table, column: colName }),
      fallbackErr: t("sqlite.inlineUpdateFailed"),
    });
  };

  const insertRow = async (values: Record<string, unknown>) => {
    const cols = Object.keys(values);
    if (cols.length === 0) {
      setError(t("sqlite.needOneColumn"));
      return;
    }
    const table = activeTableSchema?.name ?? "";
    await runTableMutation({
      sql: buildRowInsertSql(table, cols),
      bindArgs: cols.map((c) => values[c]),
      toastKind: "success",
      toastTitle: t("sqlite.insertedRow", { table }),
      fallbackErr: t("sqlite.rowInsertFailed"),
      resetOffset: true,
    });
  };

  const confirmPending = async () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.kind === "clearTable") {
      await runTableMutation({
        sql: `DELETE FROM ${quoteSqliteIdent(pendingConfirm.tableName)}`,
        allowFull: true,
        toastKind: "info",
        toastTitle: t("sqlite.clearedTable", { table: pendingConfirm.tableName }),
        fallbackErr: t("sqlite.mutationFailed"),
        resetOffset: true,
      });
    } else {
      await runTableMutation({
        sql: buildRowDeleteSql(pendingConfirm.tableName, pendingConfirm.pkColumns),
        bindArgs: pendingConfirm.pkColumns.map((pk) => pk.value),
        toastKind: "info",
        toastTitle: t("sqlite.deletedRow", { table: pendingConfirm.tableName }),
        fallbackErr: t("sqlite.rowDeleteFailed"),
      });
    }
    setPendingConfirm(null);
  };

  const exportDb = () => {
    if (!selectedDb) return;
    triggerUrlDownload(rpc.buildDbDownloadUrl(selectedDb), selectedDb);
    onToast("info", t("files.downloadedToast", { name: selectedDb }));
  };

  const changePage = (nextOffset: number) => {
    if (!selectedDb) return;
    if (activeTableSchema) {
      void browseTable(selectedDb, activeTableSchema, nextOffset, pageSize, tableFilter, tableSort);
    } else {
      void runQuery(selectedDb, sqlText.trim(), nextOffset, pageSize);
    }
  };

  return {
    databases,
    selectedDb,
    setSelectedDb,
    schema,
    activeTable,
    activeTableSchema,
    mode,
    setMode,
    sqlText,
    setSqlText,
    allowFullTableMutation,
    setAllowFullTableMutation,
    pageSize,
    tableFilter,
    setTableFilter,
    tableSort,
    queryResult,
    mutationResult,
    loading,
    mutating,
    error,
    clearError: () => setError(null),
    pendingConfirm,
    setPendingConfirm,
    loadDatabases,
    selectTable,
    toggleSort,
    changePageSize,
    executeEditor,
    commitCellEdit,
    insertRow,
    confirmPending,
    exportDb,
    changePage,
  };
}
