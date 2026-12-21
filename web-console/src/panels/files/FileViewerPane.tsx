import { useEffect, useRef, useState } from "preact/hooks";
import { IconDownload, IconX } from "../../components/Icons";
import { Badge, CopyButton } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import {
  type FsFileResponse,
  formatBytes,
  formatShortDateTime,
  tryPrettyJson,
} from "../../transport";

export function FileViewerPane({
  file,
  content,
  loadingMore,
  saving,
  onDirtyChange,
  onSaveText,
  onLoadMore,
  onDownload,
  onClose,
}: {
  file: FsFileResponse;
  content: string;
  loadingMore: boolean;
  saving: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onSaveText: (newText: string) => Promise<void>;
  onLoadMore: () => void;
  onDownload: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(content);
  const canEdit = !file.isBinary && !file.truncated;
  const dirty = canEdit && draft !== content;

  const latestRef = useRef({ draft, dirty, canEdit, saving, onSaveText });
  latestRef.current = { draft, dirty, canEdit, saving, onSaveText };

  useEffect(() => {
    setDraft(content);
  }, [content, file.relativePath]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        const cur = latestRef.current;
        if (cur.canEdit) {
          e.preventDefault();
          if (cur.dirty && !cur.saving) {
            void cur.onSaveText(cur.draft);
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleFormatJson = () => {
    const res = tryPrettyJson(draft);
    if (res.isJson) {
      setDraft(res.formatted);
    }
  };

  const saveShortcut = navigator.platform?.includes("Mac") ? "⌘S" : "Ctrl+S";

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-surface)]">
      <div class="dm-toolbar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="truncate font-mono-tabular text-xs font-semibold dm-text">
              {file.relativePath}
              {dirty && (
                <span class="ml-0.5 text-[var(--dm-warning-text)]" title={t("files.unsaved")}>
                  *
                </span>
              )}
            </span>
            <Badge tone={file.isBinary ? "purple" : "info"}>
              {file.isBinary ? t("files.binaryPreview") : file.encoding}
            </Badge>
            {dirty && <Badge tone="warning">{t("files.unsaved")}</Badge>}
          </div>
          <div class="mt-0.5 font-mono-tabular text-[10px] dm-text-muted">
            {formatBytes(file.sizeBytes)} ·{" "}
            {t("files.modified", { time: formatShortDateTime(file.lastModifiedMs) })}
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={handleFormatJson}
                class="dm-btn whitespace-nowrap px-2 py-1 text-[11px]"
              >
                {t("files.prettyJson")}
              </button>
              <button
                type="button"
                disabled={!dirty || saving}
                title={`${t("files.saveTitle")} (${saveShortcut})`}
                onClick={() => void onSaveText(draft)}
                class="dm-btn-primary whitespace-nowrap px-2.5 py-1 text-[11px]"
              >
                {saving ? t("common.saving") : `${t("common.save")} (${saveShortcut})`}
              </button>
            </>
          )}

          <CopyButton text={draft} />

          <button
            type="button"
            onClick={onDownload}
            class="dm-btn whitespace-nowrap px-2 py-1 text-[11px]"
          >
            <IconDownload size={12} />
            <span>{t("files.download")}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            class="dm-btn-ghost p-1"
            aria-label={t("files.closeViewer")}
            title={t("files.closeViewer")}
          >
            <IconX size={14} />
          </button>
        </div>
      </div>

      {file.truncated && file.nextOffsetBytes !== null && (
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dm-warning-border)] bg-[var(--dm-warning-bg)] px-3.5 py-1.5 text-[11px] text-[var(--dm-warning-text)]">
          <span>
            {t("files.partialSlice", {
              loaded: formatBytes(file.nextOffsetBytes),
              total: formatBytes(file.sizeBytes),
            })}
          </span>
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            class="dm-btn whitespace-nowrap px-2.5 py-0.5 font-mono-tabular text-[11px]"
          >
            {loadingMore
              ? t("common.loading")
              : t("files.loadNextChunk", { offset: file.nextOffsetBytes })}
          </button>
        </div>
      )}

      <div class="flex-1 overflow-hidden p-3">
        {file.isBinary ? (
          <pre class="dm-code h-full overflow-auto p-3 font-mono-tabular text-[11px] leading-relaxed text-[var(--dm-purple-text)]">
            {content || t("files.emptyBinary")}
          </pre>
        ) : (
          <textarea
            value={draft}
            readOnly={file.truncated}
            onInput={(e) => setDraft((e.currentTarget as HTMLTextAreaElement).value)}
            spellcheck={false}
            class="dm-input h-full w-full resize-none bg-[var(--dm-code-bg)] p-3 font-mono-tabular text-xs leading-relaxed"
          />
        )}
      </div>
    </div>
  );
}
