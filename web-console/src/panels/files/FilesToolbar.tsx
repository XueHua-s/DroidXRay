import { useRef } from "preact/hooks";
import { IconPlus, IconRefresh, IconUpload } from "../../components/Icons";
import { useI18n } from "../../i18n";
import type { SandboxRoot } from "../../transport";

const ROOTS: { id: SandboxRoot; label: string }[] = [
  { id: "files", label: "filesDir" },
  { id: "cache", label: "cacheDir" },
  { id: "external_files", label: "externalFilesDir" },
];

export function FilesToolbar({
  root,
  pathSegments,
  loading,
  onSelectRoot,
  onNavigatePath,
  onNewFile,
  onUploadFiles,
  onRefresh,
}: {
  root: SandboxRoot;
  pathSegments: string[];
  loading: boolean;
  onSelectRoot: (nextRoot: SandboxRoot) => void;
  onNavigatePath: (path: string) => void;
  onNewFile: () => void;
  onUploadFiles: (files: FileList | null) => void;
  onRefresh: () => void;
}) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div class="dm-toolbar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
      <div class="flex flex-wrap items-center gap-2.5">
        <div class="dm-segmented">
          {ROOTS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRoot(r.id)}
              class={`dm-tab font-mono-tabular ${root === r.id ? "dm-tab-active" : ""}`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div class="flex items-center gap-0.5 font-mono-tabular text-xs dm-text-secondary">
          <button
            type="button"
            onClick={() => onNavigatePath("")}
            class="rounded-md px-1.5 py-0.5 transition hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
          >
            /
          </button>
          {pathSegments.map((seg, idx) => {
            const segPath = pathSegments.slice(0, idx + 1).join("/");
            return (
              <span key={segPath} class="flex items-center gap-0.5">
                <span class="dm-text-muted">/</span>
                <button
                  type="button"
                  onClick={() => onNavigatePath(segPath)}
                  class="rounded-md px-1.5 py-0.5 transition hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
                >
                  {seg}
                </button>
              </span>
            );
          })}
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button type="button" onClick={onNewFile} class="dm-btn px-2.5 py-1 text-xs">
          <IconPlus size={12} />
          <span>{t("files.newFile")}</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          class="dm-btn-primary px-2.5 py-1 text-xs"
        >
          <IconUpload size={12} />
          <span>{t("files.uploadBinary")}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          class="hidden"
          onChange={(e) => {
            const input = e.currentTarget as HTMLInputElement;
            onUploadFiles(input.files);
            input.value = "";
          }}
        />

        <button
          type="button"
          onClick={onRefresh}
          class="dm-btn p-1.5"
          title={t("files.refreshTitle")}
          aria-label={t("files.refreshTitle")}
        >
          <IconRefresh size={13} class={loading ? "animate-spin text-[var(--dm-accent)]" : ""} />
        </button>
      </div>
    </div>
  );
}
