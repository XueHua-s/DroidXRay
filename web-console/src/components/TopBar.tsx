import type { AppOverview, ConnectionState } from "../transport";
import { IconLock, IconRefresh, IconSparkles } from "./Icons";

const CONNECTION_BADGE: Record<ConnectionState, { label: string; dot: string; pill: string }> = {
  connected: {
    label: "Live SSE",
    dot: "bg-emerald-400",
    pill: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
  },
  connecting: {
    label: "Reconnecting",
    dot: "bg-amber-400 animate-pulse",
    pill: "border-amber-500/35 bg-amber-500/10 text-amber-300",
  },
  unauthorized: {
    label: "Auth Required",
    dot: "bg-rose-400",
    pill: "border-rose-500/35 bg-rose-500/10 text-rose-300",
  },
  disconnected: {
    label: "Offline",
    dot: "bg-zinc-500",
    pill: "border-zinc-700 bg-zinc-800/70 text-zinc-400",
  },
};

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
  const badge = CONNECTION_BADGE[connectionState];
  const pkg = overview?.app?.packageName ?? "No device connected";
  const pid = overview?.process?.pid;
  const port =
    overview?.server?.activePort ??
    (typeof window !== "undefined" && window.location.port ? Number(window.location.port) : 18080);

  return (
    <header class="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#1e2633] bg-[#0d1117] px-3.5">
      <div class="flex items-center gap-3 min-w-0">
        <div class="flex items-center gap-2 shrink-0">
          <div class="flex h-7 w-7 items-center justify-center rounded border border-emerald-500/40 bg-emerald-500/15 font-mono-tabular text-xs font-bold text-emerald-300">
            DM
          </div>
          <span class="text-sm font-semibold tracking-tight text-zinc-100">DroidMCP</span>
        </div>

        <div class="h-4 w-px bg-[#1e2633] hidden sm:block" />

        <div class="hidden sm:flex items-center gap-1.5 min-w-0 rounded border border-[#1e2633] bg-[#121720] px-2 py-1 font-mono-tabular text-[11px]">
          <span class="truncate text-zinc-200 max-w-[220px]" title={pkg}>
            {pkg}
          </span>
          {pid !== undefined && (
            <>
              <span class="text-zinc-600">·</span>
              <span class="text-zinc-400">PID {pid}</span>
            </>
          )}
          <span class="text-zinc-600">·</span>
          <span class="text-cyan-300">:{port}</span>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <span
          class={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono-tabular text-[11px] font-medium ${badge.pill}`}
        >
          <span class={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
          {badge.label}
        </span>

        <button
          type="button"
          onClick={onOpenLanAuth}
          title={
            hasToken ? "LAN Bearer token active — click to manage" : "Configure LAN Bearer token"
          }
          class={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-medium transition focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
            connectionState === "unauthorized"
              ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
              : hasToken
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                : "border-[#263040] bg-[#141a24] text-zinc-300 hover:border-zinc-500"
          }`}
        >
          <IconLock size={13} />
          <span class="hidden md:inline">{hasToken ? "Paired" : "LAN Auth"}</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title="Refresh runtime overview"
          class="inline-flex items-center gap-1.5 rounded border border-[#263040] bg-[#141a24] px-2 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-[#1a2230] focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
        >
          <IconRefresh size={13} class={refreshing ? "animate-spin text-emerald-400" : ""} />
          <span class="hidden md:inline">Sync</span>
        </button>

        <button
          type="button"
          onClick={onOpenConnectAi}
          class="inline-flex items-center gap-1.5 rounded border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
        >
          <IconSparkles size={13} class="text-emerald-300" />
          <span>Connect AI (MCP)</span>
        </button>
      </div>
    </header>
  );
}
