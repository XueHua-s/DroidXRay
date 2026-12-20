import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { IconPlay, IconRefresh } from "../../components/Icons";
import {
  Badge,
  ErrorBanner,
  JsonCodeBlock,
  TruncatedBanner,
} from "../../components/ShellPrimitives";
import type { DroidMcpRpcClient, McpToolDescriptor, McpTruncatedEnvelope } from "../../transport";

const BUILTIN_TOOLS = new Set([
  "app_get_overview",
  "logs_query_recent",
  "network_list_recent",
  "network_get_detail",
  "network_upsert_mock_rule",
  "network_remove_mock_rules",
  "db_inspect_schema",
  "db_execute_query",
  "db_execute_mutation",
  "kv_list_stores_and_keys",
  "kv_mutate_entry",
  "fs_list_or_read",
  "fs_write_or_delete",
  "ui_dump_hierarchy",
]);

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

export function CustomToolsRunner({ rpc }: { rpc: DroidMcpRpcClient }) {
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
      const custom = (res.tools ?? []).filter((t) => !BUILTIN_TOOLS.has(t.name));
      setTools(custom);
      if (custom.length > 0 && !custom.some((t) => t.name === selectedName)) {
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
    () => tools.find((t) => t.name === selectedName) ?? null,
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
        throw new Error("Arguments must be a JSON object");
      }
      parsedArgs = raw as Record<string, unknown>;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON arguments");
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
      setError(err instanceof Error ? err.message : "Custom tool execution failed");
      setResultText(null);
    } finally {
      setRunning(false);
    }
  };

  return (
    <section class="rounded-md border border-[#1e2633] bg-[#0f131a]">
      <div class="flex items-center justify-between gap-2 border-b border-[#1e2633] px-3.5 py-2.5">
        <div class="flex items-center gap-2">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Host Custom Tools
          </h3>
          <Badge tone={tools.length > 0 ? "cyan" : "zinc"}>{tools.length}</Badge>
        </div>
        <button
          type="button"
          onClick={() => void loadTools()}
          class="inline-flex items-center gap-1 rounded border border-[#2a3444] bg-[#151b26] px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-500"
        >
          <IconRefresh size={12} class={loadingList ? "animate-spin" : ""} />
          Reload
        </button>
      </div>

      {tools.length === 0 ? (
        <div class="px-3.5 py-5 text-xs text-zinc-500">
          No custom host tools registered. Expose app-specific debug actions via{" "}
          <code class="font-mono-tabular text-zinc-300">DroidMcp.registerCustomTool(...)</code> to
          invoke them from AI clients or this runner.
        </div>
      ) : (
        <div class="grid gap-3 p-3.5 lg:grid-cols-12">
          <div class="space-y-1.5 lg:col-span-4">
            {tools.map((tool) => {
              const active = tool.name === selectedName;
              return (
                <button
                  key={tool.name}
                  type="button"
                  onClick={() => handleSelectTool(tool)}
                  class={`w-full rounded border px-2.5 py-2 text-left transition ${
                    active
                      ? "border-cyan-500/45 bg-cyan-500/10 text-cyan-100"
                      : "border-[#1e2633] bg-[#0b0e14] text-zinc-300 hover:border-[#2e3a4f]"
                  }`}
                >
                  <div class="truncate font-mono-tabular text-xs font-medium">{tool.name}</div>
                  {tool.description && (
                    <div class="mt-0.5 line-clamp-2 text-[11px] text-zinc-400">
                      {tool.description}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div class="space-y-2.5 lg:col-span-8">
            {selectedTool && (
              <>
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <div class="font-mono-tabular text-xs font-semibold text-zinc-100">
                      {selectedTool.name}
                    </div>
                    {selectedTool.description && (
                      <div class="text-[11px] text-zinc-400">{selectedTool.description}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => void handleRun()}
                    class="inline-flex items-center gap-1.5 rounded border border-emerald-500/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    <IconPlay size={12} />
                    {running ? "Running..." : "Invoke Tool"}
                  </button>
                </div>

                <div>
                  <label
                    for="custom-tool-args"
                    class="mb-1 block font-mono-tabular text-[10px] uppercase tracking-wider text-zinc-500"
                  >
                    JSON Arguments
                  </label>
                  <textarea
                    id="custom-tool-args"
                    rows={4}
                    value={argsText}
                    onInput={(e) => setArgsText((e.currentTarget as HTMLTextAreaElement).value)}
                    class="w-full rounded border border-[#253042] bg-[#0a0c10] p-2.5 font-mono-tabular text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
                {truncated && <TruncatedBanner envelope={truncated} />}
                {resultText !== null && (
                  <div>
                    <div class="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
                      <span>Execution Result</span>
                      {durationMs !== null && (
                        <span class="font-mono-tabular text-emerald-400">{durationMs} ms</span>
                      )}
                    </div>
                    <JsonCodeBlock text={resultText} maxHeight="max-h-60" />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
