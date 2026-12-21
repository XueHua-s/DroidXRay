import { useEffect, useRef, useState } from "preact/hooks";
import { type TranslationKey, useI18n } from "../i18n";
import { type ThemeMode, useTheme } from "../theme";
import type { AppOverview, ConnectionState } from "../transport";
import {
  IconCheck,
  IconChevronDown,
  IconGlobe,
  IconLock,
  IconMonitor,
  IconMoon,
  IconRefresh,
  IconSparkles,
  IconSun,
} from "./Icons";

const CONNECTION_META: Record<
  ConnectionState,
  { labelKey: TranslationKey; dot: string; badgeClass: string }
> = {
  connected: {
    labelKey: "topbar.liveSse",
    dot: "bg-[var(--dm-success-dot)]",
    badgeClass: "dm-badge-success",
  },
  connecting: {
    labelKey: "topbar.reconnecting",
    dot: "bg-[var(--dm-warning-dot)] animate-pulse",
    badgeClass: "dm-badge-warning",
  },
  unauthorized: {
    labelKey: "topbar.authRequired",
    dot: "bg-[var(--dm-danger-dot)]",
    badgeClass: "dm-badge-danger",
  },
  disconnected: {
    labelKey: "topbar.offline",
    dot: "bg-[var(--dm-neutral-dot)]",
    badgeClass: "dm-badge-neutral",
  },
};

const THEME_MODES: readonly { id: ThemeMode; labelKey: TranslationKey }[] = [
  { id: "light", labelKey: "theme.light" },
  { id: "dark", labelKey: "theme.dark" },
  { id: "system", labelKey: "theme.system" },
];

export function TopBar({
  connectionState,
  overview,
  hasToken,
  refreshing,
  onRefresh,
  onOpenConnectAi,
  onOpenLanAuth,
}: {
  connectionState: ConnectionState;
  overview: AppOverview | null;
  hasToken: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onOpenConnectAi: () => void;
  onOpenLanAuth: () => void;
}) {
  const { mode, setMode } = useTheme();
  const { locale, setLocale, locales, t } = useI18n();
  const [langOpen, setLangOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!langOpen) {
      return;
    }
    const onPointerDown = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLangOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [langOpen]);

  const statusMeta = CONNECTION_META[connectionState];
  const pkg = overview?.app?.packageName ?? t("topbar.noDevice");
  const pid = overview?.process?.pid;
  const port =
    overview?.server?.activePort ??
    (typeof window !== "undefined" && window.location.port ? Number(window.location.port) : 18080);
  const activeLocaleOpt = locales.find((opt) => opt.id === locale) ?? locales[0];

  return (
    <header class="flex h-12 shrink-0 items-center justify-between gap-2.5 border-b border-[var(--dm-border)] bg-[var(--dm-surface)] px-3.5">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="flex items-center gap-2 shrink-0">
          <div class="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--dm-primary-bg)] font-mono-tabular text-[11px] font-bold tracking-tight text-[var(--dm-primary-text)]">
            DX
          </div>
          <span class="text-sm font-semibold tracking-tight dm-text">DroidXRay</span>
        </div>

        <div class="hidden h-4 w-px bg-[var(--dm-border)] sm:block" />

        <div class="hidden sm:flex items-center gap-1.5 min-w-0 rounded-md border border-[var(--dm-border)] bg-[var(--dm-subtle)] px-2 py-1 font-mono-tabular text-[11px]">
          <span class="max-w-[200px] truncate dm-text" title={pkg}>
            {pkg}
          </span>
          {pid !== undefined && (
            <>
              <span class="dm-text-muted">·</span>
              <span class="dm-text-secondary">PID {pid}</span>
            </>
          )}
          <span class="dm-text-muted">·</span>
          <span class="font-medium text-[var(--dm-accent-text)]">:{port}</span>
        </div>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <span
          class={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono-tabular text-[11px] font-medium ${statusMeta.badgeClass}`}
        >
          <span class={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
          <span class="hidden lg:inline">{t(statusMeta.labelKey)}</span>
        </span>

        {/* Theme Switcher: Light / Dark / System */}
        <fieldset class="dm-segmented" aria-label={t("theme.label")}>
          {THEME_MODES.map((item) => {
            const active = mode === item.id;
            const label = t(item.labelKey);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                title={`${t("theme.label")}: ${label}`}
                aria-label={label}
                aria-pressed={active}
                class={`inline-flex h-6 w-6 items-center justify-center rounded-[5px] transition ${
                  active
                    ? "bg-[var(--dm-surface)] dm-text shadow-[var(--dm-shadow-sm)]"
                    : "dm-text-muted hover:text-[var(--dm-text)]"
                }`}
              >
                {item.id === "light" ? (
                  <IconSun size={13} />
                ) : item.id === "dark" ? (
                  <IconMoon size={13} />
                ) : (
                  <IconMonitor size={13} />
                )}
              </button>
            );
          })}
        </fieldset>

        {/* Language Dropdown */}
        <div class="relative" ref={langMenuRef}>
          <button
            type="button"
            onClick={() => setLangOpen((v) => !v)}
            title={t("locale.switchLanguage")}
            aria-label={t("locale.switchLanguage")}
            aria-expanded={langOpen}
            aria-haspopup="menu"
            class="dm-btn h-7 px-2 text-[11px]"
          >
            <IconGlobe size={13} class="dm-text-muted" />
            <span class="hidden md:inline">{activeLocaleOpt?.shortLabel}</span>
            <IconChevronDown size={11} class="dm-text-muted" />
          </button>

          {langOpen && (
            <div role="menu" class="dm-popover absolute right-0 top-full z-40 mt-1.5 w-40 py-1">
              {locales.map((opt) => {
                const selected = opt.id === locale;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      setLocale(opt.id);
                      setLangOpen(false);
                    }}
                    class={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition ${
                      selected
                        ? "bg-[var(--dm-subtle)] font-medium dm-text"
                        : "dm-text-secondary hover:bg-[var(--dm-hover)] hover:text-[var(--dm-text)]"
                    }`}
                  >
                    <span>{opt.nativeLabel}</span>
                    {selected && <IconCheck size={12} class="text-[var(--dm-accent)]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenLanAuth}
          title={hasToken ? t("topbar.lanAuthActiveTitle") : t("topbar.lanAuthConfigTitle")}
          class={`h-7 px-2 text-[11px] ${
            connectionState === "unauthorized"
              ? "dm-btn-danger"
              : hasToken
                ? "inline-flex items-center gap-1.5 rounded-md border dm-badge-success font-medium"
                : "dm-btn"
          }`}
        >
          <IconLock size={13} />
          <span class="hidden xl:inline">
            {hasToken ? t("topbar.paired") : t("topbar.lanAuth")}
          </span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title={t("topbar.syncTitle")}
          class="dm-btn h-7 px-2 text-[11px]"
        >
          <IconRefresh size={13} class={refreshing ? "animate-spin text-[var(--dm-accent)]" : ""} />
          <span class="hidden xl:inline">{t("topbar.sync")}</span>
        </button>

        <button
          type="button"
          onClick={onOpenConnectAi}
          class="dm-btn-primary h-7 px-2.5 text-[11px]"
        >
          <IconSparkles size={13} />
          <span>{t("topbar.connectAi")}</span>
        </button>
      </div>
    </header>
  );
}
