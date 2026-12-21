import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { IconPlay, IconX } from "../../components/Icons";
import { JsonCodeBlock } from "../../components/JsonCodeBlock";
import { JsonEditor } from "../../components/JsonEditor";
import {
  Badge,
  type BadgeTone,
  ErrorBanner,
  TruncatedBanner,
} from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import type { DroidXRayRpcClient, McpToolDescriptor, McpTruncatedEnvelope } from "../../transport";
import { buildSchemaDefaultArgs, extractSchemaParamNames } from "./mcpTopologyData";

export interface ToolPlaygroundPaneProps {
  rpc: DroidXRayRpcClient;
  tool: McpToolDescriptor | null;
  invokeLabel: string;
  includeOptionalDefaults?: boolean;
  accessBadge?: { label: string; tone: BadgeTone };
  emptyHint?: string;
  splitStorageKey: string;
  editorId: string;
}

/**
 * Shared MCP tool schema & JSON-RPC invocation playground for both built-in
 * topology inspection and host custom tools.
 *
 * Hides JSON argument defaults, tool-switch reset invariants (including latency
 * and stale in-flight request cancellation), and the 2-state adaptive layout:
 * full-height `JsonEditor` when idle vs. resizable vertical `SplitPane` once an
 * execution result or 32 KB truncated envelope arrives.
 */
export function ToolPlaygroundPane({
  rpc,
  tool,
  invokeLabel,
  includeOptionalDefaults = false,
  accessBadge,
  emptyHint,
  splitStorageKey,
  editorId,
}: ToolPlaygroundPaneProps) {
  const { t } = useI18n();

  const defaultArgs = useMemo(
    () =>
      tool
        ? buildSchemaDefaultArgs(tool.inputSchema, { includeOptional: includeOptionalDefaults })
        : "{}",
    [tool, includeOptionalDefaults],
  );
  const schemaParams = useMemo(() => extractSchemaParamNames(tool?.inputSchema), [tool]);

  const [argsText, setArgsText] = useState(defaultArgs);
  const [running, setRunning] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);
  const [truncated, setTruncated] = useState<McpTruncatedEnvelope | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // `runSeqRef` invalidates late JSON-RPC responses after a tool switch; `prevToolRef`
  // tracks `hadSchema` so offline placeholder descriptors hydrate `defaultArgs` once
  // `tools/list` arrives without clobbering user edits (`cur.trim() === "{}"`).
  const prevToolRef = useRef<{ name: string; hadSchema: boolean } | null>(null);
  const runSeqRef = useRef(0);

  useEffect(() => {
    if (!tool) {
      prevToolRef.current = null;
      runSeqRef.current += 1;
      setRunning(false);
      setArgsText("{}");
      setResultText(null);
      setTruncated(null);
      setDurationMs(null);
      setError(null);
      return;
    }

    const hadSchema = Boolean(tool.inputSchema);
    const prev = prevToolRef.current;
    if (!prev || prev.name !== tool.name) {
      prevToolRef.current = { name: tool.name, hadSchema };
      runSeqRef.current += 1;
      setRunning(false);
      setArgsText(defaultArgs);
      setResultText(null);
      setTruncated(null);
      setDurationMs(null);
      setError(null);
    } else if (!prev.hadSchema && hadSchema) {
      prevToolRef.current = { name: tool.name, hadSchema: true };
      setArgsText((cur) => (cur.trim() === "{}" ? defaultArgs : cur));
    }
  }, [tool, defaultArgs]);

  const handleClearResult = useCallback(() => {
    setResultText(null);
    setTruncated(null);
    setDurationMs(null);
    setError(null);
  }, []);

  const handleInvoke = useCallback(async () => {
    if (!tool || running) {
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
      setError(err instanceof Error ? err.message : t("customTools.invalidJson"));
      return;
    }

    const seq = ++runSeqRef.current;
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const outcome = await rpc.callToolWithEnvelope<unknown>(tool.name, parsedArgs);
      if (seq !== runSeqRef.current) return;
      setDurationMs(Math.round(performance.now() - start));
      if (outcome.truncatedEnvelope) {
        setTruncated(outcome.truncatedEnvelope);
        setResultText(null);
      } else {
        setTruncated(null);
        setResultText(
          typeof outcome.data === "string" ? outcome.data : JSON.stringify(outcome.data, null, 2),
        );
      }
    } catch (err) {
      if (seq !== runSeqRef.current) return;
      setDurationMs(Math.round(performance.now() - start));
      setError(err instanceof Error ? err.message : t("customTools.execFailed"));
      setResultText(null);
      setTruncated(null);
    } finally {
      if (seq === runSeqRef.current) {
        setRunning(false);
      }
    }
  }, [tool, running, argsText, rpc, t]);

  if (!tool) {
    return (
      <div class="flex h-full items-center justify-center bg-[var(--dm-subtle)] p-6 text-center text-xs dm-text-muted">
        {emptyHint ?? t("topology.selectToolHint")}
      </div>
    );
  }

  const hasOutput = resultText !== null || truncated !== null;
  const editorNode = (
    <JsonEditor
      id={editorId}
      fillHeight
      requireObject
      value={argsText}
      onChange={setArgsText}
      defaultValue={defaultArgs}
      onSubmitShortcut={() => void handleInvoke()}
      label={t("customTools.jsonArgs")}
      shortcutHint="⌘/Ctrl+↵"
    />
  );

  return (
    <div class="flex h-full min-h-[320px] flex-col overflow-hidden bg-[var(--dm-subtle)] md:min-h-0">
      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--dm-border)] bg-[var(--dm-surface)] px-3.5 py-2.5">
        <div class="min-w-0 flex-1">
          <div class="flex min-w-0 items-center gap-2">
            <span
              class="truncate font-mono-tabular text-xs font-semibold dm-text"
              title={tool.name}
            >
              {tool.name}
            </span>
            {accessBadge && <Badge tone={accessBadge.tone}>{accessBadge.label}</Badge>}
          </div>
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
                  class="rounded border border-[var(--dm-border)] bg-[var(--dm-subtle)] px-1.5 py-0.5 font-mono-tabular text-[10px] dm-text-secondary"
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
          onClick={() => void handleInvoke()}
          title="⌘/Ctrl + Enter"
          class="dm-btn-primary shrink-0 px-3 py-1.5 text-xs"
        >
          <IconPlay size={11} />
          {running ? t("customTools.running") : invokeLabel}
        </button>
      </div>

      {error && (
        <div class="shrink-0 px-3 pt-2.5">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {!hasOutput ? (
        <div class="flex min-h-0 flex-1 flex-col p-3">{editorNode}</div>
      ) : (
        <div class="min-h-0 flex-1 overflow-hidden">
          <SplitPane
            direction="vertical"
            storageKey={splitStorageKey}
            defaultRatio={0.46}
            minFirstPx={120}
            minSecondPx={120}
            first={
              <div class="flex h-full min-h-0 flex-col bg-[var(--dm-subtle)] p-2">{editorNode}</div>
            }
            second={
              <div class="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--dm-surface)] p-2">
                <div class="mb-1.5 flex shrink-0 items-center justify-between gap-2 text-[11px] dm-text-secondary">
                  <span class="font-medium dm-text">{t("customTools.result")}</span>
                  <div class="flex items-center gap-1.5">
                    {durationMs !== null && (
                      <span class="font-mono-tabular text-[var(--dm-success-text)]">
                        {durationMs} ms
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleClearResult}
                      title={t("customTools.clearResult")}
                      aria-label={t("customTools.clearResult")}
                      class="dm-btn-ghost rounded p-0.5 dm-text-muted hover:text-[var(--dm-text)]"
                    >
                      <IconX size={13} />
                    </button>
                  </div>
                </div>

                {truncated ? (
                  <div class="min-h-0 flex-1 overflow-y-auto">
                    <TruncatedBanner envelope={truncated} />
                  </div>
                ) : (
                  <JsonCodeBlock fillHeight text={resultText} />
                )}
              </div>
            }
          />
        </div>
      )}
    </div>
  );
}
