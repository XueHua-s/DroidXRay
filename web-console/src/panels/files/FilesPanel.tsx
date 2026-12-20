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
import {
  type DroidMcpRpcClient,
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
  rpc: DroidMcpRpcClient;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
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
        setError(err instanceof Error ? err.message : "Failed to list directory");
        setEntries([]);
      } finally {
        setLoading(false);
      }
    },
    [rpc],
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
      setError(err instanceof Error ? err.message : `Failed to open ${entry.name}`);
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
      setError(err instanceof Error ? err.message : "Failed to read next file chunk");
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
      onToast("success", `Saved ${openFile.relativePath}`);
      await loadDirectory(root, currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save file");
    } finally {
      setSavingFile(false);
    }
  };

  const handleDeleteEntry = async (entry: FileEntry) => {
    if (!window.confirm(`Delete "${entry.relativePath}" from ${root}?`)) {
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
      onToast("info", `Deleted ${entry.name}`);
      await loadDirectory(root, currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete entry");
    }
  };

  const handleDownloadEntry = async (relPath: string, name: string) => {
    try {
      await rpc.downloadFile(root, relPath, name);
      onToast("success", `Downloaded ${name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "File download failed");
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
          `Uploaded ${file.name}`,
          `${formatBytes(file.size)} -> ${root}/${targetPath}`,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : `Upload failed for ${file.name}`);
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
      onToast("success", `Created ${targetPath}`);
      await loadDirectory(root, currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create file");
    } finally {
      setSavingFile(false);
    }
  };

  const pathSegments = currentPath ? currentPath.split("/").filter(Boolean) : [];

  return (
    <div class="flex h-full flex-col overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2633] bg-[#0e131b] px-3.5 py-2">
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-1">
            {ROOTS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setRoot(r.id);
                  setCurrentPath("");
                  setOpenFile(null);
                }}
                class={`rounded px-2.5 py-1 font-mono-tabular text-xs font-medium ${
                  root === r.id
                    ? "border border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                    : "text-zinc-400 hover:bg-[#161d29]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div class="flex items-center gap-1 font-mono-tabular text-xs text-zinc-400">
            <button
              type="button"
              onClick={() => setCurrentPath("")}
              class="rounded px-1.5 py-0.5 hover:bg-[#161d29] hover:text-zinc-100"
            >
              /
            </button>
            {pathSegments.map((seg, idx) => {
              const segPath = pathSegments.slice(0, idx + 1).join("/");
              return (
                <span key={segPath} class="flex items-center gap-1">
                  <span class="text-zinc-600">/</span>
                  <button
                    type="button"
                    onClick={() => setCurrentPath(segPath)}
                    class="rounded px-1.5 py-0.5 hover:bg-[#161d29] hover:text-zinc-100"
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
            class="inline-flex items-center gap-1 rounded border border-[#253042] bg-[#151b26] px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-500"
          >
            <IconPlus size={12} />
            New File
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            class="inline-flex items-center gap-1 rounded border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
          >
            <IconUpload size={12} />
            Upload Binary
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
            class="rounded border border-[#253042] bg-[#151b26] p-1 text-zinc-300 hover:border-zinc-500"
            title="Refresh directory"
          >
            <IconRefresh size={13} class={loading ? "animate-spin" : ""} />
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
          class={`flex flex-col overflow-hidden border-r border-[#1e2633] ${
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
              <EmptyState
                title="Directory is empty"
                description="Drag and drop test assets above or create a new text/JSON config file."
              />
            ) : (
              <table class="w-full border-collapse text-left font-mono-tabular text-[11px]">
                <thead class="sticky top-0 border-b border-[#1e2633] bg-[#0e131b] text-[10px] uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th class="px-2.5 py-2">Name</th>
                    <th class="w-24 px-2 py-2 text-right">Size</th>
                    <th class="w-40 px-2 py-2">Modified</th>
                    <th class="w-24 px-2.5 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#171d28]">
                  {entries.map((entry) => {
                    const selected = openFile?.relativePath === entry.relativePath;
                    return (
                      <tr
                        key={entry.relativePath}
                        onClick={() => void handleOpenEntry(entry)}
                        class={`cursor-pointer transition ${
                          selected
                            ? "bg-cyan-500/12 text-zinc-100"
                            : "hover:bg-[#131924] text-zinc-200"
                        }`}
                      >
                        <td class="px-2.5 py-1.5">
                          <div class="flex items-center gap-2">
                            {entry.isDirectory ? (
                              <IconFolder size={13} class="text-amber-300" />
                            ) : (
                              <IconFile size={13} class="text-cyan-300" />
                            )}
                            <span class="truncate">{entry.name}</span>
                          </div>
                        </td>
                        <td class="px-2 py-1.5 text-right text-zinc-400">
                          {entry.isDirectory ? "—" : formatBytes(entry.sizeBytes)}
                        </td>
                        <td class="px-2 py-1.5 text-zinc-500">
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
                                title="Download raw file"
                                class="rounded border border-[#2a3444] bg-[#151b26] p-1 text-zinc-300 hover:border-cyan-500/50 hover:text-cyan-200"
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
                              title="Delete"
                              class="rounded border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20"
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
