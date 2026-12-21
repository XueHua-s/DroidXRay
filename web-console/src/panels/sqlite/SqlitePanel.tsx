import { useState } from "preact/hooks";
import { ConfirmModal } from "../../components/Modal";
import { EmptyState } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import type { DroidXRayRpcClient } from "../../transport";
import { SqliteEditorPane } from "./SqliteEditorPane";
import { SqliteResultsTable } from "./SqliteResultsTable";
import { SqliteSchemaSidebar } from "./SqliteSchemaSidebar";
import { useSqliteWorkspace } from "./useSqliteWorkspace";

export function SqlitePanel({
  rpc,
  initialDb,
  onToast,
}: {
  rpc: DroidXRayRpcClient;
  initialDb?: string | null;
  onToast: (kind: "success" | "info" | "error", title: string, detail?: string) => void;
}) {
  const { t } = useI18n();
  const [editorCollapsed, setEditorCollapsed] = useState(false);
  const ws = useSqliteWorkspace({ rpc, initialDb, onToast });

  const runShortcut = `${navigator.platform?.includes("Mac") ? "⌘" : "Ctrl"}+Enter`;
  const pending = ws.pendingConfirm;
  const confirmTitle =
    pending?.kind === "clearTable"
      ? t("sqlite.clearTable")
      : pending
        ? t("sqlite.deleteRowTooltip", { key: pending.keyLabel })
        : "";
  const confirmDesc =
    pending?.kind === "clearTable"
      ? t("sqlite.confirmClearTable", { table: pending.tableName })
      : pending
        ? t("sqlite.confirmDeleteRow", {
            key: pending.keyLabel,
            table: pending.tableName,
          })
        : "";

  const editorNode = (
    <SqliteEditorPane
      mode={ws.mode}
      onModeChange={ws.setMode}
      selectedDb={ws.selectedDb}
      sqlText={ws.sqlText}
      onSqlTextChange={ws.setSqlText}
      allowFullTableMutation={ws.allowFullTableMutation}
      onAllowFullTableMutationChange={ws.setAllowFullTableMutation}
      loading={ws.loading}
      mutating={ws.mutating}
      error={ws.error}
      onDismissError={ws.clearError}
      mutationResult={ws.mutationResult}
      runShortcut={runShortcut}
      collapsed={editorCollapsed}
      onToggleCollapse={() => setEditorCollapsed((v) => !v)}
      onExportDb={ws.exportDb}
      onExecute={() => void ws.executeEditor()}
    />
  );

  const resultsNode = (
    <div class="h-full overflow-hidden bg-[var(--dm-bg)]">
      {ws.queryResult ? (
        <SqliteResultsTable
          result={ws.queryResult}
          tableSchema={ws.activeTableSchema}
          canInlineEdit={ws.activeTableSchema !== null}
          mutating={ws.mutating}
          tableFilter={ws.tableFilter}
          onTableFilterChange={ws.setTableFilter}
          tableSort={ws.tableSort}
          onToggleSort={ws.toggleSort}
          pageSize={ws.pageSize}
          onPageSizeChange={ws.changePageSize}
          exportBaseName={ws.activeTableSchema?.name ?? ws.selectedDb ?? "query"}
          onCommitCellEdit={ws.commitCellEdit}
          onRequestDeleteRow={(pkColumns, keyLabel) => {
            if (!ws.activeTableSchema) return;
            ws.setPendingConfirm({
              kind: "deleteRow",
              tableName: ws.activeTableSchema.name,
              pkColumns,
              keyLabel,
            });
          }}
          onInsertRow={ws.insertRow}
          onRequestClearTable={() => {
            if (ws.activeTableSchema?.type === "table") {
              ws.setPendingConfirm({ kind: "clearTable", tableName: ws.activeTableSchema.name });
            }
          }}
          onPageChange={ws.changePage}
        />
      ) : (
        <div class="p-6">
          <EmptyState title={t("sqlite.emptyTitle")} description={t("sqlite.emptyDesc")} />
        </div>
      )}
    </div>
  );

  const rightWorkspace = editorCollapsed ? (
    <div class="flex h-full flex-col overflow-hidden bg-[var(--dm-bg)]">
      {editorNode}
      <div class="min-h-0 flex-1 overflow-hidden">{resultsNode}</div>
    </div>
  ) : (
    <SplitPane
      direction="vertical"
      storageKey="sqlite-editor"
      defaultFirstPx={176}
      minFirstPx={108}
      minSecondPx={180}
      first={editorNode}
      second={resultsNode}
    />
  );

  return (
    <div class="h-full overflow-hidden bg-[var(--dm-bg)]">
      <SplitPane
        storageKey="sqlite-sidebar"
        defaultFirstPx={252}
        minFirstPx={185}
        maxFirstPx={440}
        collapsibleFirst
        first={
          <SqliteSchemaSidebar
            databases={ws.databases}
            selectedDb={ws.selectedDb}
            schema={ws.schema}
            activeTable={ws.activeTable}
            loading={ws.loading}
            onSelectDb={ws.setSelectedDb}
            onSelectTable={ws.selectTable}
            onRefresh={() => void ws.loadDatabases()}
          />
        }
        second={rightWorkspace}
      />

      <ConfirmModal
        open={pending !== null}
        danger
        busy={ws.mutating}
        title={confirmTitle}
        description={confirmDesc}
        confirmLabel={pending?.kind === "clearTable" ? t("sqlite.clearTable") : t("common.delete")}
        onConfirm={ws.confirmPending}
        onClose={() => ws.setPendingConfirm(null)}
      />
    </div>
  );
}
