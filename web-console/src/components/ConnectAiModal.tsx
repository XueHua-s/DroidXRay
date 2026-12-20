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
  const adbCmd = `adb forward tcp:${port} tcp:${port}`;
  const mcpUrl = `http://localhost:${port}/mcp`;
  const claudeCmd = `claude mcp add --transport http droidmcp ${mcpUrl}`;
  const cursorHttpJson = JSON.stringify(
    {
      mcpServers: {
        droidmcp: {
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
        droidmcp: {
          command: "node",
          args: ["./tools/mcp-stdio-bridge/dist/droidmcp-bridge.mjs", "--url", mcpUrl],
        },
      },
    },
    null,
    2,
  );

  const snippets = [
    {
      id: "adb",
      title: "1. Forward USB Port (adb)",
      badge: "Required over USB",
      tone: "cyan" as const,
      code: adbCmd,
    },
    {
      id: "claude",
      title: "2. Claude Code (Streamable HTTP)",
      badge: "CLI 1-liner",
      tone: "emerald" as const,
      code: claudeCmd,
    },
    {
      id: "cursor-http",
      title: "3. Cursor / Windsurf (.cursor/mcp.json — Streamable HTTP)",
      badge: "Recommended",
      tone: "emerald" as const,
      code: cursorHttpJson,
    },
    {
      id: "cursor-stdio",
      title: "4. Stdio Bridge Fallback (.cursor/mcp.json — droidmcp-bridge.mjs)",
      badge: "Legacy stdio clients",
      tone: "violet" as const,
      code: cursorStdioJson,
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Connect AI Coding Assistant (MCP)"
      subtitle={`Point Claude Code, Cursor, or Windsurf at ${mcpUrl} for live Android process introspection.`}
      maxWidth="max-w-2xl"
    >
      <div class="space-y-4">
        {allowLanAccess && (
          <div class="rounded border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            LAN Access is enabled on this runtime. Non-loopback MCP clients must send{" "}
            <code class="font-mono-tabular text-amber-100">
              Authorization: Bearer &lt;token&gt;
            </code>{" "}
            (or pass <code class="font-mono-tabular text-amber-100">--token</code> to{" "}
            <code class="font-mono-tabular text-amber-100">droidmcp-bridge.mjs</code>).
          </div>
        )}

        {snippets.map((item) => (
          <div
            key={item.id}
            class="rounded-md border border-[#1e2633] bg-[#0b0e14] overflow-hidden"
          >
            <div class="flex items-center justify-between gap-2 border-b border-[#1e2633] bg-[#111620] px-3 py-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-medium text-zinc-200">{item.title}</span>
                <Badge tone={item.tone}>{item.badge}</Badge>
              </div>
              <CopyButton text={item.code} />
            </div>
            <pre class="overflow-x-auto p-3 font-mono-tabular text-[11px] leading-relaxed text-zinc-200">
              {item.code}
            </pre>
          </div>
        ))}
      </div>
    </Modal>
  );
}
