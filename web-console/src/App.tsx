import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ConnectAiModal } from "./components/ConnectAiModal";
import { LanAuthModal } from "./components/LanAuthModal";
import { Sidebar } from "./components/Sidebar";
import { ToastStack } from "./components/ToastStack";
import { TopBar } from "./components/TopBar";
import { I18nProvider, useI18n } from "./i18n";
import { FilesPanel } from "./panels/files/FilesPanel";
import { KvPanel } from "./panels/kv/KvPanel";
import { LogsPanel } from "./panels/logs/LogsPanel";
import { NetworkPanel } from "./panels/network/NetworkPanel";
import { OverviewPanel } from "./panels/overview/OverviewPanel";
import { SqlitePanel } from "./panels/sqlite/SqlitePanel";
import { UiInspectorPanel } from "./panels/ui/UiInspectorPanel";
import { ThemeProvider } from "./theme";
import {
  type AppOverview,
  type ConnectionState,
  DroidXRayEventStream,
  DroidXRayRpcClient,
  type KvEngine,
  loadStoredToken,
  type MockMatchedEventPayload,
  type PanelId,
  RpcClientError,
  saveStoredToken,
  type ToastMessage,
} from "./transport";

const SIDEBAR_STORAGE_KEY = "droidxray.sidebar_collapsed";

const PANEL_SHORTCUTS: Record<string, PanelId> = {
  "1": "overview",
  "2": "network",
  "3": "sqlite",
  "4": "kv",
  "5": "files",
  "6": "ui",
  "7": "logs",
};

function ConsoleShell() {
  const { t } = useI18n();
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage failures.
      }
      return next;
    });
  }, []);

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
  const tRef = useRef(t);
  tRef.current = t;
  const streamRef = useRef<DroidXRayEventStream | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToast = useCallback((kind: ToastMessage["kind"], title: string, detail?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ id, kind, title, detail }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const handleUnauthorized = useCallback(() => {
    setRpcState("unauthorized");
    setLanAuthReason(tRef.current("lanAuth.unauthorizedReason"));
    setLanAuthOpen(true);
  }, []);

  const rpc = useMemo(
    () =>
      new DroidXRayRpcClient({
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
        setOverviewError(tRef.current("lanAuth.unauthorizedOverview"));
      } else {
        setRpcState("disconnected");
        setOverviewError(
          err instanceof Error ? err.message : tRef.current("lanAuth.unreachableOverview"),
        );
      }
    } finally {
      setRefreshing(false);
    }
  }, [rpc]);

  useEffect(() => {
    void fetchOverview();

    const stream = new DroidXRayEventStream({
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
                ? tRef.current("toast.remainingInfinite")
                : tRef.current("toast.remainingCount", { count: m.remainingTimes })
              : "";
          pushToast(
            "mock",
            tRef.current("toast.mockHitTitle", {
              ruleId: m?.ruleId ?? "rule",
              status: m?.statusCode ?? 200,
            }),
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
      if (connectAiOpen || lanAuthOpen) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (e.key === "[") {
        e.preventDefault();
        toggleSidebar();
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
  }, [connectAiOpen, lanAuthOpen, toggleSidebar]);

  const handleApplyToken = (nextToken: string) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    saveStoredToken(nextToken);
    setLanAuthOpen(false);
    setLanAuthReason(null);
    void fetchOverview();
    streamRef.current?.reconnect();
    pushToast("success", t("toast.lanTokenApplied"));
  };

  const handleClearToken = () => {
    tokenRef.current = "";
    setToken("");
    saveStoredToken("");
    setLanAuthOpen(false);
    void fetchOverview();
    streamRef.current?.reconnect();
    pushToast("info", t("toast.lanTokenCleared"));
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
    <div class="dm-app flex h-screen flex-col overflow-hidden">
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
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebar}
          errorLogCount={liveErrorLogs}
          activeMockCount={activeMockCount}
          hasLastCrash={Boolean(overview?.crash?.hasLastCrash)}
          recentNetworkPulse={recentNetworkPulse}
        />

        <main class="dm-app flex-1 overflow-hidden">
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
              onNavigatePanel={setActivePanel}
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
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <ConsoleShell />
      </I18nProvider>
    </ThemeProvider>
  );
}
