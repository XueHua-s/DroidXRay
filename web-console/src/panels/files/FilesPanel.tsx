import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { ConfirmModal, ErrorBanner } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import {
  type DroidXRayRpcClient,
  type FileEntry,
  type FsDirectoryResponse,
  type FsFileResponse,
  formatBytes,
  type SandboxRoot,
} from "../../transport";
import { FileListTable } from "./FileListTable";
import { FilesToolbar } from "./FilesToolbar";
import { FileUploadDropStrip, NewFileModal } from "./FileUploadAndCreate";
import { FileViewerPane } from "./FileViewerPane";

type PendingDiscard =
  | { kind: "close" }
  | { kind: "openFile"; entry: FileEntry }
  | { kind: "switchRoot"; root: SandboxRoot };

export function FilesPanel({
  rpc,
  onToast,
}: {
  rpc: DroidXRayRpcClient;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
  const { locale, t } = useI18n();
  const [root, setRoot] = useState<SandboxRoot>("files");
  const [currentPath, setCurrentPath] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [openFile, setOpenFile] = useState<FsFileResponse | null>(null);
  const [openContent, setOpenContent] = useState("");
  const [viewerDirty, setViewerDirty] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savingFile, setSavingFile] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<FileEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscard | null>(null);

  const [dragging, setDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ name: string; pct: number } | null>(null);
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
    setNameFilter("");
    void loadDirectory(root, currentPath);
  }, [root, currentPath, loadDirectory]);

  const filteredEntries = useMemo(() => {
    const q = nameFilter.trim().toLowerCase();
    return q ? entries.filter((e) => e.name.toLowerCase().includes(q)) : entries;
  }, [entries, nameFilter]);

  const openFileNow = async (entry: FileEntry) => {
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
      setViewerDirty(false);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("files.openFailed", { name: entry.name }));
    } finally {
      setLoading(false);
    }
  };

  const handleOpenEntry = (entry: FileEntry) => {
    if (entry.isDirectory) {
      setCurrentPath(entry.relativePath);
      return;
    }
    if (openFile?.relativePath === entry.relativePath) {
      return;
    }
    if (viewerDirty) {
      setPendingDiscard({ kind: "openFile", entry });
      return;
    }
    void openFileNow(entry);
  };

  const handleRequestCloseViewer = () => {
    if (viewerDirty) {
      setPendingDiscard({ kind: "close" });
      return;
    }
    setOpenFile(null);
    setViewerDirty(false);
  };

  const handleRequestSwitchRoot = (nextRoot: SandboxRoot) => {
    if (nextRoot === root) {
      return;
    }
    if (viewerDirty) {
      setPendingDiscard({ kind: "switchRoot", root: nextRoot });
      return;
    }
    setRoot(nextRoot);
    setCurrentPath("");
    setOpenFile(null);
    setViewerDirty(false);
  };

  const handleConfirmDiscard = async () => {
    const action = pendingDiscard;
    setPendingDiscard(null);
    setViewerDirty(false);
    if (!action) {
      return;
    }
    if (action.kind === "close") {
      setOpenFile(null);
    } else if (action.kind === "switchRoot") {
      setRoot(action.root);
      setCurrentPath("");
      setOpenFile(null);
    } else {
      await openFileNow(action.entry);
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
      setViewerDirty(false);
      onToast("success", t("files.savedToast", { path: openFile.relativePath }));
      await loadDirectory(root, currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("files.saveFailed"));
    } finally {
      setSavingFile(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) {
      return;
    }
    setDeleting(true);
    try {
      await rpc.callTool("fs_write_or_delete", {
        root,
        relativePath: pendingDelete.relativePath,
        action: "DELETE",
      });
      if (openFile?.relativePath === pendingDelete.relativePath) {
        setOpenFile(null);
        setViewerDirty(false);
      }
      onToast("info", t("files.deletedToast", { name: pendingDelete.name }));
      setPendingDelete(null);
      await loadDirectory(root, currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("files.deleteFailed"));
    } finally {
      setDeleting(false);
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
      <FilesToolbar
        root={root}
        pathSegments={pathSegments}
        loading={loading}
        onSelectRoot={handleRequestSwitchRoot}
        onNavigatePath={setCurrentPath}
        onNewFile={() => setNewFileOpen(true)}
        onUploadFiles={(files) => void uploadFiles(files)}
        onRefresh={() => void loadDirectory(root, currentPath)}
      />

      {error && (
        <div class="p-3 pb-0">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      <div class="min-h-0 flex-1 overflow-hidden">
        <SplitPane
          storageKey="files-explorer"
          defaultRatio={0.48}
          minFirstPx={260}
          minSecondPx={320}
          secondHidden={!openFile}
          first={
            <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-surface)]">
              <FileUploadDropStrip
                root={root}
                currentPath={currentPath}
                dragging={dragging}
                uploadProgress={uploadProgress}
                onDropFiles={(files) => void uploadFiles(files)}
                onDragStateChange={setDragging}
              />
              <FileListTable
                entries={filteredEntries}
                totalCount={entries.length}
                currentPath={currentPath}
                nameFilter={nameFilter}
                selectedPath={openFile?.relativePath ?? null}
                onNameFilterChange={setNameFilter}
                onNavigateUp={() => setCurrentPath(pathSegments.slice(0, -1).join("/"))}
                onOpenEntry={handleOpenEntry}
                onDownloadEntry={(relPath, name) => void handleDownloadEntry(relPath, name)}
                onRequestDelete={setPendingDelete}
              />
            </div>
          }
          second={
            openFile ? (
              <FileViewerPane
                file={openFile}
                content={openContent}
                loadingMore={loadingMore}
                saving={savingFile}
                onDirtyChange={setViewerDirty}
                onSaveText={handleSaveText}
                onLoadMore={() => void handleLoadMore()}
                onDownload={() =>
                  void handleDownloadEntry(
                    openFile.relativePath,
                    openFile.relativePath.split("/").pop() ?? "file.bin",
                  )
                }
                onClose={handleRequestCloseViewer}
              />
            ) : null
          }
        />
      </div>

      <NewFileModal
        open={newFileOpen}
        root={root}
        currentPath={currentPath}
        saving={savingFile}
        onCreate={handleCreateTextFile}
        onClose={() => setNewFileOpen(false)}
      />

      <ConfirmModal
        open={pendingDelete !== null}
        danger
        busy={deleting}
        title={t("common.delete")}
        description={
          pendingDelete ? t("files.confirmDelete", { path: pendingDelete.relativePath, root }) : ""
        }
        confirmLabel={t("common.delete")}
        onConfirm={handleConfirmDelete}
        onClose={() => setPendingDelete(null)}
      />

      <ConfirmModal
        open={pendingDiscard !== null}
        danger
        title={ml(locale, "discardTitle")}
        description={ml(locale, "discardDesc", { path: openFile?.relativePath ?? "" })}
        confirmLabel={t("common.close")}
        onConfirm={handleConfirmDiscard}
        onClose={() => setPendingDiscard(null)}
      />
    </div>
  );
}
