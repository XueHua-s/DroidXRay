import { useI18n } from "../i18n";
import { JSON_TOKEN_CLASSES, tokenizeJson } from "./jsonHighlight";
import { Badge, CopyButton, Modal } from "./ShellPrimitives";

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
  const adbCmd = `adb forward tcp:${port} tcp:${port}`;
  const mcpUrl = `http://localhost:${port}/mcp`;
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
  const cursorStdioJson = JSON.stringify(
    {
      mcpServers: {
        droidxray: {
          command: "node",
          args: ["./tools/mcp-stdio-bridge/dist/droidxray-bridge.mjs", "--url", mcpUrl],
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
      isJson: false,
    },
    {
      id: "claude",
      title: t("connectAi.claudeTitle"),
      badge: t("connectAi.claudeBadge"),
      tone: "success" as const,
      code: claudeCmd,
      isJson: false,
    },
    {
      id: "cursor-http",
      title: t("connectAi.cursorHttpTitle"),
      badge: t("connectAi.cursorHttpBadge"),
      tone: "success" as const,
      code: cursorHttpJson,
      isJson: true,
    },
    {
      id: "cursor-stdio",
      title: t("connectAi.cursorStdioTitle"),
      badge: t("connectAi.cursorStdioBadge"),
      tone: "neutral" as const,
      code: cursorStdioJson,
      isJson: true,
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
        {allowLanAccess && (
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
            <pre class="overflow-x-auto p-3 font-mono-tabular text-[11px] leading-relaxed dm-text">
              {item.isJson
                ? tokenizeJson(item.code).map((tok) =>
                    tok.type === "whitespace" ? (
                      tok.value
                    ) : (
                      <span key={tok.offset} class={JSON_TOKEN_CLASSES[tok.type]}>
                        {tok.value}
                      </span>
                    ),
                  )
                : item.code}
            </pre>
          </div>
        ))}
      </div>
    </Modal>
  );
}
