import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  type AppOverview,
  type ConnectionState,
  type DroidMcpEvent,
  DroidMcpEventStream,
  DroidMcpRpcClient,
  RpcClientError,
} from "./transport";

const MAX_RECENT_EVENTS = 8;

const STATUS_BADGE: Record<ConnectionState, { label: string; dot: string; pill: string }> = {
  connected: {
    label: "Connected",
    dot: "bg-emerald-400",
    pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  connecting: {
    label: "Connecting",
    dot: "bg-amber-400 animate-pulse",
    pill: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  unauthorized: {
    label: "Token Required",
    dot: "bg-rose-400",
    pill: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  },
  disconnected: {
    label: "Offline",
    dot: "bg-zinc-500",
    pill: "border-zinc-700 bg-zinc-800/70 text-zinc-400",
  },
};

function formatTime(ts: number): string {
  const date = new Date(ts);
  return date.toLocaleTimeString([], { hour12: false });
}

function summarizePayload(data: unknown): string {
  if (typeof data === "string") {
    return data;
  }
  try {
    const raw = JSON.stringify(data);
    return raw.length > 120 ? `${raw.slice(0, 120)}...` : raw;
  } catch {
    return String(data);
  }
}

export function App() {
  const [token, setToken] = useState("");
  const [tokenDraft, setTokenDraft] = useState("");
  const [rpcState, setRpcState] = useState<ConnectionState>("connecting");
  const [sseState, setSseState] = useState<ConnectionState>("connecting");
  const [overview, setOverview] = useState<AppOverview | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [events, setEvents] = useState<DroidMcpEvent[]>([]);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const tokenRef = useRef(token);
  tokenRef.current = token;

  const rpc = useMemo(
    () =>
      new DroidMcpRpcClient({
        getToken: () => tokenRef.current.trim() || null,
      }),
    [],
  );

  const fetchOverview = useCallback(async () => {
    setRpcState("connecting");
    try {
      const data = await rpc.callTool<AppOverview>("app_get_overview");
      setOverview(data);
      setRpcState("connected");
      setErrorMessage(null);
      setLastUpdated(Date.now());
    } catch (err) {
      if (err instanceof RpcClientError && (err.status === 401 || err.status === 403)) {
        setRpcState("unauthorized");
        setErrorMessage("Server requires LAN Bearer token (HTTP 401).");
      } else {
        setRpcState("disconnected");
        setErrorMessage(
          err instanceof Error ? err.message : "Unable to reach DroidMCP runtime on this host.",
        );
      }
    }
  }, [rpc]);

  const streamRef = useRef<DroidMcpEventStream | null>(null);

  useEffect(() => {
    void fetchOverview();

    const stream = new DroidMcpEventStream({
      getToken: () => tokenRef.current.trim() || null,
      onStateChange: setSseState,
      onEvent: (evt) => {
        setEvents((prev) => [evt, ...prev].slice(0, MAX_RECENT_EVENTS));
      },
    });
    streamRef.current = stream;
    stream.start();

    return () => {
      stream.stop();
      streamRef.current = null;
    };
  }, [fetchOverview]);

  const handleApplyToken = (e: Event) => {
    e.preventDefault();
    const next = tokenDraft.trim();
    tokenRef.current = next;
    setToken(next);
    void fetchOverview();
    streamRef.current?.reconnect();
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(id);
      setTimeout(() => setCopiedCmd((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      setCopiedCmd(null);
    }
  };

  const overallState: ConnectionState =
    rpcState === "unauthorized" || sseState === "unauthorized"
      ? "unauthorized"
      : rpcState === "connected"
        ? "connected"
        : rpcState === "connecting"
          ? "connecting"
          : "disconnected";

  const badge = STATUS_BADGE[overallState];
  const origin =
    typeof window !== "undefined" && window.location.origin !== "null"
      ? window.location.origin
      : "http://127.0.0.1:18080";
  const mcpUrl = `${origin}/mcp`;
  const adbCmd = "adb forward tcp:18080 tcp:18080";
  const claudeCmd = `claude mcp add --transport http droidmcp ${mcpUrl}`;
  const probeEntries = overview?.probes ? Object.entries(overview.probes) : [];

  return (
    <div class="min-h-screen bg-[#0a0c10] text-zinc-100">
      <header class="border-b border-[#1e2430] bg-[#0e1117]">
        <div class="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3">
          <div class="flex items-center gap-3">
            <div class="flex h-7 w-7 items-center justify-center rounded border border-emerald-500/40 bg-emerald-500/10 font-mono-tabular text-xs font-semibold text-emerald-300">
              DM
            </div>
            <div>
              <div class="flex items-center gap-2">
                <h1 class="text-sm font-semibold tracking-tight text-zinc-100">DroidMCP</h1>
                <span class="rounded border border-[#242c3a] bg-[#141923] px-1.5 py-0.5 font-mono-tabular text-[11px] text-zinc-400">
                  M1 Shell
                </span>
              </div>
              <p class="font-mono-tabular text-[11px] text-zinc-500">{origin}</p>
            </div>
          </div>

          <div class="flex items-center gap-2.5">
            <span
              class={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badge.pill}`}
            >
              <span class={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
              {badge.label}
            </span>
            <button
              type="button"
              onClick={() => void fetchOverview()}
              class="rounded border border-[#262f3f] bg-[#141923] px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-[#1a2130] focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            >
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main class="mx-auto grid max-w-5xl gap-4 px-5 py-5 md:grid-cols-3">
        <section class="rounded-md border border-[#1e2430] bg-[#11141b] p-4 md:col-span-2">
          <div class="mb-3 flex items-center justify-between border-b border-[#1e2430] pb-2.5">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Runtime &amp; Server Info
            </h2>
            <span class="font-mono-tabular text-[11px] text-zinc-500">
              {lastUpdated ? `Synced ${formatTime(lastUpdated)}` : "Awaiting handshake"}
            </span>
          </div>

          {errorMessage && (
            <div class="mb-3 rounded border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <div class="font-medium">Runtime unreachable</div>
              <div class="mt-0.5 font-mono-tabular text-[11px] text-amber-300/90">
                {errorMessage}
              </div>
            </div>
          )}

          <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-xs sm:grid-cols-3">
            <div>
              <dt class="text-[11px] text-zinc-500">Package</dt>
              <dd class="mt-0.5 truncate font-mono-tabular text-zinc-200">
                {overview?.packageName ?? "—"}
              </dd>
            </div>
            <div>
              <dt class="text-[11px] text-zinc-500">App Version</dt>
              <dd class="mt-0.5 font-mono-tabular text-zinc-200">
                {overview?.versionName ?? "—"}
                {overview?.versionCode !== undefined ? ` (${overview.versionCode})` : ""}
              </dd>
            </div>
            <div>
              <dt class="text-[11px] text-zinc-500">Process PID</dt>
              <dd class="mt-0.5 font-mono-tabular text-zinc-200">
                {overview?.pid !== undefined ? overview.pid : "—"}
              </dd>
            </div>
            <div class="col-span-2 sm:col-span-2">
              <dt class="text-[11px] text-zinc-500">Foreground Activity</dt>
              <dd class="mt-0.5 truncate font-mono-tabular text-zinc-200">
                {overview?.foregroundActivity ?? "—"}
              </dd>
            </div>
            <div>
              <dt class="text-[11px] text-zinc-500">JVM Heap</dt>
              <dd class="mt-0.5 font-mono-tabular text-zinc-200">
                {overview?.memory?.usedMb !== undefined && overview?.memory?.maxMb !== undefined
                  ? `${overview.memory.usedMb} / ${overview.memory.maxMb} MB`
                  : "—"}
              </dd>
            </div>
          </dl>

          {probeEntries.length > 0 && (
            <div class="mt-4 border-t border-[#1e2430] pt-3">
              <div class="mb-2 text-[11px] font-medium text-zinc-500">Probes</div>
              <div class="flex flex-wrap gap-1.5">
                {probeEntries.map(([name, status]) => {
                  const active = status === true || status === "ACTIVE" || status === "READY";
                  return (
                    <span
                      key={name}
                      class={`rounded border px-2 py-0.5 font-mono-tabular text-[11px] ${
                        active
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          : "border-[#262f3f] bg-[#161b24] text-zinc-400"
                      }`}
                    >
                      {name}: {typeof status === "object" ? "configured" : String(status)}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section class="rounded-md border border-[#1e2430] bg-[#11141b] p-4">
          <div class="mb-3 flex items-center justify-between border-b border-[#1e2430] pb-2.5">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-zinc-400">Transport</h2>
            <span class="font-mono-tabular text-[11px] text-zinc-500">SSE: {sseState}</span>
          </div>

          <div class="space-y-2 text-xs">
            <div class="flex items-center justify-between rounded border border-[#1e2430] bg-[#0d1017] px-2.5 py-1.5">
              <span class="text-zinc-400">RPC</span>
              <span class="font-mono-tabular text-[11px] text-zinc-200">POST /api/v1/rpc</span>
            </div>
            <div class="flex items-center justify-between rounded border border-[#1e2430] bg-[#0d1017] px-2.5 py-1.5">
              <span class="text-zinc-400">Events</span>
              <span class="font-mono-tabular text-[11px] text-zinc-200">GET /api/v1/events</span>
            </div>
            <div class="flex items-center justify-between rounded border border-[#1e2430] bg-[#0d1017] px-2.5 py-1.5">
              <span class="text-zinc-400">MCP</span>
              <span class="font-mono-tabular text-[11px] text-zinc-200">POST /mcp</span>
            </div>
          </div>

          <form onSubmit={handleApplyToken} class="mt-4 border-t border-[#1e2430] pt-3">
            <label class="block text-[11px] text-zinc-500" for="lan-token">
              LAN Bearer Token (optional)
            </label>
            <div class="mt-1.5 flex gap-1.5">
              <input
                id="lan-token"
                type="password"
                value={tokenDraft}
                onInput={(e) => setTokenDraft((e.currentTarget as HTMLInputElement).value)}
                placeholder="Paste pairing token"
                class="min-w-0 flex-1 rounded border border-[#262f3f] bg-[#0a0c10] px-2 py-1 font-mono-tabular text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                class="rounded border border-[#262f3f] bg-[#161b24] px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              >
                Apply
              </button>
            </div>
          </form>
        </section>

        <section class="rounded-md border border-[#1e2430] bg-[#11141b] p-4 md:col-span-2">
          <div class="mb-2.5 flex items-center justify-between border-b border-[#1e2430] pb-2">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Live Event Stream
            </h2>
            <span class="font-mono-tabular text-[11px] text-zinc-500">
              {events.length} / {MAX_RECENT_EVENTS} buffered
            </span>
          </div>

          {events.length === 0 ? (
            <p class="py-3 font-mono-tabular text-xs text-zinc-500">
              Listening on GET /api/v1/events for network_recorded, log_error, mock_matched...
            </p>
          ) : (
            <ul class="divide-y divide-[#1b212d] font-mono-tabular text-xs">
              {events.map((evt, idx) => (
                <li key={`${evt.receivedAt}-${idx}`} class="flex items-start gap-2.5 py-1.5">
                  <span class="shrink-0 text-[11px] text-zinc-500">
                    {formatTime(evt.receivedAt)}
                  </span>
                  <span class="shrink-0 rounded border border-[#262f3f] bg-[#161b24] px-1.5 py-0.5 text-[10px] text-emerald-300">
                    {evt.topic}
                  </span>
                  <span class="min-w-0 truncate text-zinc-300">{summarizePayload(evt.data)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section class="rounded-md border border-[#1e2430] bg-[#11141b] p-4">
          <h2 class="mb-2.5 border-b border-[#1e2430] pb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Quick Connect
          </h2>
          <div class="space-y-2.5">
            <div>
              <div class="mb-1 flex items-center justify-between text-[11px] text-zinc-500">
                <span>1. Forward USB port</span>
                <button
                  type="button"
                  onClick={() => void handleCopy("adb", adbCmd)}
                  class="text-emerald-400 hover:underline"
                >
                  {copiedCmd === "adb" ? "Copied" : "Copy"}
                </button>
              </div>
              <pre class="overflow-x-auto rounded border border-[#1e2430] bg-[#0a0c10] px-2.5 py-1.5 font-mono-tabular text-[11px] text-zinc-300">
                {adbCmd}
              </pre>
            </div>
            <div>
              <div class="mb-1 flex items-center justify-between text-[11px] text-zinc-500">
                <span>2. Register MCP server</span>
                <button
                  type="button"
                  onClick={() => void handleCopy("claude", claudeCmd)}
                  class="text-emerald-400 hover:underline"
                >
                  {copiedCmd === "claude" ? "Copied" : "Copy"}
                </button>
              </div>
              <pre class="overflow-x-auto rounded border border-[#1e2430] bg-[#0a0c10] px-2.5 py-1.5 font-mono-tabular text-[11px] text-zinc-300">
                {claudeCmd}
              </pre>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
