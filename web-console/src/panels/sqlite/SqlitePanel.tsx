import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { IconPlay } from "../../components/Icons";
import { Badge, EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import type {
  DroidMcpRpcClient,
  SqliteDatabaseInfo,
  SqliteListDbsResponse,
  SqliteMutationResponse,
  SqliteQueryResponse,
  SqliteSchemaResponse,
  SqliteTableSchema,
} from "../../transport";
import { quoteSqliteIdent, SqliteResultsTable } from "./SqliteResultsTable";
import { SqliteSchemaSidebar } from "./SqliteSchemaSidebar";

type SqlMode = "query" | "mutation";

export function SqlitePanel({
  rpc,
  initialDb,
  onToast,
}: {
  rpc: DroidMcpRpcClient;
  initialDb?: string | null;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
  const [databases, setDatabases] = useState<SqliteDatabaseInfo[]>([]);
  const [selectedDb, setSelectedDb] = useState<string | null>(initialDb ?? null);
  const [schema, setSchema] = useState<SqliteSchemaResponse | null>(null);
  const [activeTable, setActiveTable] = useState<string | null>(null);

  const [mode, setMode] = useState<SqlMode>("query");
  const [sqlText, setSqlText] = useState("SELECT name, type FROM sqlite_master WHERE type='table'");
  const [allowFullTableMutation, setAllowFullTableMutation] = useState(false);

  const [queryResult, setQueryResult] = useState<SqliteQueryResponse | null>(null);
  const [mutationResult, setMutationResult] = useState<SqliteMutationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setError(err instanceof Error ? err.message : "Failed to inspect SQLite databases");
    } finally {
      setLoading(false);
    }
  }, [rpc, initialDb, selectedDb]);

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
        setError(err instanceof Error ? err.message : `Failed to load schema for ${dbName}`);
        setSchema(null);
      } finally {
        setLoading(false);
      }
    },
    [rpc],
  );

  useEffect(() => {
    if (selectedDb) {
      setActiveTable(null);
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
        setError(err instanceof Error ? err.message : "Query execution failed");
      } finally {
        setLoading(false);
      }
    },
    [rpc],
  );

  const handleSelectTable = (table: SqliteTableSchema) => {
    if (!selectedDb) {
      return;
    }
    setActiveTable(table.name);
    setMode("query");
    const sql = `SELECT * FROM ${quoteSqliteIdent(table.name)} LIMIT 50 OFFSET 0`;
    setSqlText(sql);
    void runQuery(selectedDb, `SELECT * FROM ${quoteSqliteIdent(table.name)}`, 0, 50);
  };

  const handleExecuteEditor = async () => {
    if (!selectedDb || !sqlText.trim()) {
      return;
    }
    if (mode === "query") {
      await runQuery(selectedDb, sqlText.trim(), 0, 50);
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
      onToast("success", `Mutation committed (${res.affectedRows} rows affected)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mutation failed");
    } finally {
      setMutating(false);
    }
  };

  const activeTableSchema = useMemo(
    () => schema?.tables.find((t) => t.name === activeTable) ?? null,
    [schema, activeTable],
  );

  const handleCommitCellEdit = async (
    _rowIndex: number,
    colName: string,
    newValue: unknown,
    pkColumns: { name: string; value: unknown }[],
  ) => {
    if (!selectedDb || !activeTableSchema) {
      return;
    }
    setMutating(true);
    setError(null);
    try {
      const whereClause = pkColumns.map((pk) => `${quoteSqliteIdent(pk.name)} = ?`).join(" AND ");
      const sql = `UPDATE ${quoteSqliteIdent(activeTableSchema.name)} SET ${quoteSqliteIdent(colName)} = ? WHERE ${whereClause}`;
      const bindArgs = [newValue, ...pkColumns.map((pk) => pk.value)];
      const res = await rpc.callTool<SqliteMutationResponse>("db_execute_mutation", {
        dbName: selectedDb,
        sql,
        bindArgs,
      });
      setMutationResult(res);
      onToast(
        "success",
        `Updated ${activeTableSchema.name}.${colName}`,
        `affectedRows = ${res.affectedRows}`,
      );
      await runQuery(
        selectedDb,
        `SELECT * FROM ${quoteSqliteIdent(activeTableSchema.name)}`,
        queryResult?.offset ?? 0,
        queryResult?.limit ?? 50,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Inline row UPDATE failed");
    } finally {
      setMutating(false);
    }
  };

  const handleDeleteRow = async (pkColumns: { name: string; value: unknown }[]) => {
    if (!selectedDb || !activeTableSchema) {
      return;
    }
    setMutating(true);
    setError(null);
    try {
      const whereClause = pkColumns.map((pk) => `${quoteSqliteIdent(pk.name)} = ?`).join(" AND ");
      const sql = `DELETE FROM ${quoteSqliteIdent(activeTableSchema.name)} WHERE ${whereClause}`;
      const bindArgs = pkColumns.map((pk) => pk.value);
      const res = await rpc.callTool<SqliteMutationResponse>("db_execute_mutation", {
        dbName: selectedDb,
        sql,
        bindArgs,
      });
      setMutationResult(res);
      onToast(
        "info",
        `Deleted row from ${activeTableSchema.name}`,
        `affectedRows = ${res.affectedRows}`,
      );
      await runQuery(
        selectedDb,
        `SELECT * FROM ${quoteSqliteIdent(activeTableSchema.name)}`,
        queryResult?.offset ?? 0,
        queryResult?.limit ?? 50,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Row DELETE failed");
    } finally {
      setMutating(false);
    }
  };

  const handleInsertRow = async (values: Record<string, unknown>) => {
    if (!selectedDb || !activeTableSchema) {
      return;
    }
    const cols = Object.keys(values);
    if (cols.length === 0) {
      setError("Provide at least one column value to insert.");
      return;
    }
    setMutating(true);
    setError(null);
    try {
      const colList = cols.map(quoteSqliteIdent).join(", ");
      const placeholders = cols.map(() => "?").join(", ");
      const sql = `INSERT INTO ${quoteSqliteIdent(activeTableSchema.name)} (${colList}) VALUES (${placeholders})`;
      const res = await rpc.callTool<SqliteMutationResponse>("db_execute_mutation", {
        dbName: selectedDb,
        sql,
        bindArgs: cols.map((c) => values[c]),
      });
      setMutationResult(res);
      onToast(
        "success",
        `Inserted row into ${activeTableSchema.name}`,
        `affectedRows = ${res.affectedRows}`,
      );
      await runQuery(
        selectedDb,
        `SELECT * FROM ${quoteSqliteIdent(activeTableSchema.name)}`,
        0,
        queryResult?.limit ?? 50,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Row INSERT failed");
    } finally {
      setMutating(false);
    }
  };

  return (
    <div class="flex h-full overflow-hidden">
      <SqliteSchemaSidebar
        databases={databases}
        selectedDb={selectedDb}
        schema={schema}
        activeTable={activeTable}
        loading={loading}
        onSelectDb={setSelectedDb}
        onSelectTable={handleSelectTable}
        onRefresh={() => void loadDatabases()}
      />

      <div class="flex flex-1 flex-col overflow-hidden">
        {/* SQL Editor Bar */}
        <div class="border-b border-[#1e2633] bg-[#0e131b] p-3 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode("query")}
                class={`rounded px-2.5 py-1 text-xs font-medium ${
                  mode === "query"
                    ? "border border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                    : "text-zinc-400 hover:bg-[#161d29]"
                }`}
              >
                Read-Only Query
              </button>
              <button
                type="button"
                onClick={() => setMode("mutation")}
                class={`rounded px-2.5 py-1 text-xs font-medium ${
                  mode === "mutation"
                    ? "border border-amber-500/45 bg-amber-500/15 text-amber-200"
                    : "text-zinc-400 hover:bg-[#161d29]"
                }`}
              >
                Mutation (INSERT / UPDATE / DELETE)
              </button>
              {selectedDb && <Badge tone="zinc">{selectedDb}</Badge>}
            </div>

            <div class="flex items-center gap-2.5">
              {mode === "mutation" && (
                <label class="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-amber-300">
                  <input
                    type="checkbox"
                    checked={allowFullTableMutation}
                    onChange={(e) =>
                      setAllowFullTableMutation((e.currentTarget as HTMLInputElement).checked)
                    }
                    class="accent-amber-500"
                  />
                  allowFullTableMutation
                </label>
              )}

              <button
                type="button"
                disabled={!selectedDb || loading || mutating}
                onClick={() => void handleExecuteEditor()}
                class="inline-flex items-center gap-1.5 rounded border border-emerald-500/45 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
              >
                <IconPlay size={12} />
                Run ({navigator.platform?.includes("Mac") ? "⌘" : "Ctrl"}+Enter)
              </button>
            </div>
          </div>

          <textarea
            rows={3}
            value={sqlText}
            onInput={(e) => setSqlText((e.currentTarget as HTMLTextAreaElement).value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleExecuteEditor();
              }
            }}
            placeholder='SELECT * FROM "users" LIMIT 50 OFFSET 0'
            class="w-full rounded border border-[#253042] bg-[#0a0c10] p-2.5 font-mono-tabular text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
          />

          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
          {mutationResult && (
            <div class="flex items-center justify-between rounded border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 font-mono-tabular text-xs text-emerald-200">
              <span>
                Mutation OK — affectedRows: <strong>{mutationResult.affectedRows}</strong>
                {mutationResult.lastInsertRowId !== undefined && mutationResult.lastInsertRowId > 0
                  ? ` · lastInsertRowId: ${mutationResult.lastInsertRowId}`
                  : ""}
              </span>
              <span class="text-emerald-300/80">{mutationResult.durationMs} ms</span>
            </div>
          )}
        </div>

        {/* Results */}
        <div class="flex-1 overflow-hidden">
          {queryResult ? (
            <SqliteResultsTable
              result={queryResult}
              tableSchema={activeTableSchema}
              canInlineEdit={activeTableSchema !== null}
              mutating={mutating}
              onCommitCellEdit={handleCommitCellEdit}
              onDeleteRow={handleDeleteRow}
              onInsertRow={handleInsertRow}
              onPageChange={(nextOffset) => {
                if (!selectedDb) {
                  return;
                }
                const baseSql = activeTableSchema
                  ? `SELECT * FROM ${quoteSqliteIdent(activeTableSchema.name)}`
                  : sqlText.trim();
                void runQuery(selectedDb, baseSql, nextOffset, queryResult.limit);
              }}
            />
          ) : (
            <div class="p-6">
              <EmptyState
                title="Select a table or execute a SQL query"
                description="Click any table in the left sidebar to browse rows with inline PK cell editing, or write custom SQL above."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
