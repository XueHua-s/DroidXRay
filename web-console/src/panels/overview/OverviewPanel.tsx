import { useCallback } from "preact/hooks";
import { IconAlert, IconDatabase, IconKey } from "../../components/Icons";
import { Badge, type BadgeTone, ErrorBanner } from "../../components/ShellPrimitives";
import { type TranslationKey, useI18n } from "../../i18n";
import {
  type AppOverview,
  type DroidXRayRpcClient,
  formatBytes,
  formatShortDateTime,
  type KvEngine,
  type PanelId,
} from "../../transport";
import { CustomToolsRunner } from "./CustomToolsRunner";
import { McpTopologyGraph } from "./McpTopologyGraph";

const PROBE_LABEL_KEYS: Record<string, TranslationKey> = {
  overview_logcat: "overview.probeOverviewLogcat",
  network: "overview.probeNetwork",
  sqlite: "overview.probeSqlite",
  kv: "overview.probeKv",
  files: "overview.probeFiles",
  ui_tree: "overview.probeUiTree",
};

const PROBE_PANEL_MAP: Record<string, PanelId> = {
  overview_logcat: "logs",
  network: "network",
  sqlite: "sqlite",
  kv: "kv",
  files: "files",
  ui_tree: "ui",
};

const PANEL_SHORTCUT_KEY: Record<PanelId, string> = {
  overview: "1",
  network: "2",
  sqlite: "3",
  kv: "4",
  files: "5",
  ui: "6",
  logs: "7",
};

function probeTone(status: string): BadgeTone {
  const norm = status.toUpperCase();
  if (norm === "ACTIVE") {
    return "success";
  }
  if (norm === "AVAILABLE") {
    return "warning";
  }
  return "neutral";
}

export function OverviewPanel({
  rpc,
  overview,
  errorMessage,
  onJumpToCrash,
  onJumpToDb,
  onJumpToKv,
  onNavigatePanel,
}: {
  rpc: DroidXRayRpcClient;
  overview: AppOverview | null;
  errorMessage: string | null;
  onJumpToCrash: () => void;
  onJumpToDb: (dbName: string) => void;
  onJumpToKv: (engine: KvEngine, storeName: string) => void;
  onNavigatePanel?: (panel: PanelId) => void;
}) {
  const { t } = useI18n();
  const mem = overview?.memory;
  const usedPct = mem ? Math.min(100, Math.max(0, mem.usedPercent)) : 0;
  const memBarColor =
    usedPct >= 85
      ? "var(--dm-danger-dot)"
      : usedPct >= 65
        ? "var(--dm-warning-dot)"
        : "var(--dm-success-dot)";

  const crash = overview?.crash;
  const dbs = overview?.discovered?.sqliteDatabases ?? [];
  const kv = overview?.discovered?.kvNamespaces;
  const spStores = kv?.sharedPreferences ?? [];
  const dsStores = kv?.dataStore ?? [];
  const mmkvStores = kv?.mmkv ?? [];
  const probeEntries = overview?.probes ? Object.entries(overview.probes) : [];

  const handleNavigatePanel = useCallback(
    (panel: PanelId) => {
      if (onNavigatePanel) {
        onNavigatePanel(panel);
        return;
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: PANEL_SHORTCUT_KEY[panel] }));
      }
    },
    [onNavigatePanel],
  );

  return (
    <div class="h-full overflow-y-auto p-4 space-y-4">
      {errorMessage && <ErrorBanner title={t("overview.connectionIssue")} message={errorMessage} />}

      {crash?.hasLastCrash && (
        <button
          type="button"
          onClick={onJumpToCrash}
          class="dm-callout-danger flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dm-danger-dot)]"
        >
          <div class="flex items-start gap-2.5 min-w-0">
            <IconAlert size={16} class="mt-0.5 shrink-0" />
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-semibold">{t("overview.lastCrashTitle")}</span>
                {crash.lastCrashSummary?.threadName && (
                  <Badge tone="danger">
                    {t("overview.crashThread", { name: crash.lastCrashSummary.threadName })}
                  </Badge>
                )}
              </div>
              <div class="mt-0.5 truncate font-mono-tabular text-xs">
                {crash.lastCrashSummary?.exceptionClass ?? "UncaughtException"}
                {crash.lastCrashSummary?.message ? `: ${crash.lastCrashSummary.message}` : ""}
              </div>
              {crash.lastCrashSummary?.timestampMs && (
                <div class="mt-0.5 font-mono-tabular text-[10px] opacity-80">
                  {formatShortDateTime(crash.lastCrashSummary.timestampMs)}
                </div>
              )}
            </div>
          </div>
          <span class="dm-btn-danger shrink-0 px-2.5 py-1 text-[11px]">
            {t("overview.inspectStacktrace")}
          </span>
        </button>
      )}

      {/* Top identity + heap cards */}
      <div class="grid gap-3 md:grid-cols-3">
        <section class="dm-card p-3.5">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="dm-section-title">{t("overview.application")}</h3>
            {overview?.app?.debuggable && <Badge tone="success">{t("overview.debuggable")}</Badge>}
          </div>
          <div class="truncate font-mono-tabular text-xs font-semibold dm-text">
            {overview?.app?.packageName ?? "—"}
          </div>
          <dl class="mt-2.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-[11px] xl:grid-cols-2">
            <div class="min-w-0">
              <dt class="dm-text-muted">{t("overview.version")}</dt>
              <dd class="truncate font-mono-tabular dm-text">
                {overview?.app?.versionName ?? "—"}
                {overview?.app?.versionCode !== undefined ? ` (${overview.app.versionCode})` : ""}
              </dd>
            </div>
            <div>
              <dt class="dm-text-muted">{t("overview.server")}</dt>
              <dd class="whitespace-nowrap font-mono-tabular dm-text">
                :{overview?.server?.activePort ?? "—"}{" "}
                <span class="dm-text-muted">
                  ({overview?.server?.allowLanAccess ? "LAN" : "127.0.0.1"})
                </span>
              </dd>
            </div>
          </dl>
          <div class="mt-2.5 border-t border-[var(--dm-border)] pt-2">
            <div class="text-[10px] dm-text-muted">{t("overview.foregroundActivity")}</div>
            <div
              class="truncate font-mono-tabular text-[11px] font-medium text-[var(--dm-accent-text)]"
              title={overview?.foregroundActivity ?? undefined}
            >
              {overview?.foregroundActivity ?? t("overview.noneBackground")}
            </div>
          </div>
        </section>

        <section class="dm-card p-3.5">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="dm-section-title">{t("overview.deviceProcess")}</h3>
            {overview?.process?.isMainProcess && (
              <Badge tone="info">{t("overview.mainProcess")}</Badge>
            )}
          </div>
          <div class="truncate font-mono-tabular text-xs font-semibold dm-text">
            {overview?.process?.deviceModel ?? "—"}
          </div>
          <dl class="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <dt class="dm-text-muted">{t("overview.android")}</dt>
              <dd class="font-mono-tabular dm-text">
                {overview?.process
                  ? `${overview.process.androidRelease} (API ${overview.process.androidSdkInt})`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt class="dm-text-muted">PID</dt>
              <dd class="font-mono-tabular dm-text">{overview?.process?.pid ?? "—"}</dd>
            </div>
          </dl>
          <div class="mt-2.5 border-t border-[var(--dm-border)] pt-2">
            <div class="text-[10px] dm-text-muted">{t("overview.processName")}</div>
            <div class="truncate font-mono-tabular text-[11px] dm-text-secondary">
              {overview?.process?.processName ?? "—"}
            </div>
          </div>
        </section>

        <section class="dm-card p-3.5">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="dm-section-title">{t("overview.heapWaterline")}</h3>
            <span class="font-mono-tabular text-xs font-semibold dm-text">
              {mem ? `${mem.usedPercent.toFixed(1)}%` : "—"}
            </span>
          </div>
          <div class="h-2 w-full overflow-hidden rounded-full bg-[var(--dm-subtle)] border border-[var(--dm-border)]">
            <div
              class="h-full rounded-full transition-all"
              style={{ width: `${usedPct}%`, backgroundColor: memBarColor }}
            />
          </div>
          <dl class="mt-3 grid grid-cols-3 gap-2 text-[11px]">
            <div>
              <dt class="dm-text-muted">{t("overview.used")}</dt>
              <dd class="font-mono-tabular font-medium dm-text">{formatBytes(mem?.usedBytes)}</dd>
            </div>
            <div>
              <dt class="dm-text-muted">{t("overview.allocated")}</dt>
              <dd class="font-mono-tabular dm-text-secondary">
                {formatBytes(mem?.allocatedBytes)}
              </dd>
            </div>
            <div>
              <dt class="dm-text-muted">{t("overview.maxHeap")}</dt>
              <dd class="font-mono-tabular dm-text-secondary">{formatBytes(mem?.maxBytes)}</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Interactive MCP Visual Node-Graph Topology */}
      <McpTopologyGraph rpc={rpc} overview={overview} onNavigatePanel={handleNavigatePanel} />

      {/* Discovered Storage Quick-Jump Chips */}
      <section class="dm-card p-3.5">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="dm-section-title">{t("overview.discoveredStorage")}</h3>
          <span class="text-[11px] dm-text-muted">{t("overview.clickToOpen")}</span>
        </div>

        <div class="grid gap-3 md:grid-cols-2">
          <div>
            <div class="mb-1.5 flex items-center gap-1.5 text-[11px] dm-text-secondary">
              <IconDatabase size={13} class="text-[var(--dm-info-dot)]" />
              <span>{t("overview.sqliteDatabases", { count: dbs.length })}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              {dbs.length === 0 ? (
                <span class="font-mono-tabular text-[11px] dm-text-muted">
                  {t("overview.noneDiscovered")}
                </span>
              ) : (
                dbs.map((db) => (
                  <button
                    key={db}
                    type="button"
                    onClick={() => onJumpToDb(db)}
                    class="inline-flex items-center rounded-md border px-2 py-1 font-mono-tabular text-[11px] font-medium dm-badge-info transition hover:opacity-85"
                  >
                    {db}
                  </button>
                ))
              )}
            </div>
          </div>

          <div>
            <div class="mb-1.5 flex items-center gap-1.5 text-[11px] dm-text-secondary">
              <IconKey size={13} class="text-[var(--dm-success-dot)]" />
              <span>
                {t("overview.kvNamespaces", {
                  count: spStores.length + dsStores.length + mmkvStores.length,
                })}
              </span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              {spStores.map((name) => (
                <button
                  key={`sp:${name}`}
                  type="button"
                  onClick={() => onJumpToKv("SP", name)}
                  class="dm-chip px-2 py-1 font-mono-tabular text-[11px]"
                >
                  <span class="text-[9px] uppercase dm-text-muted">SP</span>
                  {name}
                </button>
              ))}
              {dsStores.map((name) => (
                <button
                  key={`ds:${name}`}
                  type="button"
                  onClick={() => onJumpToKv("DATASTORE", name)}
                  class="inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono-tabular text-[11px] font-medium dm-badge-success transition hover:opacity-85"
                >
                  <span class="text-[9px] uppercase opacity-80">DS</span>
                  {name}
                </button>
              ))}
              {mmkvStores.map((name) => (
                <button
                  key={`mmkv:${name}`}
                  type="button"
                  onClick={() => onJumpToKv("MMKV", name)}
                  class="inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono-tabular text-[11px] font-medium dm-badge-purple transition hover:opacity-85"
                >
                  <span class="text-[9px] uppercase opacity-80">MMKV</span>
                  {name}
                </button>
              ))}
              {spStores.length + dsStores.length + mmkvStores.length === 0 && (
                <span class="font-mono-tabular text-[11px] dm-text-muted">
                  {t("overview.noneDiscovered")}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 6-Domain Probe Activation Matrix */}
      <section class="dm-card p-3.5">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="dm-section-title">{t("overview.probeMatrix")}</h3>
          <span class="font-mono-tabular text-[11px] dm-text-muted">
            {t("overview.probesActive", {
              active: probeEntries.filter(([, p]) => p.status === "ACTIVE").length,
              total: probeEntries.length || 6,
            })}
          </span>
        </div>

        <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {probeEntries.map(([domain, entry]) => {
            const labelKey = PROBE_LABEL_KEYS[domain];
            const targetPanel = PROBE_PANEL_MAP[domain];
            return (
              <div
                key={domain}
                class="flex flex-col justify-between gap-2 rounded-md border border-[var(--dm-border)] bg-[var(--dm-subtle)] p-3"
              >
                <div>
                  <div class="flex items-center justify-between gap-2">
                    {targetPanel ? (
                      <button
                        type="button"
                        onClick={() => handleNavigatePanel(targetPanel)}
                        class="text-left text-xs font-medium dm-text hover:text-[var(--dm-accent-text)] transition"
                      >
                        {labelKey ? t(labelKey) : domain}
                      </button>
                    ) : (
                      <span class="text-xs font-medium dm-text">
                        {labelKey ? t(labelKey) : domain}
                      </span>
                    )}
                    <Badge tone={probeTone(entry.status)}>{entry.status}</Badge>
                  </div>
                  <p class="mt-1.5 text-[11px] leading-snug dm-text-secondary">{entry.reason}</p>
                </div>
                {entry.details && Object.keys(entry.details).length > 0 && (
                  <div class="flex flex-wrap gap-1 border-t border-[var(--dm-border)] pt-2">
                    {Object.entries(entry.details).map(([k, v]) => (
                      <span
                        key={k}
                        class="rounded border border-[var(--dm-border)] bg-[var(--dm-surface)] px-1.5 py-0.5 font-mono-tabular text-[10px] dm-text-secondary"
                      >
                        {k}={v}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Host Custom Tools Runner */}
      <CustomToolsRunner rpc={rpc} />
    </div>
  );
}
