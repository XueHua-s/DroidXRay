import { useState } from "preact/hooks";
import {
  IconChevronDown,
  IconChevronRight,
  IconDatabase,
  IconRefresh,
} from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import {
  formatBytes,
  type SqliteDatabaseInfo,
  type SqliteSchemaResponse,
  type SqliteTableSchema,
} from "../../transport";

export function SqliteSchemaSidebar({
  databases,
  selectedDb,
  schema,
  activeTable,
  loading,
  onSelectDb,
  onSelectTable,
  onRefresh,
}: {
  databases: SqliteDatabaseInfo[];
  selectedDb: string | null;
  schema: SqliteSchemaResponse | null;
  activeTable: string | null;
  loading: boolean;
  onSelectDb: (dbName: string) => void;
  onSelectTable: (table: SqliteTableSchema) => void;
  onRefresh: () => void;
}) {
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});

  const toggleExpand = (name: string) => {
    setExpandedTables((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <aside class="flex h-full w-64 shrink-0 flex-col border-r border-[#1e2633] bg-[#0c1016]">
      <div class="flex items-center justify-between border-b border-[#1e2633] px-3 py-2">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Databases ({databases.length})
        </span>
        <button
          type="button"
          onClick={onRefresh}
          title="Refresh database list"
          class="rounded p-1 text-zinc-400 hover:bg-[#161d29] hover:text-zinc-200"
        >
          <IconRefresh size={12} class={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {/* DB list */}
      <div class="max-h-40 overflow-y-auto border-b border-[#1e2633] p-1.5 space-y-1">
        {databases.length === 0 ? (
          <div class="px-2 py-3 text-[11px] text-zinc-500">No SQLite databases found.</div>
        ) : (
          databases.map((db) => {
            const active = db.name === selectedDb;
            return (
              <button
                key={db.name}
                type="button"
                onClick={() => onSelectDb(db.name)}
                class={`flex w-full items-center justify-between gap-1.5 rounded px-2 py-1.5 text-left text-xs transition ${
                  active
                    ? "border border-cyan-500/40 bg-cyan-500/12 text-cyan-100"
                    : "border border-transparent text-zinc-300 hover:bg-[#141a24]"
                }`}
              >
                <span class="flex items-center gap-1.5 min-w-0">
                  <IconDatabase size={12} class={active ? "text-cyan-300" : "text-zinc-500"} />
                  <span class="truncate font-mono-tabular">{db.name}</span>
                </span>
                <span class="shrink-0 font-mono-tabular text-[10px] text-zinc-500">
                  {formatBytes(db.sizeBytes)}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Tables & Views Schema Explorer */}
      <div class="flex items-center justify-between border-b border-[#1e2633] px-3 py-1.5">
        <span class="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Tables &amp; Views ({schema?.tables?.length ?? 0})
        </span>
        {schema && (
          <span class="font-mono-tabular text-[10px] text-zinc-500">v{schema.version}</span>
        )}
      </div>

      <div class="flex-1 overflow-y-auto p-1.5 space-y-1">
        {!schema ? (
          <div class="px-2 py-4 text-[11px] text-zinc-500">
            Select a database to inspect tables and DDL.
          </div>
        ) : schema.tables.length === 0 ? (
          <div class="px-2 py-4 text-[11px] text-zinc-500">Database has no tables.</div>
        ) : (
          schema.tables.map((tbl) => {
            const isExpanded = !!expandedTables[tbl.name];
            const isSelected = tbl.name === activeTable;
            return (
              <div
                key={tbl.name}
                class={`rounded border ${
                  isSelected
                    ? "border-emerald-500/35 bg-emerald-500/8"
                    : "border-transparent bg-transparent"
                }`}
              >
                <div class="flex items-center gap-1 px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => toggleExpand(tbl.name)}
                    class="rounded p-0.5 text-zinc-500 hover:text-zinc-200"
                    aria-label={`Toggle columns for ${tbl.name}`}
                  >
                    {isExpanded ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTable(tbl)}
                    class="flex flex-1 items-center justify-between gap-1 min-w-0 text-left font-mono-tabular text-[11px] text-zinc-200 hover:text-emerald-200"
                  >
                    <span class="truncate">{tbl.name}</span>
                    {tbl.type === "view" && <Badge tone="violet">view</Badge>}
                  </button>
                </div>

                {isExpanded && (
                  <div class="border-t border-[#1b2230] px-2.5 py-1.5 space-y-1.5 font-mono-tabular text-[10px]">
                    {tbl.columns.map((col) => (
                      <div key={col.name} class="flex items-center justify-between gap-1">
                        <span class="truncate text-zinc-300">
                          {col.primaryKeyOrder > 0 && (
                            <span class="mr-1 text-amber-400" title={`PK #${col.primaryKeyOrder}`}>
                              PK
                            </span>
                          )}
                          {col.name}
                        </span>
                        <span class="shrink-0 text-zinc-500">
                          {col.type || "ANY"}
                          {col.notNull ? " NN" : ""}
                        </span>
                      </div>
                    ))}
                    {tbl.indexes.length > 0 && (
                      <div class="border-t border-[#18202c] pt-1">
                        <div class="text-[9px] uppercase text-zinc-500">Indexes</div>
                        {tbl.indexes.map((idx) => (
                          <div
                            key={idx.name}
                            class="truncate text-cyan-400/90"
                            title={idx.sql ?? ""}
                          >
                            {idx.unique ? "UQ " : ""}
                            {idx.name}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
