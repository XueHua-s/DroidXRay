import type { JSX } from "preact";
import type { PanelId } from "../transport";
import {
  IconDatabase,
  IconFolder,
  IconKey,
  IconLayers,
  IconNetwork,
  IconOverview,
  IconTerminal,
} from "./Icons";

interface NavItem {
  id: PanelId;
  label: string;
  shortcut: string;
  icon: () => JSX.Element;
}

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Overview", shortcut: "1", icon: () => <IconOverview size={15} /> },
  { id: "network", label: "Network", shortcut: "2", icon: () => <IconNetwork size={15} /> },
  { id: "sqlite", label: "SQLite", shortcut: "3", icon: () => <IconDatabase size={15} /> },
  { id: "kv", label: "Key-Value", shortcut: "4", icon: () => <IconKey size={15} /> },
  { id: "files", label: "Files", shortcut: "5", icon: () => <IconFolder size={15} /> },
  { id: "ui", label: "UI Tree", shortcut: "6", icon: () => <IconLayers size={15} /> },
  { id: "logs", label: "Logs", shortcut: "7", icon: () => <IconTerminal size={15} /> },
];

export function Sidebar({
  activePanel,
  onSelect,
  errorLogCount,
  activeMockCount,
  hasLastCrash,
  recentNetworkPulse,
}: {
  activePanel: PanelId;
  onSelect: (panel: PanelId) => void;
  errorLogCount: number;
  activeMockCount: number;
  hasLastCrash: boolean;
  recentNetworkPulse: boolean;
}) {
  return (
    <aside class="flex w-44 shrink-0 flex-col justify-between border-r border-[#1e2633] bg-[#0c1016] py-2.5">
      <nav class="space-y-0.5 px-2" aria-label="Console Panels">
        {NAV_ITEMS.map((item) => {
          const active = activePanel === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              class={`group flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                active
                  ? "border border-emerald-500/30 bg-emerald-500/12 text-emerald-200"
                  : "border border-transparent text-zinc-400 hover:bg-[#141a24] hover:text-zinc-100"
              }`}
            >
              <span class="flex items-center gap-2 min-w-0">
                <span
                  class={active ? "text-emerald-300" : "text-zinc-500 group-hover:text-zinc-300"}
                >
                  {item.icon()}
                </span>
                <span class="truncate">{item.label}</span>
              </span>

              <span class="flex items-center gap-1 shrink-0">
                {item.id === "network" && recentNetworkPulse && (
                  <span class="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-ping" />
                )}
                {item.id === "network" && activeMockCount > 0 && (
                  <span class="rounded bg-violet-500/20 px-1 py-0.2 font-mono-tabular text-[10px] text-violet-300">
                    M{activeMockCount}
                  </span>
                )}
                {item.id === "logs" && hasLastCrash && (
                  <span
                    class="h-1.5 w-1.5 rounded-full bg-rose-400"
                    title="Uncaught crash snapshot recorded"
                  />
                )}
                {item.id === "logs" && errorLogCount > 0 && (
                  <span class="rounded bg-rose-500/20 px-1 font-mono-tabular text-[10px] text-rose-300">
                    {errorLogCount > 99 ? "99+" : errorLogCount}
                  </span>
                )}
                <kbd class="rounded border border-[#232c3b] bg-[#11161f] px-1 font-mono-tabular text-[10px] text-zinc-500">
                  {item.shortcut}
                </kbd>
              </span>
            </button>
          );
        })}
      </nav>

      <div class="border-t border-[#1e2633] px-3 pt-2.5 text-[10px] text-zinc-500">
        <div class="flex items-center justify-between">
          <span>Shortcuts</span>
          <span class="font-mono-tabular text-zinc-400">1–7</span>
        </div>
        <div class="mt-0.5 text-zinc-600">Embedded Single-File Inspector</div>
      </div>
    </aside>
  );
}
