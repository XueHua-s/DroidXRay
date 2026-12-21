import { useState } from "preact/hooks";
import { IconUpload } from "../../components/Icons";
import { Modal } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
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
  const { t } = useI18n();
  const target = `${root}/${currentPath || ""}`;

  return (
    <section
      aria-label={t("files.dropzoneAria")}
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
      class={`mx-3 mt-3 flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-xs transition ${
        dragging
          ? "border-[var(--dm-accent)] bg-[var(--dm-selected)] text-[var(--dm-accent-text)]"
          : "border-[var(--dm-border-strong)] bg-[var(--dm-subtle)] dm-text-secondary"
      }`}
    >
      <div class="flex items-center gap-2 min-w-0">
        <IconUpload
          size={14}
          class={dragging ? "shrink-0 text-[var(--dm-accent)]" : "shrink-0 dm-text-muted"}
        />
        <span class="truncate">
          {uploadProgress
            ? t("files.uploading", { name: uploadProgress.name, pct: uploadProgress.pct })
            : t("files.dropzoneText", { target })}
        </span>
      </div>
      {uploadProgress && (
        <div class="h-1.5 w-32 shrink-0 overflow-hidden rounded-full bg-[var(--dm-border)]">
          <div
            class="h-full bg-[var(--dm-accent)] transition-all"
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
  const { t } = useI18n();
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

  const target = `${root}/${currentPath ? `${currentPath}/` : ""}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("files.newFileTitle")}
      subtitle={t("files.newFileSubtitle", { target })}
      maxWidth="max-w-md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} class="space-y-3">
        <div>
          <label for="new-file-name" class="block text-xs font-medium dm-text">
            {t("files.fileNameLabel")}
          </label>
          <input
            id="new-file-name"
            type="text"
            value={name}
            onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
            placeholder={t("files.fileNamePlaceholder")}
            class="dm-input mt-1 w-full px-2.5 py-1.5 font-mono-tabular text-xs"
          />
        </div>
        <div>
          <label for="new-file-content" class="block text-xs font-medium dm-text">
            {t("files.utf8Content")}
          </label>
          <textarea
            id="new-file-content"
            rows={6}
            value={content}
            onInput={(e) => setContent((e.currentTarget as HTMLTextAreaElement).value)}
            class="dm-input mt-1 w-full bg-[var(--dm-code-bg)] p-2.5 font-mono-tabular text-xs"
          />
        </div>
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} class="dm-btn px-3 py-1.5 text-xs">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={saving} class="dm-btn-primary px-3.5 py-1.5 text-xs">
            {t("files.createFile")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
