import { useState } from "preact/hooks";
import { IconUpload } from "../../components/Icons";
import { Modal } from "../../components/ShellPrimitives";
import type { SandboxRoot } from "../../transport";

export function FileUploadDropStrip({
  root,
  currentPath,
  dragging,
  uploadProgress,
  onDropFiles,
  onDragStateChange,
}: {
  root: SandboxRoot;
  currentPath: string;
  dragging: boolean;
  uploadProgress: { name: string; pct: number } | null;
  onDropFiles: (files: FileList | null) => void;
  onDragStateChange: (active: boolean) => void;
}) {
  return (
    <section
      aria-label="File upload dropzone"
      onDragOver={(e) => {
        e.preventDefault();
        onDragStateChange(true);
      }}
      onDragLeave={() => onDragStateChange(false)}
      onDrop={(e) => {
        e.preventDefault();
        onDragStateChange(false);
        onDropFiles(e.dataTransfer?.files ?? null);
      }}
      class={`mx-3 mt-3 flex items-center justify-between gap-2 rounded border border-dashed px-3 py-2 text-xs transition ${
        dragging
          ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
          : "border-[#253042] bg-[#0c1016] text-zinc-400"
      }`}
    >
      <div class="flex items-center gap-2">
        <IconUpload size={14} class={dragging ? "text-emerald-300" : "text-zinc-500"} />
        <span>
          {uploadProgress
            ? `Uploading ${uploadProgress.name}... ${uploadProgress.pct}%`
            : `Drop files here to stream upload to ${root}/${currentPath || ""} (up to 32 MB)`}
        </span>
      </div>
      {uploadProgress && (
        <div class="h-1.5 w-32 overflow-hidden rounded-full bg-[#1a2230]">
          <div
            class="h-full bg-emerald-400 transition-all"
            style={{ width: `${uploadProgress.pct}%` }}
          />
        </div>
      )}
    </section>
  );
}

export function NewFileModal({
  open,
  root,
  currentPath,
  saving,
  onCreate,
  onClose,
}: {
  open: boolean;
  root: SandboxRoot;
  currentPath: string;
  saving: boolean;
  onCreate: (fileName: string, content: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [content, setContent] = useState("");

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const cleaned = name.trim().replace(/^\/+/, "");
    if (!cleaned) {
      return;
    }
    await onCreate(cleaned, content);
    setName("");
    setContent("");
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Sandbox Text File"
      subtitle={`Destination: ${root}/${currentPath ? `${currentPath}/` : ""}`}
      maxWidth="max-w-md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} class="space-y-3">
        <div>
          <label for="new-file-name" class="block text-xs text-zinc-300">
            File Name (or relative sub-path)
          </label>
          <input
            id="new-file-name"
            type="text"
            value={name}
            onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
            placeholder="config/feature_flags.json"
            class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] px-2.5 py-1.5 font-mono-tabular text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label for="new-file-content" class="block text-xs text-zinc-300">
            UTF-8 Content
          </label>
          <textarea
            id="new-file-content"
            rows={6}
            value={content}
            onInput={(e) => setContent((e.currentTarget as HTMLTextAreaElement).value)}
            class="mt-1 w-full rounded border border-[#253042] bg-[#0a0c10] p-2.5 font-mono-tabular text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div class="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            class="rounded border border-[#2a3444] bg-[#151b26] px-3 py-1.5 text-xs text-zinc-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            class="rounded border border-emerald-500/45 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-100"
          >
            Create File
          </button>
        </div>
      </form>
    </Modal>
  );
}
