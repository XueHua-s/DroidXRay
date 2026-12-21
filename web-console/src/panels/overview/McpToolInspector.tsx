import { useEffect, useMemo, useState } from "preact/hooks";
import { IconPlay } from "../../components/Icons";
import {
  Badge,
  type BadgeTone,
  ErrorBanner,
  JsonCodeBlock,
  TruncatedBanner,
} from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import type {
  DroidXRayRpcClient,
  McpToolDescriptor,
  McpTruncatedEnvelope,
  PanelId,
} from "../../transport";
import {
  buildSchemaDefaultArgs,
  extractSchemaParamNames,
  MUTATING_TOOL_SET,
} from "./mcpTopologyData";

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
  const [argsText, setArgsText] = useState("{}");
  const [running, setRunning] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);
  const [truncated, setTruncated] = useState<McpTruncatedEnvelope | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [invokeError, setInvokeError] = useState<string | null>(null);

  useEffect(() => {
    if (tools.length === 0) {
      return;
    }
    if (!tools.some((item) => item.name === selectedToolName)) {
      const first = tools[0];
      if (first) {
        setSelectedToolName(first.name);
        setArgsText(buildSchemaDefaultArgs(first.inputSchema));
        setResultText(null);
        setTruncated(null);
        setInvokeError(null);
        setDurationMs(null);
      }
    }
  }, [tools, selectedToolName]);

  const activeTool = useMemo(
    () => tools.find((item) => item.name === selectedToolName) ?? tools[0] ?? null,
    [tools, selectedToolName],
  );

  const handleSelectTool = (tool: McpToolDescriptor) => {
    setSelectedToolName(tool.name);
    setArgsText(buildSchemaDefaultArgs(tool.inputSchema));
    setResultText(null);
    setTruncated(null);
    setInvokeError(null);
    setDurationMs(null);
  };

  const handleTestInvoke = async () => {
    if (!activeTool) {
      return;
    }
    let parsedArgs: Record<string, unknown>;
    try {
      const raw = argsText.trim() ? JSON.parse(argsText) : {};
      if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
        throw new Error(t("customTools.argsMustBeObject"));
      }
      parsedArgs = raw as Record<string, unknown>;
    } catch (err) {
      setInvokeError(err instanceof Error ? err.message : t("customTools.invalidJson"));
      return;
    }

    setRunning(true);
    setInvokeError(null);
    setTruncated(null);
    const start = performance.now();
    try {
      const outcome = await rpc.callToolWithEnvelope<unknown>(activeTool.name, parsedArgs);
      setDurationMs(Math.round(performance.now() - start));
      if (outcome.truncatedEnvelope) {
        setTruncated(outcome.truncatedEnvelope);
        setResultText(null);
      } else {
        setResultText(
          typeof outcome.data === "string" ? outcome.data : JSON.stringify(outcome.data, null, 2),
        );
      }
    } catch (err) {
      setDurationMs(Math.round(performance.now() - start));
      setInvokeError(err instanceof Error ? err.message : t("customTools.execFailed"));
      setResultText(null);
    } finally {
      setRunning(false);
    }
  };

  const schemaParams = extractSchemaParamNames(activeTool?.inputSchema);

  const toolListPane = (
    <div class="h-full space-y-1.5 overflow-y-auto bg-[var(--dm-surface)] p-2.5">
      {tools.map((tool) => {
        const active = activeTool?.name === tool.name;
        const isMutating = MUTATING_TOOL_SET.has(tool.name);
        return (
          <button
            key={tool.name}
            type="button"
            onClick={() => handleSelectTool(tool)}
            class={`w-full rounded-md border px-2.5 py-2 text-left transition ${
              active
                ? "border-[var(--dm-selected-border)] bg-[var(--dm-selected)]"
                : "border-[var(--dm-border)] bg-[var(--dm-subtle)] hover:bg-[var(--dm-hover)]"
            }`}
          >
            <div class="flex items-center justify-between gap-2">
              <span class="truncate font-mono-tabular text-[11px] font-semibold dm-text">
                {tool.name}
              </span>
              <Badge tone={isMutating ? "warning" : "info"}>
                {isMutating ? t("topology.mutating") : t("topology.readOnly")}
              </Badge>
            </div>
            {tool.description && (
              <div class="mt-0.5 line-clamp-2 text-[11px] dm-text-secondary">
                {tool.description}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );

  const playgroundPane = (
    <div class="h-full space-y-2.5 overflow-y-auto bg-[var(--dm-subtle)] p-3">
      {activeTool ? (
        <>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="font-mono-tabular text-xs font-semibold dm-text">{activeTool.name}</div>
              <div class="mt-1 flex flex-wrap items-center gap-1">
                <span class="text-[10px] dm-text-muted">{t("topology.schemaParams")}:</span>
                {schemaParams.length === 0 ? (
                  <span class="font-mono-tabular text-[10px] dm-text-muted">
                    {t("topology.noParams")}
                  </span>
                ) : (
                  schemaParams.map((p) => (
                    <span
                      key={p.name}
                      class="rounded border border-[var(--dm-border)] bg-[var(--dm-surface)] px-1.5 py-0.5 font-mono-tabular text-[10px] dm-text-secondary"
                    >
                      {p.name}
                      {p.required ? "*" : ""}: {p.type}
                    </span>
                  ))
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={running}
              onClick={() => void handleTestInvoke()}
              title="Cmd/Ctrl + Enter"
              class="dm-btn-primary shrink-0 px-3 py-1.5 text-xs"
            >
              <IconPlay size={11} />
              {running ? t("customTools.running") : t("topology.testInvoke")}
            </button>
          </div>

          <div>
            <div class="mb-1 flex items-center justify-between">
              <label
                for="topology-tool-args"
                class="block font-mono-tabular text-[10px] uppercase tracking-wider dm-text-muted"
              >
                {t("customTools.jsonArgs")}
              </label>
              <kbd class="dm-kbd font-mono-tabular">⌘/Ctrl+↵</kbd>
            </div>
            <textarea
              id="topology-tool-args"
              rows={3}
              value={argsText}
              onInput={(e) => setArgsText((e.currentTarget as HTMLTextAreaElement).value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !running) {
                  e.preventDefault();
                  void handleTestInvoke();
                }
              }}
              class="dm-input w-full p-2 font-mono-tabular text-xs"
            />
          </div>

          {invokeError && (
            <ErrorBanner message={invokeError} onDismiss={() => setInvokeError(null)} />
          )}
          {truncated && <TruncatedBanner envelope={truncated} />}
          {resultText !== null && (
            <div>
              <div class="mb-1 flex items-center justify-between text-[11px] dm-text-secondary">
                <span>{t("customTools.result")}</span>
                {durationMs !== null && (
                  <span class="font-mono-tabular text-[var(--dm-success-text)]">
                    {durationMs} ms
                  </span>
                )}
              </div>
              <JsonCodeBlock text={resultText} maxHeight="max-h-52" />
            </div>
          )}
        </>
      ) : (
        <div class="py-6 text-center text-xs dm-text-muted">{t("topology.selectToolHint")}</div>
      )}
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

      <div class="overflow-hidden rounded-lg border border-[var(--dm-border)] md:h-[340px]">
        <SplitPane
          storageKey="overview-tool-inspector"
          defaultRatio={0.4}
          minFirstPx={220}
          minSecondPx={280}
          first={toolListPane}
          second={playgroundPane}
        />
      </div>
    </div>
  );
}
