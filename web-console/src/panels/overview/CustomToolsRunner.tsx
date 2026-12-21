import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { IconRefresh } from "../../components/Icons";
import { Badge } from "../../components/ShellPrimitives";
import { SplitPane } from "../../components/SplitPane";
import { useI18n } from "../../i18n";
import type { DroidXRayRpcClient, McpToolDescriptor } from "../../transport";
import { BUILTIN_TOOL_SET } from "./mcpTopologyData";
import { ToolPlaygroundPane } from "./ToolPlaygroundPane";

export function CustomToolsRunner({ rpc }: { rpc: DroidXRayRpcClient }) {
  const { t } = useI18n();
  const [tools, setTools] = useState<McpToolDescriptor[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedName, setSelectedName] = useState<string>("");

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
    () => tools.find((tool) => tool.name === selectedName) ?? tools[0] ?? null,
    [tools, selectedName],
  );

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
        <div class="md:h-[420px]">
          <SplitPane
            storageKey="overview-custom-tools"
            defaultRatio={0.4}
            minFirstPx={220}
            minSecondPx={280}
            first={
              <div class="h-full space-y-1.5 overflow-y-auto bg-[var(--dm-surface)] p-3">
                {tools.map((tool) => {
                  const active = selectedTool?.name === tool.name;
                  return (
                    <button
                      key={tool.name}
                      type="button"
                      onClick={() => setSelectedName(tool.name)}
                      class={`w-full rounded-md border px-2.5 py-2 text-left transition ${
                        active
                          ? "border-[var(--dm-selected-border)] bg-[var(--dm-selected)] dm-text"
                          : "border-[var(--dm-border)] bg-[var(--dm-subtle)] dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
                      }`}
                    >
                      <div class="truncate font-mono-tabular text-xs font-medium" title={tool.name}>
                        {tool.name}
                      </div>
                      {tool.description && (
                        <div
                          class="mt-0.5 line-clamp-2 text-[11px] dm-text-muted"
                          title={tool.description}
                        >
                          {tool.description}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            }
            second={
              <ToolPlaygroundPane
                rpc={rpc}
                tool={selectedTool}
                invokeLabel={t("customTools.invoke")}
                includeOptionalDefaults
                splitStorageKey="overview-custom-tools-io"
                editorId="custom-tool-args"
              />
            }
          />
        </div>
      )}
    </section>
  );
}
