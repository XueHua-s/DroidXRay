import type { JSX } from "preact";
import { type TranslationKey, useI18n } from "../i18n";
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
  labelKey: TranslationKey;
  shortcut: string;
  icon: () => JSX.Element;
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    id: "overview",
    labelKey: "nav.overview",
    shortcut: "1",
    icon: () => <IconOverview size={15} />,
  },
  { id: "network", labelKey: "nav.network", shortcut: "2", icon: () => <IconNetwork size={15} /> },
  { id: "sqlite", labelKey: "nav.sqlite", shortcut: "3", icon: () => <IconDatabase size={15} /> },
  { id: "kv", labelKey: "nav.kv", shortcut: "4", icon: () => <IconKey size={15} /> },
  { id: "files", labelKey: "nav.files", shortcut: "5", icon: () => <IconFolder size={15} /> },
  { id: "ui", labelKey: "nav.ui", shortcut: "6", icon: () => <IconLayers size={15} /> },
  { id: "logs", labelKey: "nav.logs", shortcut: "7", icon: () => <IconTerminal size={15} /> },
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
  const { t } = useI18n();

  return (
    <aside class="flex w-44 shrink-0 flex-col justify-between border-r border-[var(--dm-border)] bg-[var(--dm-surface)] py-2.5">
      <nav class="space-y-0.5 px-2" aria-label={t("nav.panelsAria")}>
        {NAV_ITEMS.map((item) => {
          const active = activePanel === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={active ? "page" : undefined}
              class={`group flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dm-accent)] ${
                active
                  ? "bg-[var(--dm-active)] font-semibold dm-text"
                  : "font-medium dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
              }`}
            >
              <span class="flex items-center gap-2 min-w-0">
                <span
                  class={
                    active ? "dm-text" : "dm-text-muted group-hover:text-[var(--dm-text-secondary)]"
                  }
                >
                  {item.icon()}
                </span>
                <span class="truncate">{t(item.labelKey)}</span>
              </span>

              <span class="flex items-center gap-1 shrink-0">
                {item.id === "network" && recentNetworkPulse && (
                  <span class="h-1.5 w-1.5 rounded-full bg-[var(--dm-info-dot)] animate-pulse" />
                )}
                {item.id === "network" && activeMockCount > 0 && (
                  <span class="rounded border px-1 font-mono-tabular text-[10px] dm-badge-purple">
                    M{activeMockCount}
                  </span>
                )}
                {item.id === "logs" && hasLastCrash && (
                  <span
                    class="h-1.5 w-1.5 rounded-full bg-[var(--dm-danger-dot)]"
                    title={t("nav.crashRecorded")}
                  />
                )}
                {item.id === "logs" && errorLogCount > 0 && (
                  <span class="rounded border px-1 font-mono-tabular text-[10px] dm-badge-danger">
                    {errorLogCount > 99 ? "99+" : errorLogCount}
                  </span>
                )}
                <kbd class="dm-kbd font-mono-tabular">{item.shortcut}</kbd>
              </span>
            </button>
          );
        })}
      </nav>

      <div class="border-t border-[var(--dm-border)] px-3 pt-2.5 text-[10px] dm-text-muted">
        <div class="flex items-center justify-between">
          <span>{t("nav.shortcuts")}</span>
          <span class="font-mono-tabular dm-text-secondary">1–7</span>
        </div>
        <div class="mt-0.5 opacity-80">{t("nav.subtitle")}</div>
      </div>
    </aside>
  );
}
