import { useEffect, useMemo, useState } from "preact/hooks";
import { Badge, type BadgeTone } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import type { DroidXRayRpcClient, McpToolDescriptor, PanelId } from "../../transport";
import { MUTATING_TOOL_SET } from "./mcpTopologyData";
import { ToolPlaygroundPane } from "./ToolPlaygroundPane";

export function McpToolInspector({
  rpc,
  nodeTitle,
  nodeStatus,
  nodeStatusTone,
  nodeDescription,
  jumpPanelId,
  tools,
  onNavigatePanel,
  hideHeader = false,
}: {
  rpc: DroidXRayRpcClient;
  nodeTitle: string;
  nodeStatus?: string;
  nodeStatusTone?: BadgeTone;
  nodeDescription: string;
  jumpPanelId?: PanelId;
  tools: McpToolDescriptor[];
  onNavigatePanel: (panel: PanelId) => void;
  hideHeader?: boolean;
}) {
  const { t } = useI18n();
  const [selectedToolName, setSelectedToolName] = useState<string>("app_get_overview");

  useEffect(() => {
    if (tools.length === 0) {
      return;
    }
    if (!tools.some((item) => item.name === selectedToolName)) {
      const first = tools[0];
      if (first) {
        setSelectedToolName(first.name);
      }
    }
  }, [tools, selectedToolName]);

  const activeTool = useMemo(
    () => tools.find((item) => item.name === selectedToolName) ?? tools[0] ?? null,
    [tools, selectedToolName],
  );

  const activeIsMutating = activeTool ? MUTATING_TOOL_SET.has(activeTool.name) : false;

  const toolListPane = (
    <div class="h-full space-y-1.5 overflow-y-auto bg-[var(--dm-surface)] p-2.5">
      {tools.map((tool) => {
        const active = activeTool?.name === tool.name;
        const isMutating = MUTATING_TOOL_SET.has(tool.name);
        return (
          <button
            key={tool.name}
            type="button"
            onClick={() => setSelectedToolName(tool.name)}
            class={`w-full rounded-md border px-2.5 py-2 text-left transition ${
              active
                ? "border-[var(--dm-selected-border)] bg-[var(--dm-selected)]"
                : "border-[var(--dm-border)] bg-[var(--dm-subtle)] hover:bg-[var(--dm-hover)]"
            }`}
          >
            <div class="flex items-center justify-between gap-2">
              <span
                class="truncate font-mono-tabular text-[11px] font-semibold dm-text"
                title={tool.name}
              >
                {tool.name}
              </span>
              <Badge tone={isMutating ? "warning" : "info"}>
                {isMutating ? t("topology.mutating") : t("topology.readOnly")}
              </Badge>
            </div>
            {tool.description && (
              <div
                class="mt-0.5 line-clamp-2 text-[11px] dm-text-secondary"
                title={tool.description}
              >
                {tool.description}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div class="space-y-2.5 bg-[var(--dm-surface)] p-3.5">
      {!hideHeader && (
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex min-w-0 flex-wrap items-center gap-2">
            <span class="dm-section-title">{t("topology.inspectorHeading")}</span>
            <span class="dm-text-muted">/</span>
            <span class="text-xs font-semibold dm-text">{nodeTitle}</span>
            {nodeStatus && nodeStatusTone && <Badge tone={nodeStatusTone}>{nodeStatus}</Badge>}
          </div>

          {jumpPanelId && (
            <button
              type="button"
              onClick={() => onNavigatePanel(jumpPanelId)}
              class="dm-btn px-2.5 py-1 text-[11px]"
            >
              {t("topology.jumpToPanel")}
            </button>
          )}
        </div>
      )}

      <p class="text-[11px] dm-text-secondary">{nodeDescription}</p>

      <div class="overflow-hidden rounded-lg border border-[var(--dm-border)] md:h-[420px]">
        <SplitPane
          storageKey="overview-tool-inspector"
          defaultRatio={0.4}
          minFirstPx={220}
          minSecondPx={280}
          first={toolListPane}
          second={
            <ToolPlaygroundPane
              rpc={rpc}
              tool={activeTool}
              invokeLabel={t("topology.testInvoke")}
              accessBadge={
                activeTool
                  ? {
                      label: activeIsMutating ? t("topology.mutating") : t("topology.readOnly"),
                      tone: activeIsMutating ? "warning" : "info",
                    }
                  : undefined
              }
              emptyHint={t("topology.selectToolHint")}
              splitStorageKey="overview-tool-inspector-io"
              editorId="topology-tool-args"
            />
          }
        />
      </div>
    </div>
  );
}
