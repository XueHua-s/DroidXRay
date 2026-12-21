import { useState } from "preact/hooks";
import { IconZap } from "../../components/Icons";
import { Badge, type BadgeTone, JsonCodeBlock } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import {
  formatBytes,
  formatDuration,
  formatTime,
  type NetworkDetailResponse,
} from "../../transport";

type DetailTab = "headers" | "request" | "response";

function statusTone(code: number | null): BadgeTone {
  if (code === null || code >= 500) {
    return "danger";
  }
  if (code >= 400) {
    return "warning";
  }
  if (code >= 200 && code < 300) {
    return "success";
  }
  return "info";
}

function HeadersTable({ headers }: { headers: Record<string, string | string[]> }) {
  const { t } = useI18n();
  const entries = Object.entries(headers ?? {});
  if (entries.length === 0) {
    return <div class="font-mono-tabular text-[11px] dm-text-muted">{t("network.noHeaders")}</div>;
  }
  return (
    <div class="dm-code overflow-hidden">
      <table class="dm-table font-mono-tabular text-[11px]">
        <tbody>
          {entries.map(([key, value]) => (
            <tr key={key} class="last:border-b-0">
              <td class="w-44 px-2.5 py-1.5 align-top font-semibold dm-text-secondary break-all">
                {key}
              </td>
              <td class="px-2.5 py-1.5 align-top dm-text break-all">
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
  const { locale, t } = useI18n();
  const [tab, setTab] = useState<DetailTab>("response");

  if (loading && !detail) {
    return (
      <div class="flex h-full items-center justify-center font-mono-tabular text-xs dm-text-muted">
        {t("network.loadingDetail")}
      </div>
    );
  }

  if (!detail) {
    return (
      <div class="flex h-full items-center justify-center p-6 text-center text-xs dm-text-muted">
        {t("network.selectPrompt")}
      </div>
    );
  }

  return (
    <div class="dm-app flex h-full flex-col overflow-hidden">
      <div class="dm-toolbar px-3.5 py-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge tone="info">{detail.method}</Badge>
              <Badge tone={statusTone(detail.statusCode)}>
                {detail.statusCode !== null ? String(detail.statusCode) : "IO_ERR"}
              </Badge>
              {detail.mocked && (
                <Badge tone="purple">
                  {t("network.mocked")} {detail.mockRuleId ? `(${detail.mockRuleId})` : ""}
                </Badge>
              )}
              {detail.fromPreviousProcess && (
                <Badge tone="warning">
                  {detail.previousPid != null
                    ? ml(locale, "prevProcess", { pid: detail.previousPid })
                    : ml(locale, "prevCrash")}
                </Badge>
              )}
              <span class="font-mono-tabular text-[11px] dm-text-secondary">
                {formatDuration(detail.durationMs)}
              </span>
              <span class="font-mono-tabular text-[11px] dm-text-muted">
                {formatBytes(detail.responseBytes)}
              </span>
              <span class="font-mono-tabular text-[10px] dm-text-muted">
                {formatTime(detail.timestampMs)}
              </span>
            </div>
            <div class="mt-1.5 break-all font-mono-tabular text-xs dm-text" title={detail.url}>
              {detail.url}
            </div>
            {detail.error && (
              <div class="mt-1 font-mono-tabular text-[11px] text-[var(--dm-danger-text)]">
                Error: {detail.error}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onCreateMockFromRequest(detail, accumulatedBody)}
            class="dm-btn shrink-0 px-2.5 py-1.5 text-[11px]"
          >
            <IconZap size={12} class="text-[var(--dm-purple-dot)]" />
            {t("network.createMock")}
          </button>
        </div>

        <div class="mt-2.5">
          <div class="dm-segmented">
            {(
              [
                { id: "response", label: t("network.tabResponse") },
                { id: "request", label: t("network.tabRequest") },
                { id: "headers", label: t("network.tabHeaders") },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                class={`dm-tab ${tab === item.id ? "dm-tab-active" : ""}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto p-3.5 space-y-3">
        {tab === "headers" && (
          <>
            <div>
              <h4 class="dm-section-title mb-1.5">{t("network.reqHeaders")}</h4>
              <HeadersTable headers={detail.requestHeaders} />
            </div>
            <div>
              <h4 class="dm-section-title mb-1.5">{t("network.resHeaders")}</h4>
              <HeadersTable headers={detail.responseHeaders} />
            </div>
          </>
        )}

        {tab === "request" && (
          <div class="space-y-2">
            {detail.requestBodyTruncated && (
              <Badge tone="warning">{t("network.reqTruncated")}</Badge>
            )}
            <JsonCodeBlock text={detail.requestBody} maxHeight="max-h-[65vh]" />
          </div>
        )}

        {tab === "response" && (
          <div class="space-y-2.5">
            {detail.bodySkippedReason && (
              <div class="dm-callout-warning px-3 py-2 text-xs">
                {t("network.bodySkipped")}{" "}
                <span class="font-mono-tabular">{detail.bodySkippedReason}</span>
              </div>
            )}

            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] dm-text-secondary">
              <span class="font-mono-tabular">
                {t("network.capturedStats", {
                  captured: formatBytes(detail.capturedResponseBytes),
                  wire: formatBytes(detail.responseBytes),
                })}
                {detail.contentType ? ` · ${detail.contentType}` : ""}
              </span>
              {detail.truncated && detail.nextBodyOffset !== null && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={onLoadNextChunk}
                  class="dm-btn px-2.5 py-1 font-mono-tabular text-[11px]"
                >
                  {loadingMore
                    ? t("network.loadingChunk")
                    : t("network.loadNextChunk", { offset: detail.nextBodyOffset })}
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
