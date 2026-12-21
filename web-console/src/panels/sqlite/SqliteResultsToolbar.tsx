import { IconDownload, IconPlus, IconSearch, IconTrash, IconX } from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import type { SqliteQueryResponse, SqliteTableSchema } from "../../transport";
import { exportRowsToCsv, exportRowsToJson, PAGE_SIZE_OPTIONS } from "./sqliteExportAndQuery";

export function SqliteResultsToolbar({
  result,
  tableSchema,
  editable,
  identityBadgeText,
  mutating,
  tableFilter,
  onTableFilterChange,
  pageSize,
  onPageSizeChange,
  exportBaseName,
  onOpenInsert,
  onRequestClearTable,
  onPageChange,
}: {
  result: SqliteQueryResponse;
  tableSchema: SqliteTableSchema | null;
  editable: boolean;
  identityBadgeText: string;
  mutating: boolean;
  tableFilter: string;
  onTableFilterChange: (next: string) => void;
  pageSize: number;
  onPageSizeChange: (nextSize: number) => void;
  exportBaseName: string;
  onOpenInsert: () => void;
  onRequestClearTable: () => void;
  onPageChange: (nextOffset: number) => void;
}) {
  const { locale, t } = useI18n();
  const canBrowseTable = tableSchema !== null;
  const canClearTable = tableSchema !== null && tableSchema.type === "table";

  return (
    <div class="dm-subbar flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]">
      <div class="flex flex-wrap items-center gap-2 font-mono-tabular">
        <span class="font-medium dm-text">
          {t("sqlite.rowsMeta", { count: result.rowCount, offset: result.offset })}
        </span>
        <span class="font-medium text-[var(--dm-success-text)]">{result.durationMs} ms</span>
        {editable ? (
          <Badge tone="success">{t("sqlite.inlineEditEnabled", { pks: identityBadgeText })}</Badge>
        ) : (
          tableSchema && <Badge tone="neutral">{t("sqlite.readOnlyResult")}</Badge>
        )}
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        {canBrowseTable && (
          <div class="relative">
            <IconSearch
              size={11}
              class="pointer-events-none absolute left-2 top-1.5 dm-text-muted"
            />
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
            onClick={onOpenInsert}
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
            onClick={onRequestClearTable}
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
  );
}
