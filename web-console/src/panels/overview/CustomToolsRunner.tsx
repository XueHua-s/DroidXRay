import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { IconPlay, IconRefresh } from "../../components/Icons";
import {
  Badge,
  ErrorBanner,
  JsonCodeBlock,
  TruncatedBanner,
} from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import type { DroidXRayRpcClient, McpToolDescriptor, McpTruncatedEnvelope } from "../../transport";
import { BUILTIN_TOOL_SET } from "./mcpTopologyData";

function buildDefaultArgs(schema?: Record<string, unknown>): string {
  const props = schema?.properties;
  if (!props || typeof props !== "object") {
    return "{}";
  }
  const template: Record<string, unknown> = {};
  for (const [key, rawDef] of Object.entries(props as Record<string, unknown>)) {
    if (rawDef && typeof rawDef === "object") {
      const def = rawDef as Record<string, unknown>;
      if ("default" in def) {
        template[key] = def.default;
      } else if (def.type === "boolean") {
        template[key] = false;
      } else if (def.type === "integer" || def.type === "number") {
        template[key] = 0;
      } else {
        template[key] = "";
      }
    }
  }
  return JSON.stringify(template, null, 2);
}

export function CustomToolsRunner({ rpc }: { rpc: DroidXRayRpcClient }) {
  const { t } = useI18n();
  const [tools, setTools] = useState<McpToolDescriptor[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedName, setSelectedName] = useState<string>("");
  const [argsText, setArgsText] = useState("{}");
  const [running, setRunning] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);
  const [truncated, setTruncated] = useState<McpTruncatedEnvelope | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTools = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await rpc.listTools();
      const custom = (res.tools ?? []).filter((tool) => !BUILTIN_TOOL_SET.has(tool.name));
      setTools(custom);
      if (custom.length > 0 && !custom.some((tool) => tool.name === selectedName)) {
        const first = custom[0];
        if (first) {
          setSelectedName(first.name);
          setArgsText(buildDefaultArgs(first.inputSchema));
        }
      }
    } catch {
      // Silently tolerate offline state; Overview banner displays connectivity errors.
    } finally {
      setLoadingList(false);
    }
  }, [rpc, selectedName]);

  useEffect(() => {
    void loadTools();
  }, [loadTools]);

  const selectedTool = useMemo(
    () => tools.find((tool) => tool.name === selectedName) ?? null,
    [tools, selectedName],
  );

  const handleSelectTool = (tool: McpToolDescriptor) => {
    setSelectedName(tool.name);
    setArgsText(buildDefaultArgs(tool.inputSchema));
    setResultText(null);
    setTruncated(null);
    setError(null);
  };

  const handleRun = async () => {
    if (!selectedTool) {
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

    setRunning(true);
    setError(null);
    setTruncated(null);
    const start = performance.now();
    try {
      const outcome = await rpc.callToolWithEnvelope<unknown>(selectedTool.name, parsedArgs);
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
      setError(err instanceof Error ? err.message : t("customTools.execFailed"));
      setResultText(null);
    } finally {
      setRunning(false);
    }
  };

  return (
    <section class="dm-card overflow-hidden">
      <div class="flex items-center justify-between gap-2 border-b border-[var(--dm-border)] px-3.5 py-2.5">
        <div class="flex items-center gap-2">
          <h3 class="dm-section-title">{t("customTools.title")}</h3>
          <Badge tone={tools.length > 0 ? "info" : "neutral"}>{tools.length}</Badge>
        </div>
        <button type="button" onClick={() => void loadTools()} class="dm-btn px-2 py-1 text-[11px]">
          <IconRefresh size={12} class={loadingList ? "animate-spin" : ""} />
          {t("common.reload")}
        </button>
      </div>

      {tools.length === 0 ? (
        <div class="px-3.5 py-5 text-xs dm-text-muted">
          {t("customTools.emptyPrefix")}{" "}
          <code class="rounded border border-[var(--dm-border)] bg-[var(--dm-subtle)] px-1.5 py-0.5 font-mono-tabular text-[11px] dm-text">
            DroidXRay.registerCustomTool(...)
          </code>{" "}
          {t("customTools.emptySuffix")}
        </div>
      ) : (
        <div class="md:h-[340px]">
          <SplitPane
            storageKey="overview-custom-tools"
            defaultRatio={0.4}
            minFirstPx={220}
            minSecondPx={280}
            first={
              <div class="h-full space-y-1.5 overflow-y-auto bg-[var(--dm-surface)] p-3">
                {tools.map((tool) => {
                  const active = tool.name === selectedName;
                  return (
                    <button
                      key={tool.name}
                      type="button"
                      onClick={() => handleSelectTool(tool)}
                      class={`w-full rounded-md border px-2.5 py-2 text-left transition ${
                        active
                          ? "border-[var(--dm-selected-border)] bg-[var(--dm-selected)] dm-text"
                          : "border-[var(--dm-border)] bg-[var(--dm-subtle)] dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
                      }`}
                    >
                      <div class="truncate font-mono-tabular text-xs font-medium">{tool.name}</div>
                      {tool.description && (
                        <div class="mt-0.5 line-clamp-2 text-[11px] dm-text-muted">
                          {tool.description}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            }
            second={
              <div class="h-full space-y-2.5 overflow-y-auto bg-[var(--dm-subtle)] p-3.5">
                {selectedTool && (
                  <>
                    <div class="flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <div class="truncate font-mono-tabular text-xs font-semibold dm-text">
                          {selectedTool.name}
                        </div>
                        {selectedTool.description && (
                          <div class="text-[11px] dm-text-secondary">
                            {selectedTool.description}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={running}
                        onClick={() => void handleRun()}
                        title="Cmd/Ctrl + Enter"
                        class="dm-btn-primary shrink-0 px-3 py-1.5 text-xs"
                      >
                        <IconPlay size={12} />
                        {running ? t("customTools.running") : t("customTools.invoke")}
                      </button>
                    </div>

                    <div>
                      <div class="mb-1 flex items-center justify-between">
                        <label
                          for="custom-tool-args"
                          class="block font-mono-tabular text-[10px] uppercase tracking-wider dm-text-muted"
                        >
                          {t("customTools.jsonArgs")}
                        </label>
                        <kbd class="dm-kbd font-mono-tabular">⌘/Ctrl+↵</kbd>
                      </div>
                      <textarea
                        id="custom-tool-args"
                        rows={4}
                        value={argsText}
                        onInput={(e) => setArgsText((e.currentTarget as HTMLTextAreaElement).value)}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !running) {
                            e.preventDefault();
                            void handleRun();
                          }
                        }}
                        class="dm-input w-full p-2.5 font-mono-tabular text-xs"
                      />
                    </div>

                    {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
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
                        <JsonCodeBlock text={resultText} maxHeight="max-h-60" />
                      </div>
                    )}
                  </>
                )}
              </div>
            }
          />
        </div>
      )}
    </section>
  );
}
