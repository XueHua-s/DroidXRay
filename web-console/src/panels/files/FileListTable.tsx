import {
  IconChevronLeft,
  IconDownload,
  IconFile,
  IconFolder,
  IconSearch,
  IconTrash,
  IconX,
} from "../../components/Icons";
import { EmptyState } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import { type FileEntry, formatBytes, formatShortDateTime } from "../../transport";

export function FileListTable({
  entries,
  totalCount,
  currentPath,
  nameFilter,
  selectedPath,
  onNameFilterChange,
  onNavigateUp,
  onOpenEntry,
  onDownloadEntry,
  onRequestDelete,
}: {
  entries: FileEntry[];
  totalCount: number;
  currentPath: string;
  nameFilter: string;
  selectedPath: string | null;
  onNameFilterChange: (next: string) => void;
  onNavigateUp: () => void;
  onOpenEntry: (entry: FileEntry) => void;
  onDownloadEntry: (relPath: string, name: string) => void;
  onRequestDelete: (entry: FileEntry) => void;
}) {
  const { locale, t } = useI18n();
  const hasParent = currentPath.length > 0;

  return (
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Quick filename filter */}
      <div class="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5">
        <div class="relative flex-1 max-w-xs">
          <IconSearch size={11} class="pointer-events-none absolute left-2 top-1.5 dm-text-muted" />
          <input
            type="text"
            value={nameFilter}
            onInput={(e) => onNameFilterChange((e.currentTarget as HTMLInputElement).value)}
            placeholder={ml(locale, "filterFiles")}
            class="dm-input w-full py-0.5 pl-6 pr-6 font-mono-tabular text-[11px]"
          />
          {nameFilter && (
            <button
              type="button"
              onClick={() => onNameFilterChange("")}
              aria-label={t("common.close")}
              class="absolute right-1 top-1 rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
            >
              <IconX size={10} />
            </button>
          )}
        </div>
        {nameFilter.trim() && (
          <span class="font-mono-tabular text-[10px] dm-text-muted">
            {entries.length} / {totalCount}
          </span>
        )}
      </div>

      <div class="flex-1 overflow-y-auto px-3 pb-3">
        {!hasParent && entries.length === 0 ? (
          <EmptyState title={t("files.emptyDirTitle")} description={t("files.emptyDirDesc")} />
        ) : (
          <table class="dm-table font-mono-tabular text-[11px]">
            <thead>
              <tr>
                <th class="px-2.5 py-2 font-semibold">{t("files.colName")}</th>
                <th class="w-24 px-2 py-2 text-right font-semibold">{t("files.colSize")}</th>
                <th class="w-36 px-2 py-2 font-semibold">{t("files.colModified")}</th>
                <th class="w-20 px-2.5 py-2 text-right font-semibold">{t("files.colActions")}</th>
              </tr>
            </thead>
            <tbody>
              {hasParent && (
                <tr onClick={onNavigateUp} class="cursor-pointer">
                  <td class="px-2.5 py-1.5" colSpan={4}>
                    <div class="flex items-center gap-2 dm-text-secondary">
                      <IconChevronLeft size={13} class="shrink-0 dm-text-muted" />
                      <span class="font-semibold dm-text">..</span>
                      <span class="text-[10px] dm-text-muted">{ml(locale, "parentDir")}</span>
                    </div>
                  </td>
                </tr>
              )}
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={4} class="px-4 py-6 text-center dm-text-muted">
                    {t("files.emptyDirTitle")}
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const selected = selectedPath === entry.relativePath;
                  return (
                    <tr
                      key={entry.relativePath}
                      onClick={() => onOpenEntry(entry)}
                      class={`cursor-pointer ${selected ? "dm-row-selected" : ""}`}
                    >
                      <td class="px-2.5 py-1.5">
                        <div class="flex items-center gap-2 min-w-0">
                          {entry.isDirectory ? (
                            <IconFolder size={13} class="shrink-0 text-[var(--dm-warning-dot)]" />
                          ) : (
                            <IconFile size={13} class="shrink-0 text-[var(--dm-info-dot)]" />
                          )}
                          <span class="truncate font-medium dm-text" title={entry.name}>
                            {entry.name}
                          </span>
                        </div>
                      </td>
                      <td class="px-2 py-1.5 text-right dm-text-secondary">
                        {entry.isDirectory ? "—" : formatBytes(entry.sizeBytes)}
                      </td>
                      <td class="px-2 py-1.5 dm-text-muted">
                        {formatShortDateTime(entry.lastModifiedMs)}
                      </td>
                      <td class="px-2.5 py-1.5 text-right">
                        <div class="inline-flex items-center gap-1">
                          {!entry.isDirectory && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDownloadEntry(entry.relativePath, entry.name);
                              }}
                              title={t("files.downloadRaw")}
                              aria-label={t("files.downloadRaw")}
                              class="dm-btn p-1"
                            >
                              <IconDownload size={12} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRequestDelete(entry);
                            }}
                            title={t("common.delete")}
                            aria-label={t("common.delete")}
                            class="dm-btn-danger p-1"
                          >
                            <IconTrash size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
