import { useEffect, useState } from "preact/hooks";
import { IconDownload, IconX } from "../../components/Icons";
import { Badge, CopyButton } from "../../components/ShellPrimitives";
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
  onSaveText,
  onLoadMore,
  onDownload,
  onClose,
}: {
  file: FsFileResponse;
  content: string;
  loadingMore: boolean;
  saving: boolean;
  onSaveText: (newText: string) => Promise<void>;
  onLoadMore: () => void;
  onDownload: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(content);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDraft(content);
    setDirty(false);
  }, [content, file.relativePath]);

  const handleFormatJson = () => {
    const res = tryPrettyJson(draft);
    if (res.isJson) {
      setDraft(res.formatted);
      setDirty(true);
    }
  };

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[#0c1016]">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2633] bg-[#10151e] px-3.5 py-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="truncate font-mono-tabular text-xs font-semibold text-zinc-100">
              {file.relativePath}
            </span>
            <Badge tone={file.isBinary ? "violet" : "cyan"}>
              {file.isBinary ? "binary / hex-preview" : file.encoding}
            </Badge>
            {dirty && <Badge tone="amber">unsaved</Badge>}
          </div>
          <div class="mt-0.5 font-mono-tabular text-[10px] text-zinc-500">
            {formatBytes(file.sizeBytes)} · modified {formatShortDateTime(file.lastModifiedMs)}
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          {!file.isBinary && !file.truncated && (
            <>
              <button
                type="button"
                onClick={handleFormatJson}
                class="whitespace-nowrap rounded border border-[#253042] bg-[#151b26] px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-500"
              >
                Pretty JSON
              </button>
              <button
                type="button"
                disabled={!dirty || saving}
                title="Save UTF-8 text via fs_write_or_delete (WRITE_TEXT)"
                onClick={() => void onSaveText(draft)}
                class="whitespace-nowrap rounded border border-emerald-500/45 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-40"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </>
          )}

          <CopyButton text={draft} label="Copy" />

          <button
            type="button"
            onClick={onDownload}
            class="whitespace-nowrap inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/25"
          >
            <IconDownload size={12} />
            Download
          </button>

          <button
            type="button"
            onClick={onClose}
            class="rounded p-1 text-zinc-400 hover:bg-[#1a2230] hover:text-zinc-100"
            aria-label="Close file viewer"
          >
            <IconX size={14} />
          </button>
        </div>
      </div>

      {file.truncated && file.nextOffsetBytes !== null && (
        <div class="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-[11px] text-amber-200">
          <span>
            Showing partial file slice ({formatBytes(file.nextOffsetBytes)} of{" "}
            {formatBytes(file.sizeBytes)} loaded). Load full file before editing.
          </span>
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            class="rounded border border-amber-400/45 bg-amber-500/20 px-2.5 py-0.5 font-mono-tabular text-[11px] font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-50"
          >
            {loadingMore ? "Loading..." : `Load Next Chunk (${file.nextOffsetBytes} B)`}
          </button>
        </div>
      )}

      <div class="flex-1 overflow-hidden p-3">
        {file.isBinary ? (
          <pre class="h-full overflow-auto rounded border border-[#1e2633] bg-[#0a0c10] p-3 font-mono-tabular text-[11px] leading-relaxed text-violet-200">
            {content || "(empty binary file)"}
          </pre>
        ) : (
          <textarea
            value={draft}
            readOnly={file.truncated}
            onInput={(e) => {
              setDraft((e.currentTarget as HTMLTextAreaElement).value);
              setDirty(true);
            }}
            spellcheck={false}
            class="h-full w-full resize-none rounded border border-[#1e2633] bg-[#0a0c10] p-3 font-mono-tabular text-xs leading-relaxed text-zinc-100 focus:border-cyan-500 focus:outline-none"
          />
        )}
      </div>
    </div>
  );
}
