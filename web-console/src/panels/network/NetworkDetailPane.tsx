import { useState } from "preact/hooks";
import { IconZap } from "../../components/Icons";
import { Badge, type BadgeTone, JsonCodeBlock } from "../../components/ShellPrimitives";
import {
  formatBytes,
  formatDuration,
  formatTime,
  type NetworkDetailResponse,
} from "../../transport";

type DetailTab = "headers" | "request" | "response";

function statusTone(code: number | null): BadgeTone {
  if (code === null) {
    return "rose";
  }
  if (code >= 500) {
    return "rose";
  }
  if (code >= 400) {
    return "amber";
  }
  if (code >= 200 && code < 300) {
    return "emerald";
  }
  return "cyan";
}

function HeadersTable({ headers }: { headers: Record<string, string | string[]> }) {
  const entries = Object.entries(headers ?? {});
  if (entries.length === 0) {
    return <div class="font-mono-tabular text-[11px] text-zinc-500">(no headers)</div>;
  }
  return (
    <div class="overflow-hidden rounded border border-[#1e2633] bg-[#0a0c10]">
      <table class="w-full border-collapse font-mono-tabular text-[11px]">
        <tbody>
          {entries.map(([key, value]) => (
            <tr key={key} class="border-b border-[#171d28] last:border-b-0">
              <td class="w-44 px-2.5 py-1.5 align-top font-semibold text-zinc-400 break-all">
                {key}
              </td>
              <td class="px-2.5 py-1.5 align-top text-zinc-200 break-all">
                {Array.isArray(value) ? value.join(", ") : value}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function NetworkDetailPane({
  detail,
  loading,
  loadingMore,
  accumulatedBody,
  onLoadNextChunk,
  onCreateMockFromRequest,
}: {
  detail: NetworkDetailResponse | null;
  loading: boolean;
  loadingMore: boolean;
  accumulatedBody: string;
  onLoadNextChunk: () => void;
  onCreateMockFromRequest: (detail: NetworkDetailResponse, body: string) => void;
}) {
  const [tab, setTab] = useState<DetailTab>("response");

  if (loading && !detail) {
    return (
      <div class="flex h-full items-center justify-center font-mono-tabular text-xs text-zinc-500">
        Loading transaction details...
      </div>
    );
  }

  if (!detail) {
    return (
      <div class="flex h-full items-center justify-center p-6 text-center text-xs text-zinc-500">
        Select a request from the waterfall to inspect masked headers, JSON payloads, or create a
        live Mock rule.
      </div>
    );
  }

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[#0c1016]">
      <div class="border-b border-[#1e2633] bg-[#10151e] px-3.5 py-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge tone="cyan">{detail.method}</Badge>
              <Badge tone={statusTone(detail.statusCode)}>
                {detail.statusCode !== null ? String(detail.statusCode) : "IO_ERR"}
              </Badge>
              {detail.mocked && (
                <Badge tone="violet">
                  MOCKED {detail.mockRuleId ? `(${detail.mockRuleId})` : ""}
                </Badge>
              )}
              <span class="font-mono-tabular text-[11px] text-zinc-400">
                {formatDuration(detail.durationMs)}
              </span>
              <span class="font-mono-tabular text-[11px] text-zinc-500">
                {formatBytes(detail.responseBytes)}
              </span>
              <span class="font-mono-tabular text-[10px] text-zinc-500">
                {formatTime(detail.timestampMs)}
              </span>
            </div>
            <div
              class="mt-1.5 break-all font-mono-tabular text-xs text-zinc-100"
              title={detail.url}
            >
              {detail.url}
            </div>
            {detail.error && (
              <div class="mt-1 font-mono-tabular text-[11px] text-rose-300">
                Error: {detail.error}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onCreateMockFromRequest(detail, accumulatedBody)}
            class="shrink-0 inline-flex items-center gap-1.5 rounded border border-violet-500/45 bg-violet-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-violet-200 transition hover:bg-violet-500/25"
          >
            <IconZap size={12} />
            Create Mock
          </button>
        </div>

        <div class="mt-2.5 flex items-center gap-1">
          {(
            [
              { id: "response", label: "Response Body" },
              { id: "request", label: "Request Body" },
              { id: "headers", label: "Headers" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              class={`rounded px-2.5 py-1 text-[11px] font-medium transition ${
                tab === item.id
                  ? "bg-[#1c2434] text-zinc-100"
                  : "text-zinc-400 hover:bg-[#161c28] hover:text-zinc-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div class="flex-1 overflow-y-auto p-3.5 space-y-3">
        {tab === "headers" && (
          <>
            <div>
              <h4 class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Request Headers (masked)
              </h4>
              <HeadersTable headers={detail.requestHeaders} />
            </div>
            <div>
              <h4 class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Response Headers (masked)
              </h4>
              <HeadersTable headers={detail.responseHeaders} />
            </div>
          </>
        )}

        {tab === "request" && (
          <div class="space-y-2">
            {detail.requestBodyTruncated && (
              <Badge tone="amber">Request body truncated at capture budget</Badge>
            )}
            <JsonCodeBlock text={detail.requestBody} maxHeight="max-h-[65vh]" />
          </div>
        )}

        {tab === "response" && (
          <div class="space-y-2.5">
            {detail.bodySkippedReason && (
              <div class="rounded border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                Body capture skipped:{" "}
                <span class="font-mono-tabular">{detail.bodySkippedReason}</span>
              </div>
            )}

            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
              <span class="font-mono-tabular">
                Captured {formatBytes(detail.capturedResponseBytes)} / Wire{" "}
                {formatBytes(detail.responseBytes)}
                {detail.contentType ? ` · ${detail.contentType}` : ""}
              </span>
              {detail.truncated && detail.nextBodyOffset !== null && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={onLoadNextChunk}
                  class="rounded border border-cyan-500/45 bg-cyan-500/15 px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  {loadingMore
                    ? "Loading chunk..."
                    : `Load Next Chunk (offset ${detail.nextBodyOffset})`}
                </button>
              )}
            </div>

            <JsonCodeBlock text={accumulatedBody} maxHeight="max-h-[62vh]" />
          </div>
        )}
      </div>
    </div>
  );
}
