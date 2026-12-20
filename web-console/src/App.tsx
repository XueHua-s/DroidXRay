import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ConnectAiModal } from "./components/ConnectAiModal";
import { LanAuthModal } from "./components/LanAuthModal";
import { Sidebar } from "./components/Sidebar";
import { ToastStack } from "./components/ToastStack";
import { TopBar } from "./components/TopBar";
import { FilesPanel } from "./panels/files/FilesPanel";
import { KvPanel } from "./panels/kv/KvPanel";
import { LogsPanel } from "./panels/logs/LogsPanel";
import { NetworkPanel } from "./panels/network/NetworkPanel";
import { OverviewPanel } from "./panels/overview/OverviewPanel";
import { SqlitePanel } from "./panels/sqlite/SqlitePanel";
import { UiInspectorPanel } from "./panels/ui/UiInspectorPanel";
import {
  type AppOverview,
  type ConnectionState,
  DroidMcpEventStream,
  DroidMcpRpcClient,
  type KvEngine,
  loadStoredToken,
  type MockMatchedEventPayload,
  type PanelId,
  RpcClientError,
  saveStoredToken,
  type ToastMessage,
} from "./transport";

const PANEL_SHORTCUTS: Record<string, PanelId> = {
  "1": "overview",
  "2": "network",
  "3": "sqlite",
  "4": "kv",
  "5": "files",
  "6": "ui",
  "7": "logs",
};

export function App() {
  const [token, setToken] = useState(() => loadStoredToken());
  const [activePanel, setActivePanel] = useState<PanelId>("overview");
  const [rpcState, setRpcState] = useState<ConnectionState>("connecting");
  const [sseState, setSseState] = useState<ConnectionState>("connecting");
  const [overview, setOverview] = useState<AppOverview | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [connectAiOpen, setConnectAiOpen] = useState(false);
  const [lanAuthOpen, setLanAuthOpen] = useState(false);
  const [lanAuthReason, setLanAuthReason] = useState<string | null>(null);

  const [networkTick, setNetworkTick] = useState(0);
  const [recentNetworkPulse, setRecentNetworkPulse] = useState(false);
  const [activeMockCount, setActiveMockCount] = useState(0);
  const [liveErrorLogs, setLiveErrorLogs] = useState(0);
  const [expandCrashSignal, setExpandCrashSignal] = useState(0);

  const [jumpDb, setJumpDb] = useState<string | null>(null);
  const [jumpKv, setJumpKv] = useState<{ engine: KvEngine; storeName: string } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const tokenRef = useRef(token);
  tokenRef.current = token;
  const streamRef = useRef<DroidMcpEventStream | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToast = useCallback((kind: ToastMessage["kind"], title: string, detail?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ id, kind, title, detail }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const handleUnauthorized = useCallback(() => {
    setRpcState("unauthorized");
    setLanAuthReason("Server returned HTTP 401 Unauthorized. Enter the LAN Bearer pairing token.");
    setLanAuthOpen(true);
  }, []);

  const rpc = useMemo(
    () =>
      new DroidMcpRpcClient({
        getToken: () => tokenRef.current.trim() || null,
        onUnauthorized: handleUnauthorized,
      }),
    [handleUnauthorized],
  );

  const fetchOverview = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await rpc.callTool<AppOverview>("app_get_overview");
      setOverview(data);
      setRpcState("connected");
      setOverviewError(null);
      setLanAuthReason(null);
    } catch (err) {
      if (err instanceof RpcClientError && (err.status === 401 || err.status === 403)) {
        setRpcState("unauthorized");
        setOverviewError("LAN Bearer token required (HTTP 401).");
      } else {
        setRpcState("disconnected");
        setOverviewError(
          err instanceof Error ? err.message : "Unable to reach DroidMCP runtime on this host.",
        );
      }
    } finally {
      setRefreshing(false);
    }
  }, [rpc]);

  useEffect(() => {
    void fetchOverview();

    const stream = new DroidMcpEventStream({
      getToken: () => tokenRef.current.trim() || null,
      onStateChange: setSseState,
      onUnauthorized: handleUnauthorized,
      onEvent: (evt) => {
        if (evt.topic === "network_recorded") {
          setNetworkTick((n) => n + 1);
          setRecentNetworkPulse(true);
          if (pulseTimerRef.current) {
            clearTimeout(pulseTimerRef.current);
          }
          pulseTimerRef.current = setTimeout(() => setRecentNetworkPulse(false), 1800);
        } else if (evt.topic === "log_error") {
          setLiveErrorLogs((n) => n + 1);
        } else if (evt.topic === "mock_matched") {
          setNetworkTick((n) => n + 1);
          const m = evt.data as Partial<MockMatchedEventPayload> | null;
          const rem =
            m?.remainingTimes !== undefined
              ? m.remainingTimes < 0
                ? "∞ left"
                : `${m.remainingTimes} left`
              : "";
          pushToast(
            "mock",
            `Mock hit: ${m?.ruleId ?? "rule"} (HTTP ${m?.statusCode ?? 200})`,
            [m?.method, m?.url, rem].filter(Boolean).join(" · "),
          );
        }
      },
    });
    streamRef.current = stream;
    stream.start();

    return () => {
      stream.stop();
      streamRef.current = null;
      if (pulseTimerRef.current) {
        clearTimeout(pulseTimerRef.current);
      }
    };
  }, [fetchOverview, handleUnauthorized, pushToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (connectAiOpen || lanAuthOpen || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      const next = PANEL_SHORTCUTS[e.key];
      if (next) {
        e.preventDefault();
        setActivePanel(next);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [connectAiOpen, lanAuthOpen]);

  const handleApplyToken = (nextToken: string) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    saveStoredToken(nextToken);
    setLanAuthOpen(false);
    setLanAuthReason(null);
    void fetchOverview();
    streamRef.current?.reconnect();
    pushToast("success", "LAN Bearer token applied");
  };

  const handleClearToken = () => {
    tokenRef.current = "";
    setToken("");
    saveStoredToken("");
    setLanAuthOpen(false);
    void fetchOverview();
    streamRef.current?.reconnect();
    pushToast("info", "Cleared LAN Bearer token");
  };

  const overallState: ConnectionState =
    rpcState === "unauthorized" || sseState === "unauthorized"
      ? "unauthorized"
      : sseState === "connected" && rpcState === "connected"
        ? "connected"
        : rpcState === "connecting" || sseState === "connecting"
          ? "connecting"
          : rpcState === "connected"
            ? "connecting"
            : "disconnected";

  const activePort =
    overview?.server?.activePort ??
    (typeof window !== "undefined" && window.location.port ? Number(window.location.port) : 18080);

  return (
    <div class="flex h-screen flex-col overflow-hidden bg-[#0a0c10] text-zinc-100">
      <TopBar
        connectionState={overallState}
        overview={overview}
        hasToken={Boolean(token.trim())}
        refreshing={refreshing}
        onRefresh={() => void fetchOverview()}
        onOpenConnectAi={() => setConnectAiOpen(true)}
        onOpenLanAuth={() => {
          setLanAuthReason(null);
          setLanAuthOpen(true);
        }}
      />

      <div class="flex flex-1 overflow-hidden">
        <Sidebar
          activePanel={activePanel}
          onSelect={setActivePanel}
          errorLogCount={liveErrorLogs}
          activeMockCount={activeMockCount}
          hasLastCrash={Boolean(overview?.crash?.hasLastCrash)}
          recentNetworkPulse={recentNetworkPulse}
        />

        <main class="flex-1 overflow-hidden bg-[#0a0c10]">
          {activePanel === "overview" && (
            <OverviewPanel
              rpc={rpc}
              overview={overview}
              errorMessage={overviewError}
              onJumpToCrash={() => {
                setExpandCrashSignal((n) => n + 1);
                setActivePanel("logs");
              }}
              onJumpToDb={(dbName) => {
                setJumpDb(dbName);
                setActivePanel("sqlite");
              }}
              onJumpToKv={(engine, storeName) => {
                setJumpKv({ engine, storeName });
                setActivePanel("kv");
              }}
            />
          )}

          {activePanel === "network" && (
            <NetworkPanel
              rpc={rpc}
              networkTick={networkTick}
              onMockCountChange={setActiveMockCount}
              onToast={pushToast}
            />
          )}

          {activePanel === "sqlite" && (
            <SqlitePanel rpc={rpc} initialDb={jumpDb} onToast={pushToast} />
          )}

          {activePanel === "kv" && <KvPanel rpc={rpc} initialTarget={jumpKv} onToast={pushToast} />}

          {activePanel === "files" && <FilesPanel rpc={rpc} onToast={pushToast} />}

          {activePanel === "ui" && <UiInspectorPanel rpc={rpc} />}

          {activePanel === "logs" && (
            <LogsPanel
              rpc={rpc}
              liveErrorCount={liveErrorLogs}
              expandCrashSignal={expandCrashSignal}
              onClearLiveErrors={() => setLiveErrorLogs(0)}
            />
          )}
        </main>
      </div>

      <ConnectAiModal
        open={connectAiOpen}
        port={activePort}
        allowLanAccess={Boolean(overview?.server?.allowLanAccess)}
        onClose={() => setConnectAiOpen(false)}
      />

      <LanAuthModal
        open={lanAuthOpen}
        currentToken={token}
        reason={lanAuthReason}
        onApply={handleApplyToken}
        onClear={handleClearToken}
        onClose={() => setLanAuthOpen(false)}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
