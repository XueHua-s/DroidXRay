import { IconAlert, IconDatabase, IconKey } from "../../components/Icons";
import { Badge, type BadgeTone, ErrorBanner } from "../../components/ShellPrimitives";
import {
  type AppOverview,
  type DroidMcpRpcClient,
  formatBytes,
  formatShortDateTime,
  type KvEngine,
} from "../../transport";
import { CustomToolsRunner } from "./CustomToolsRunner";

const PROBE_LABELS: Record<string, string> = {
  overview_logcat: "Overview & Single-PID Logs",
  network: "Network & Live Mock",
  sqlite: "SQLite / Room",
  kv: "Key-Value (SP / DataStore / MMKV)",
  files: "Sandbox Filesystem",
  ui_tree: "View & Compose UI Tree",
};

function probeTone(status: string): BadgeTone {
  const norm = status.toUpperCase();
  if (norm === "ACTIVE") {
    return "emerald";
  }
  if (norm === "AVAILABLE") {
    return "amber";
  }
  return "zinc";
}

export function OverviewPanel({
  rpc,
  overview,
  errorMessage,
  onJumpToCrash,
  onJumpToDb,
  onJumpToKv,
}: {
  rpc: DroidMcpRpcClient;
  overview: AppOverview | null;
  errorMessage: string | null;
  onJumpToCrash: () => void;
  onJumpToDb: (dbName: string) => void;
  onJumpToKv: (engine: KvEngine, storeName: string) => void;
}) {
  const mem = overview?.memory;
  const usedPct = mem ? Math.min(100, Math.max(0, mem.usedPercent)) : 0;
  const memBarColor =
    usedPct >= 85 ? "bg-rose-500" : usedPct >= 65 ? "bg-amber-400" : "bg-emerald-400";

  const crash = overview?.crash;
  const dbs = overview?.discovered?.sqliteDatabases ?? [];
  const kv = overview?.discovered?.kvNamespaces;
  const spStores = kv?.sharedPreferences ?? [];
  const dsStores = kv?.dataStore ?? [];
  const mmkvStores = kv?.mmkv ?? [];
  const probeEntries = overview?.probes ? Object.entries(overview.probes) : [];

  return (
    <div class="h-full overflow-y-auto p-4 space-y-4">
      {errorMessage && <ErrorBanner title="Runtime connection issue" message={errorMessage} />}

      {crash?.hasLastCrash && (
        <button
          type="button"
          onClick={onJumpToCrash}
          class="flex w-full items-center justify-between gap-3 rounded-md border border-rose-500/45 bg-rose-500/10 px-4 py-3 text-left transition hover:bg-rose-500/15 focus:outline-none focus:ring-2 focus:ring-rose-500/50"
        >
          <div class="flex items-start gap-2.5 min-w-0">
            <IconAlert size={16} class="mt-0.5 text-rose-400" />
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold text-rose-200">
                  Last Uncaught Crash Recorded
                </span>
                {crash.lastCrashSummary?.threadName && (
                  <Badge tone="rose">thread: {crash.lastCrashSummary.threadName}</Badge>
                )}
              </div>
              <div class="mt-0.5 truncate font-mono-tabular text-xs text-rose-100">
                {crash.lastCrashSummary?.exceptionClass ?? "UncaughtException"}
                {crash.lastCrashSummary?.message ? `: ${crash.lastCrashSummary.message}` : ""}
              </div>
              {crash.lastCrashSummary?.timestampMs && (
                <div class="mt-0.5 font-mono-tabular text-[10px] text-rose-300/80">
                  {formatShortDateTime(crash.lastCrashSummary.timestampMs)}
                </div>
              )}
            </div>
          </div>
          <span class="shrink-0 rounded border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-100">
            Inspect Stacktrace →
          </span>
        </button>
      )}

      {/* Top identity + heap cards */}
      <div class="grid gap-3 md:grid-cols-3">
        <section class="rounded-md border border-[#1e2633] bg-[#0f131a] p-3.5">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Application
            </h3>
            {overview?.app?.debuggable && <Badge tone="emerald">debuggable</Badge>}
          </div>
          <div class="truncate font-mono-tabular text-xs font-semibold text-zinc-100">
            {overview?.app?.packageName ?? "—"}
          </div>
          <dl class="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <dt class="text-zinc-500">Version</dt>
              <dd class="font-mono-tabular text-zinc-200">
                {overview?.app?.versionName ?? "—"}
                {overview?.app?.versionCode !== undefined ? ` (${overview.app.versionCode})` : ""}
              </dd>
            </div>
            <div>
              <dt class="text-zinc-500">Server</dt>
              <dd class="font-mono-tabular text-zinc-200">
                :{overview?.server?.activePort ?? "—"}{" "}
                <span class="text-zinc-500">
                  ({overview?.server?.allowLanAccess ? "LAN" : "127.0.0.1"})
                </span>
              </dd>
            </div>
          </dl>
          <div class="mt-2.5 border-t border-[#1a212e] pt-2">
            <div class="text-[10px] text-zinc-500">Foreground Activity</div>
            <div
              class="truncate font-mono-tabular text-[11px] text-cyan-300"
              title={overview?.foregroundActivity ?? undefined}
            >
              {overview?.foregroundActivity ?? "None (background)"}
            </div>
          </div>
        </section>

        <section class="rounded-md border border-[#1e2633] bg-[#0f131a] p-3.5">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Device &amp; Process
            </h3>
            {overview?.process?.isMainProcess && <Badge tone="cyan">main proc</Badge>}
          </div>
          <div class="truncate font-mono-tabular text-xs font-semibold text-zinc-100">
            {overview?.process?.deviceModel ?? "—"}
          </div>
          <dl class="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <dt class="text-zinc-500">Android</dt>
              <dd class="font-mono-tabular text-zinc-200">
                {overview?.process
                  ? `${overview.process.androidRelease} (API ${overview.process.androidSdkInt})`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt class="text-zinc-500">PID</dt>
              <dd class="font-mono-tabular text-zinc-200">{overview?.process?.pid ?? "—"}</dd>
            </div>
          </dl>
          <div class="mt-2.5 border-t border-[#1a212e] pt-2">
            <div class="text-[10px] text-zinc-500">Process Name</div>
            <div class="truncate font-mono-tabular text-[11px] text-zinc-300">
              {overview?.process?.processName ?? "—"}
            </div>
          </div>
        </section>

        <section class="rounded-md border border-[#1e2633] bg-[#0f131a] p-3.5">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              JVM Heap Waterline
            </h3>
            <span class="font-mono-tabular text-xs font-semibold text-zinc-100">
              {mem ? `${mem.usedPercent.toFixed(1)}%` : "—"}
            </span>
          </div>
          <div class="h-2.5 w-full overflow-hidden rounded-full bg-[#1a2230]">
            <div
              class={`h-full rounded-full transition-all ${memBarColor}`}
              style={{ width: `${usedPct}%` }}
            />
          </div>
          <dl class="mt-3 grid grid-cols-3 gap-2 text-[11px]">
            <div>
              <dt class="text-zinc-500">Used</dt>
              <dd class="font-mono-tabular text-zinc-100">{formatBytes(mem?.usedBytes)}</dd>
            </div>
            <div>
              <dt class="text-zinc-500">Allocated</dt>
              <dd class="font-mono-tabular text-zinc-300">{formatBytes(mem?.allocatedBytes)}</dd>
            </div>
            <div>
              <dt class="text-zinc-500">Max Heap</dt>
              <dd class="font-mono-tabular text-zinc-300">{formatBytes(mem?.maxBytes)}</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Discovered Storage Quick-Jump Chips */}
      <section class="rounded-md border border-[#1e2633] bg-[#0f131a] p-3.5">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Discovered Local Storage
          </h3>
          <span class="text-[11px] text-zinc-500">Click any store to open directly</span>
        </div>

        <div class="grid gap-3 md:grid-cols-2">
          <div>
            <div class="mb-1.5 flex items-center gap-1.5 text-[11px] text-zinc-400">
              <IconDatabase size={13} class="text-cyan-400" />
              <span>SQLite / Room Databases ({dbs.length})</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              {dbs.length === 0 ? (
                <span class="font-mono-tabular text-[11px] text-zinc-600">None discovered</span>
              ) : (
                dbs.map((db) => (
                  <button
                    key={db}
                    type="button"
                    onClick={() => onJumpToDb(db)}
                    class="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 font-mono-tabular text-[11px] text-cyan-200 transition hover:border-cyan-400 hover:bg-cyan-500/20"
                  >
                    {db}
                  </button>
                ))
              )}
            </div>
          </div>

          <div>
            <div class="mb-1.5 flex items-center gap-1.5 text-[11px] text-zinc-400">
              <IconKey size={13} class="text-emerald-400" />
              <span>
                Key-Value Namespaces ({spStores.length + dsStores.length + mmkvStores.length})
              </span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              {spStores.map((name) => (
                <button
                  key={`sp:${name}`}
                  type="button"
                  onClick={() => onJumpToKv("SP", name)}
                  class="inline-flex items-center gap-1 rounded border border-[#2a3444] bg-[#151b26] px-2 py-1 font-mono-tabular text-[11px] text-zinc-200 hover:border-emerald-500/50"
                >
                  <span class="text-[9px] uppercase text-zinc-500">SP</span>
                  {name}
                </button>
              ))}
              {dsStores.map((name) => (
                <button
                  key={`ds:${name}`}
                  type="button"
                  onClick={() => onJumpToKv("DATASTORE", name)}
                  class="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono-tabular text-[11px] text-emerald-200 hover:border-emerald-400"
                >
                  <span class="text-[9px] uppercase text-emerald-400">DS</span>
                  {name}
                </button>
              ))}
              {mmkvStores.map((name) => (
                <button
                  key={`mmkv:${name}`}
                  type="button"
                  onClick={() => onJumpToKv("MMKV", name)}
                  class="inline-flex items-center gap-1 rounded border border-violet-500/35 bg-violet-500/10 px-2 py-1 font-mono-tabular text-[11px] text-violet-200 hover:border-violet-400"
                >
                  <span class="text-[9px] uppercase text-violet-400">MMKV</span>
                  {name}
                </button>
              ))}
              {spStores.length + dsStores.length + mmkvStores.length === 0 && (
                <span class="font-mono-tabular text-[11px] text-zinc-600">None discovered</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 6-Domain Probe Activation Matrix */}
      <section class="rounded-md border border-[#1e2633] bg-[#0f131a] p-3.5">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            6-Domain Probe Activation Matrix
          </h3>
          <span class="font-mono-tabular text-[11px] text-zinc-500">
            {probeEntries.filter(([, p]) => p.status === "ACTIVE").length} /{" "}
            {probeEntries.length || 6} active
          </span>
        </div>

        <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {probeEntries.map(([domain, entry]) => (
            <div
              key={domain}
              class="rounded border border-[#1e2633] bg-[#0b0e14] p-3 flex flex-col justify-between gap-2"
            >
              <div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-medium text-zinc-200">
                    {PROBE_LABELS[domain] ?? domain}
                  </span>
                  <Badge tone={probeTone(entry.status)}>{entry.status}</Badge>
                </div>
                <p class="mt-1.5 text-[11px] leading-snug text-zinc-400">{entry.reason}</p>
              </div>
              {entry.details && Object.keys(entry.details).length > 0 && (
                <div class="flex flex-wrap gap-1 border-t border-[#18202c] pt-2">
                  {Object.entries(entry.details).map(([k, v]) => (
                    <span
                      key={k}
                      class="rounded bg-[#131924] px-1.5 py-0.5 font-mono-tabular text-[10px] text-zinc-400"
                    >
                      {k}={v}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Host Custom Tools Runner */}
      <CustomToolsRunner rpc={rpc} />
    </div>
  );
}
