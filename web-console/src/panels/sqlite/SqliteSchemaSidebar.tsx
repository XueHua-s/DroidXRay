import { useEffect, useMemo, useState } from "preact/hooks";
import {
  IconChevronDown,
  IconChevronRight,
  IconDatabase,
  IconRefresh,
  IconSearch,
  IconX,
} from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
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
  const { locale, t } = useI18n();
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});
  const [tableQuery, setTableQuery] = useState("");

  useEffect(() => {
    setTableQuery("");
  }, [selectedDb]);

  const toggleExpand = (name: string) => {
    setExpandedTables((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const filteredTables = useMemo(() => {
    const all = schema?.tables ?? [];
    const q = tableQuery.trim().toLowerCase();
    return q ? all.filter((tbl) => tbl.name.toLowerCase().includes(q)) : all;
  }, [schema, tableQuery]);

  return (
    <aside class="dm-sidebar-pane flex h-full w-full flex-col overflow-hidden">
      <div class="flex items-center justify-between border-b dm-border px-3 py-2">
        <span class="dm-section-title">{t("sqlite.databases", { count: databases.length })}</span>
        <button
          type="button"
          onClick={onRefresh}
          title={t("sqlite.refreshDbs")}
          aria-label={t("sqlite.refreshDbs")}
          class="dm-btn-ghost p-1"
        >
          <IconRefresh size={12} class={loading ? "animate-spin text-[var(--dm-accent)]" : ""} />
        </button>
      </div>

      {/* DB list */}
      <div class="max-h-40 overflow-y-auto border-b dm-border p-1.5 space-y-0.5">
        {databases.length === 0 ? (
          <div class="px-2 py-3 text-[11px] dm-text-muted">{t("sqlite.noDbs")}</div>
        ) : (
          databases.map((db) => {
            const active = db.name === selectedDb;
            return (
              <button
                key={db.name}
                type="button"
                onClick={() => onSelectDb(db.name)}
                class={`flex w-full items-center justify-between gap-1.5 rounded-md px-2 py-1.5 text-left text-xs transition ${
                  active
                    ? "border border-[var(--dm-selected-border)] bg-[var(--dm-selected)] font-medium text-[var(--dm-accent-text)]"
                    : "border border-transparent dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
                }`}
              >
                <span class="flex items-center gap-1.5 min-w-0">
                  <IconDatabase
                    size={12}
                    class={active ? "shrink-0 text-[var(--dm-accent)]" : "shrink-0 dm-text-muted"}
                  />
                  <span class="truncate font-mono-tabular">{db.name}</span>
                </span>
                <span class="shrink-0 font-mono-tabular text-[10px] dm-text-muted">
                  {formatBytes(db.sizeBytes)}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Tables & Views Schema Explorer */}
      <div class="flex items-center justify-between border-b dm-border bg-[var(--dm-subtle)] px-3 py-1.5">
        <span class="dm-section-title">
          {t("sqlite.tablesAndViews", {
            count: tableQuery.trim() ? filteredTables.length : (schema?.tables?.length ?? 0),
          })}
        </span>
        {schema && (
          <span class="font-mono-tabular text-[10px] dm-text-muted">v{schema.version}</span>
        )}
      </div>

      {schema && schema.tables.length > 0 && (
        <div class="border-b dm-border px-2 py-1.5">
          <div class="relative">
            <IconSearch
              size={11}
              class="pointer-events-none absolute left-2 top-1.5 dm-text-muted"
            />
            <input
              type="text"
              value={tableQuery}
              onInput={(e) => setTableQuery((e.currentTarget as HTMLInputElement).value)}
              placeholder={ml(locale, "filterTables")}
              class="dm-input w-full py-0.5 pl-6 pr-6 font-mono-tabular text-[11px]"
            />
            {tableQuery && (
              <button
                type="button"
                onClick={() => setTableQuery("")}
                aria-label={t("common.close")}
                class="absolute right-1 top-1 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
              >
                <IconX size={10} />
              </button>
            )}
          </div>
        </div>
      )}

      <div class="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {!schema ? (
          <div class="px-2 py-4 text-[11px] dm-text-muted">{t("sqlite.selectDbHint")}</div>
        ) : schema.tables.length === 0 ? (
          <div class="px-2 py-4 text-[11px] dm-text-muted">{t("sqlite.noTables")}</div>
        ) : filteredTables.length === 0 ? (
          <div class="px-2 py-4 text-[11px] dm-text-muted">{t("sqlite.zeroRows")}</div>
        ) : (
          filteredTables.map((tbl) => {
            const isExpanded = !!expandedTables[tbl.name];
            const isSelected = tbl.name === activeTable;
            return (
              <div
                key={tbl.name}
                class={`rounded-md border transition ${
                  isSelected
                    ? "border-[var(--dm-selected-border)] bg-[var(--dm-selected)]"
                    : "border-transparent hover:bg-[var(--dm-hover)]"
                }`}
              >
                <div class="flex items-center gap-1 px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => toggleExpand(tbl.name)}
                    class="rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
                    aria-label={tbl.name}
                  >
                    {isExpanded ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTable(tbl)}
                    title={tbl.name}
                    class={`flex flex-1 items-center justify-between gap-1 min-w-0 text-left font-mono-tabular text-[11px] ${
                      isSelected
                        ? "font-semibold text-[var(--dm-accent-text)]"
                        : "dm-text hover:text-[var(--dm-accent-text)]"
                    }`}
                  >
                    <span class="truncate">{tbl.name}</span>
                    {tbl.type === "view" && <Badge tone="purple">{t("sqlite.view")}</Badge>}
                  </button>
                </div>

                {isExpanded && (
                  <div class="border-t dm-border bg-[var(--dm-surface)] px-2.5 py-1.5 space-y-1.5 rounded-b-md font-mono-tabular text-[10px]">
                    {tbl.columns.map((col) => (
                      <div key={col.name} class="flex items-center justify-between gap-1">
                        <span class="truncate dm-text">
                          {col.primaryKeyOrder > 0 && (
                            <span
                              class="mr-1 inline-block rounded border px-1 py-px text-[9px] font-semibold dm-badge-warning"
                              title={`PK #${col.primaryKeyOrder}`}
                            >
                              PK
                            </span>
                          )}
                          {col.name}
                        </span>
                        <span class="shrink-0 dm-text-muted">
                          {col.type || "ANY"}
                          {col.notNull ? " NN" : ""}
                        </span>
                      </div>
                    ))}
                    {tbl.indexes.length > 0 && (
                      <div class="border-t dm-border pt-1.5 space-y-0.5">
                        <div class="text-[9px] font-semibold uppercase tracking-wider dm-text-muted">
                          {t("sqlite.indexes")}
                        </div>
                        {tbl.indexes.map((idx) => (
                          <div
                            key={idx.name}
                            class="truncate text-[var(--dm-info-text)]"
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
