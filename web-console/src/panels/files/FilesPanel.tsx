import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import {
  IconDownload,
  IconFile,
  IconFolder,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconUpload,
} from "../../components/Icons";
import { EmptyState, ErrorBanner } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import {
  type DroidXRayRpcClient,
  type FileEntry,
  type FsDirectoryResponse,
  type FsFileResponse,
  formatBytes,
  formatShortDateTime,
  type SandboxRoot,
} from "../../transport";
import { FileUploadDropStrip, NewFileModal } from "./FileUploadAndCreate";
import { FileViewerPane } from "./FileViewerPane";

const ROOTS: { id: SandboxRoot; label: string }[] = [
  { id: "files", label: "filesDir" },
  { id: "cache", label: "cacheDir" },
  { id: "external_files", label: "externalFilesDir" },
];

export function FilesPanel({
  rpc,
  onToast,
}: {
  rpc: DroidXRayRpcClient;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
  const { t } = useI18n();
  const [root, setRoot] = useState<SandboxRoot>("files");
  const [currentPath, setCurrentPath] = useState("");
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [openFile, setOpenFile] = useState<FsFileResponse | null>(null);
  const [openContent, setOpenContent] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [savingFile, setSavingFile] = useState(false);

  const [dragging, setDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ name: string; pct: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [newFileOpen, setNewFileOpen] = useState(false);

  const loadDirectory = useCallback(
    async (targetRoot: SandboxRoot, relPath: string) => {
      setLoading(true);
      try {
        const res = await rpc.callTool<FsDirectoryResponse>("fs_list_or_read", {
          root: targetRoot,
          relativePath: relPath,
        });
        setEntries(res.entries ?? []);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : t("files.listFailed"));
        setEntries([]);
      } finally {
        setLoading(false);
      }
    },
    [rpc, t],
  );

  useEffect(() => {
    void loadDirectory(root, currentPath);
  }, [root, currentPath, loadDirectory]);

  const handleOpenEntry = async (entry: FileEntry) => {
    if (entry.isDirectory) {
      setCurrentPath(entry.relativePath);
      return;
    }
    setLoading(true);
    try {
      const res = await rpc.callTool<FsFileResponse>("fs_list_or_read", {
        root,
        relativePath: entry.relativePath,
        offsetBytes: 0,
        maxBytes: 16384,
      });
      setOpenFile(res);
      setOpenContent(res.content ?? "");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("files.openFailed", { name: entry.name }));
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!openFile?.truncated || openFile.nextOffsetBytes === null) {
      return;
    }
    setLoadingMore(true);
    try {
      const next = await rpc.callTool<FsFileResponse>("fs_list_or_read", {
        root,
        relativePath: openFile.relativePath,
        offsetBytes: openFile.nextOffsetBytes,
        maxBytes: 16384,
      });
      setOpenFile(next);
      setOpenContent((prev) => prev + (next.content ?? ""));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("files.chunkFailed"));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSaveText = async (newText: string) => {
    if (!openFile) {
      return;
    }
    setSavingFile(true);
    try {
      await rpc.callTool("fs_write_or_delete", {
        root,
        relativePath: openFile.relativePath,
        action: "WRITE_TEXT",
        content: newText,
      });
      setOpenContent(newText);
      onToast("success", t("files.savedToast", { path: openFile.relativePath }));
      await loadDirectory(root, currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("files.saveFailed"));
    } finally {
      setSavingFile(false);
    }
  };

  const handleDeleteEntry = async (entry: FileEntry) => {
    if (!window.confirm(t("files.confirmDelete", { path: entry.relativePath, root }))) {
      return;
    }
    try {
      await rpc.callTool("fs_write_or_delete", {
        root,
        relativePath: entry.relativePath,
        action: "DELETE",
      });
      if (openFile?.relativePath === entry.relativePath) {
        setOpenFile(null);
      }
      onToast("info", t("files.deletedToast", { name: entry.name }));
      await loadDirectory(root, currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("files.deleteFailed"));
    }
  };

  const handleDownloadEntry = async (relPath: string, name: string) => {
    try {
      await rpc.downloadFile(root, relPath, name);
      onToast("success", t("files.downloadedToast", { name }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("files.downloadFailed"));
    }
  };

  const uploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) {
      return;
    }
    for (const file of Array.from(fileList)) {
      const targetPath = currentPath ? `${currentPath}/${file.name}` : file.name;
      setUploadProgress({ name: file.name, pct: 0 });
      try {
        await rpc.uploadFile(root, targetPath, file, (pct) => {
          setUploadProgress({ name: file.name, pct });
        });
        onToast(
          "success",
          t("files.uploadedToast", { name: file.name }),
          `${formatBytes(file.size)} -> ${root}/${targetPath}`,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : t("files.uploadFailed", { name: file.name }));
      } finally {
        setUploadProgress(null);
      }
    }
    await loadDirectory(root, currentPath);
  };

  const handleCreateTextFile = async (cleanedName: string, content: string) => {
    const targetPath = currentPath ? `${currentPath}/${cleanedName}` : cleanedName;
    setSavingFile(true);
    try {
      await rpc.callTool("fs_write_or_delete", {
        root,
        relativePath: targetPath,
        action: "WRITE_TEXT",
        content,
      });
      setNewFileOpen(false);
      onToast("success", t("files.createdToast", { path: targetPath }));
      await loadDirectory(root, currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("files.createFailed"));
    } finally {
      setSavingFile(false);
    }
  };

  const pathSegments = currentPath ? currentPath.split("/").filter(Boolean) : [];

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-bg)]">
      <div class="dm-toolbar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="dm-segmented">
            {ROOTS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setRoot(r.id);
                  setCurrentPath("");
                  setOpenFile(null);
                }}
                class={`dm-tab font-mono-tabular ${root === r.id ? "dm-tab-active" : ""}`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div class="flex items-center gap-0.5 font-mono-tabular text-xs dm-text-secondary">
            <button
              type="button"
              onClick={() => setCurrentPath("")}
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
                    onClick={() => setCurrentPath(segPath)}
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
          <button
            type="button"
            onClick={() => setNewFileOpen(true)}
            class="dm-btn px-2.5 py-1 text-xs"
          >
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
              void uploadFiles(input.files);
              input.value = "";
            }}
          />

          <button
            type="button"
            onClick={() => void loadDirectory(root, currentPath)}
            class="dm-btn p-1.5"
            title={t("files.refreshTitle")}
            aria-label={t("files.refreshTitle")}
          >
            <IconRefresh size={13} class={loading ? "animate-spin text-[var(--dm-accent)]" : ""} />
          </button>
        </div>
      </div>

      {error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      <div class="grid flex-1 overflow-hidden lg:grid-cols-12">
        <div
          class={`flex flex-col overflow-hidden border-r dm-border bg-[var(--dm-surface)] ${
            openFile ? "lg:col-span-6" : "lg:col-span-12"
          }`}
        >
          <FileUploadDropStrip
            root={root}
            currentPath={currentPath}
            dragging={dragging}
            uploadProgress={uploadProgress}
            onDropFiles={(files) => void uploadFiles(files)}
            onDragStateChange={setDragging}
          />

          <div class="flex-1 overflow-y-auto p-3">
            {entries.length === 0 ? (
              <EmptyState title={t("files.emptyDirTitle")} description={t("files.emptyDirDesc")} />
            ) : (
              <table class="dm-table font-mono-tabular text-[11px]">
                <thead>
                  <tr>
                    <th class="px-2.5 py-2 font-semibold">{t("files.colName")}</th>
                    <th class="w-24 px-2 py-2 text-right font-semibold">{t("files.colSize")}</th>
                    <th class="w-40 px-2 py-2 font-semibold">{t("files.colModified")}</th>
                    <th class="w-24 px-2.5 py-2 text-right font-semibold">
                      {t("files.colActions")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => {
                    const selected = openFile?.relativePath === entry.relativePath;
                    return (
                      <tr
                        key={entry.relativePath}
                        onClick={() => void handleOpenEntry(entry)}
                        class={`cursor-pointer ${selected ? "dm-row-selected" : ""}`}
                      >
                        <td class="px-2.5 py-1.5">
                          <div class="flex items-center gap-2 min-w-0">
                            {entry.isDirectory ? (
                              <IconFolder size={13} class="shrink-0 text-[var(--dm-warning-dot)]" />
                            ) : (
                              <IconFile size={13} class="shrink-0 text-[var(--dm-info-dot)]" />
                            )}
                            <span class="truncate font-medium dm-text">{entry.name}</span>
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
                                  void handleDownloadEntry(entry.relativePath, entry.name);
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
                                void handleDeleteEntry(entry);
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
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {openFile && (
          <div class="overflow-hidden lg:col-span-6">
            <FileViewerPane
              file={openFile}
              content={openContent}
              loadingMore={loadingMore}
              saving={savingFile}
              onSaveText={handleSaveText}
              onLoadMore={() => void handleLoadMore()}
              onDownload={() =>
                void handleDownloadEntry(
                  openFile.relativePath,
                  openFile.relativePath.split("/").pop() ?? "file.bin",
                )
              }
              onClose={() => setOpenFile(null)}
            />
          </div>
        )}
      </div>

      <NewFileModal
        open={newFileOpen}
        root={root}
        currentPath={currentPath}
        saving={savingFile}
        onCreate={handleCreateTextFile}
        onClose={() => setNewFileOpen(false)}
      />
    </div>
  );
}
