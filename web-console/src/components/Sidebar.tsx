import type { JSX } from "preact";
import { type LocaleId, type TranslationKey, useI18n } from "../i18n";
import type { PanelId } from "../transport";
import {
  IconDatabase,
  IconFolder,
  IconKey,
  IconLayers,
  IconNetwork,
  IconOverview,
  IconPanelLeftClose,
  IconPanelLeftOpen,
  IconTerminal,
} from "./Icons";

interface NavItem {
  id: PanelId;
  labelKey: TranslationKey;
  shortcut: string;
  icon: () => JSX.Element;
}

const SIDEBAR_TOGGLE_LABELS: Record<LocaleId, readonly [string, string]> = {
  en: ["Collapse", "Expand sidebar"],
  "zh-CN": ["收起侧栏", "展开侧栏"],
  "zh-TW": ["收合側欄", "展開側欄"],
  ja: ["折りたたむ", "サイドバーを開く"],
  ko: ["사이드바 접기", "사이드바 펼치기"],
  es: ["Contraer", "Expandir barra"],
  fr: ["Réduire", "Déplier la barre"],
  de: ["Einklappen", "Seitenleiste öffnen"],
};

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
  collapsed,
  onToggleCollapse,
  errorLogCount,
  activeMockCount,
  hasLastCrash,
  recentNetworkPulse,
}: {
  activePanel: PanelId;
  onSelect: (panel: PanelId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  errorLogCount: number;
  activeMockCount: number;
  hasLastCrash: boolean;
  recentNetworkPulse: boolean;
}) {
  const { locale, t } = useI18n();
  const [collapseText, expandText] = SIDEBAR_TOGGLE_LABELS[locale] ?? SIDEBAR_TOGGLE_LABELS.en;
  const toggleHint = `${collapsed ? expandText : collapseText} ([ / ⌘B)`;

  return (
    <aside
      class={`flex shrink-0 flex-col justify-between border-r border-[var(--dm-border)] bg-[var(--dm-surface)] py-2.5 transition-[width] duration-150 ease-out ${
        collapsed ? "w-12" : "w-44"
      }`}
    >
      <nav class={`space-y-0.5 ${collapsed ? "px-1.5" : "px-2"}`} aria-label={t("nav.panelsAria")}>
        {NAV_ITEMS.map((item) => {
          const active = activePanel === item.id;
          const label = t(item.labelKey);
          const tooltipParts = [`${label} (${item.shortcut})`];
          if (item.id === "network" && activeMockCount > 0) {
            tooltipParts.push(`M${activeMockCount}`);
          }
          if (item.id === "logs" && errorLogCount > 0) {
            tooltipParts.push(`${errorLogCount > 99 ? "99+" : errorLogCount} E`);
          }
          if (item.id === "logs" && hasLastCrash) {
            tooltipParts.push(t("nav.crashRecorded"));
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={active ? "page" : undefined}
              aria-label={label}
              title={tooltipParts.join(" · ")}
              class={`group relative flex w-full items-center rounded-md py-2 text-left text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dm-accent)] ${
                collapsed ? "justify-center px-0" : "justify-between gap-2 px-2.5"
              } ${
                active
                  ? "bg-[var(--dm-active)] font-semibold dm-text"
                  : "font-medium dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
              }`}
            >
              <span class={`flex items-center ${collapsed ? "" : "gap-2 min-w-0"}`}>
                <span
                  class={
                    active ? "dm-text" : "dm-text-muted group-hover:text-[var(--dm-text-secondary)]"
                  }
                >
                  {item.icon()}
                </span>
                {!collapsed && <span class="truncate">{label}</span>}
              </span>

              {collapsed ? (
                <>
                  {item.id === "network" && activeMockCount > 0 && (
                    <span class="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--dm-purple-dot)] ring-2 ring-[var(--dm-surface)]" />
                  )}
                  {item.id === "network" && activeMockCount === 0 && recentNetworkPulse && (
                    <span class="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--dm-info-dot)] animate-pulse ring-2 ring-[var(--dm-surface)]" />
                  )}
                  {item.id === "logs" && (errorLogCount > 0 || hasLastCrash) && (
                    <span class="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--dm-danger-dot)] ring-2 ring-[var(--dm-surface)]" />
                  )}
                </>
              ) : (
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
              )}
            </button>
          );
        })}
      </nav>

      <div
        class={`border-t border-[var(--dm-border)] pt-2 ${collapsed ? "px-1.5" : "px-2 space-y-2"}`}
      >
        {!collapsed && (
          <div class="px-1.5 text-[10px] dm-text-muted">
            <div class="flex items-center justify-between">
              <span>{t("nav.shortcuts")}</span>
              <span class="font-mono-tabular dm-text-secondary">1–7</span>
            </div>
            <div class="mt-0.5 opacity-80">{t("nav.subtitle")}</div>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={toggleHint}
          title={toggleHint}
          class={`dm-btn-ghost flex w-full items-center py-1.5 text-xs ${
            collapsed ? "justify-center px-0" : "justify-between px-2"
          }`}
        >
          <span class="flex items-center gap-2 min-w-0">
            {collapsed ? <IconPanelLeftOpen size={15} /> : <IconPanelLeftClose size={15} />}
            {!collapsed && <span class="truncate text-[11px]">{collapseText}</span>}
          </span>
          {!collapsed && <kbd class="dm-kbd font-mono-tabular">[</kbd>}
        </button>
      </div>
    </aside>
  );
}
