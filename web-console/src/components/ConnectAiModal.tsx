import { useI18n } from "../i18n";
import { JsonCodeBlock } from "./JsonCodeBlock";
import { Modal } from "./Modal";
import { Badge, CopyButton } from "./ShellPrimitives";

/**
 * Onboarding dialog displaying copy-ready `adb forward`, Claude Code HTTP MCP,
 * and Cursor/Windsurf JSON configuration snippets for the active device port.
 */
export function ConnectAiModal({
  open,
  port,
  allowLanAccess,
  onClose,
}: {
  open: boolean;
  port: number;
  allowLanAccess: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const browserHost = typeof window !== "undefined" ? window.location.hostname.trim() : "";
  const isNonLoopbackHost =
    browserHost.length > 0 &&
    browserHost.toLowerCase() !== "localhost" &&
    browserHost !== "127.0.0.1" &&
    browserHost !== "::1" &&
    browserHost !== "[::1]";
  const formattedHost = isNonLoopbackHost
    ? browserHost.includes(":") && !browserHost.startsWith("[")
      ? `[${browserHost}]`
      : browserHost
    : "localhost";
  const isLan = allowLanAccess || isNonLoopbackHost;
  const adbCmd = `adb forward tcp:${port} tcp:${port}`;
  const mcpUrl = `http://${formattedHost}:${port}/mcp`;
  const claudeCmd = `claude mcp add --transport http droidxray ${mcpUrl}`;
  const cursorHttpJson = JSON.stringify(
    {
      mcpServers: {
        droidxray: {
          url: mcpUrl,
        },
      },
    },
    null,
    2,
  );
  const stdioArgs = ["-y", "@droidxray/mcp-stdio-bridge", "--url", mcpUrl];
  if (isLan) {
    stdioArgs.push("--token", "<YOUR_LAN_BEARER_TOKEN>");
  }
  const cursorStdioJson = JSON.stringify(
    {
      mcpServers: {
        droidxray: {
          command: "npx",
          args: stdioArgs,
        },
      },
    },
    null,
    2,
  );

  const snippets = [
    {
      id: "adb",
      title: t("connectAi.adbTitle"),
      badge: t("connectAi.adbBadge"),
      tone: "info" as const,
      code: adbCmd,
    },
    {
      id: "claude",
      title: t("connectAi.claudeTitle"),
      badge: t("connectAi.claudeBadge"),
      tone: "success" as const,
      code: claudeCmd,
    },
    {
      id: "cursor-http",
      title: t("connectAi.cursorHttpTitle"),
      badge: t("connectAi.cursorHttpBadge"),
      tone: "success" as const,
      code: cursorHttpJson,
    },
    {
      id: "cursor-stdio",
      title: t("connectAi.cursorStdioTitle"),
      badge: t("connectAi.cursorStdioBadge"),
      tone: "info" as const,
      code: cursorStdioJson,
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("connectAi.title")}
      subtitle={t("connectAi.subtitle", { url: mcpUrl })}
      maxWidth="max-w-2xl"
    >
      <div class="space-y-3.5">
        {isLan && (
          <div class="dm-callout-warning px-3 py-2 text-[11px] leading-relaxed">
            {t("connectAi.lanWarningPrefix")}{" "}
            <code class="font-mono-tabular font-semibold">Authorization: Bearer &lt;token&gt;</code>{" "}
            {t("connectAi.lanWarningMid")}{" "}
            <code class="font-mono-tabular font-semibold">--token</code>{" "}
            {t("connectAi.lanWarningSuffix")}
          </div>
        )}

        {snippets.map((item) => (
          <div
            key={item.id}
            class="overflow-hidden rounded-lg border border-[var(--dm-border)] bg-[var(--dm-code-bg)]"
          >
            <div class="flex items-center justify-between gap-2 border-b border-[var(--dm-border)] bg-[var(--dm-subtle)] px-3 py-2">
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <span class="text-xs font-medium dm-text">{item.title}</span>
                <Badge tone={item.tone}>{item.badge}</Badge>
              </div>
              <CopyButton text={item.code} />
            </div>
            <JsonCodeBlock text={item.code} bare />
          </div>
        ))}
      </div>
    </Modal>
  );
}
