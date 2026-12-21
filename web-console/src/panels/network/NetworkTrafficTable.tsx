import { useEffect, useRef } from "preact/hooks";
import { Badge, EmptyState } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import {
  formatBytes,
  formatDuration,
  formatTime,
  type NetworkRecordSummary,
} from "../../transport";

export function statusClass(code: number | null): string {
  if (code === null || code >= 500) {
    return "text-[var(--dm-danger-text)]";
  }
  if (code >= 400) {
    return "text-[var(--dm-warning-text)]";
  }
  if (code >= 200 && code < 300) {
    return "text-[var(--dm-success-text)]";
  }
  return "text-[var(--dm-info-text)]";
}

export function shortUrlPath(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function NetworkTrafficTable({
  records,
  selectedId,
  onSelect,
  onClose,
}: {
  records: NetworkRecordSummary[];
  selectedId: string | null;
  onSelect: (requestId: string) => void;
  onClose: () => void;
}) {
  const { locale, t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedId || !containerRef.current) {
      return;
    }
    const row = containerRef.current.querySelector<HTMLTableRowElement>(
      `tr[data-req-id="${CSS.escape(selectedId)}"]`,
    );
    row?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="dialog"],[role="alertdialog"]')) {
        return;
      }
      if (isEditableTarget(e.target)) {
        return;
      }
      if (e.key === "Escape" && selectedId) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (records.length === 0) {
          return;
        }
        e.preventDefault();
        const curIdx = selectedId ? records.findIndex((r) => r.requestId === selectedId) : -1;
        const nextIdx =
          e.key === "ArrowDown"
            ? curIdx < 0
              ? 0
              : Math.min(records.length - 1, curIdx + 1)
            : curIdx < 0
              ? records.length - 1
              : Math.max(0, curIdx - 1);
        const target = records[nextIdx];
        if (target && target.requestId !== selectedId) {
          onSelect(target.requestId);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [records, selectedId, onSelect, onClose]);

  return (
    <div ref={containerRef} class="h-full overflow-y-auto bg-[var(--dm-surface)]">
      {records.length === 0 ? (
        <div class="p-6">
          <EmptyState title={t("network.emptyTitle")} description={t("network.emptyDesc")} />
        </div>
      ) : (
        <table class="dm-table font-mono-tabular text-[11px]">
          <thead>
            <tr>
              <th class="whitespace-nowrap px-2.5 py-2">{t("network.colStatus")}</th>
              <th class="whitespace-nowrap px-2 py-2">{t("network.colMethod")}</th>
              <th class="w-full px-2 py-2">{t("network.colUrl")}</th>
              <th class="whitespace-nowrap px-2 py-2 text-right">{t("network.colTime")}</th>
              <th class="whitespace-nowrap px-2.5 py-2 text-right">{t("network.colSize")}</th>
            </tr>
          </thead>
          <tbody>
            {records.map((rec) => {
              const selected = rec.requestId === selectedId;
              return (
                <tr
                  key={rec.requestId}
                  data-req-id={rec.requestId}
                  onClick={() => onSelect(rec.requestId)}
                  aria-selected={selected}
                  class={`cursor-pointer ${selected ? "dm-row-selected dm-text" : "dm-text"}`}
                >
                  <td
                    class={`whitespace-nowrap px-2.5 py-1.5 font-semibold ${statusClass(rec.statusCode)}`}
                  >
                    <div class="flex items-center gap-1">
                      <span>{rec.statusCode ?? "ERR"}</span>
                      {rec.mocked && <Badge tone="purple">M</Badge>}
                    </div>
                  </td>
                  <td class="whitespace-nowrap px-2 py-1.5 dm-text-secondary">{rec.method}</td>
                  <td class="w-full max-w-0 px-2 py-1.5" title={rec.url}>
                    <div class="truncate">{shortUrlPath(rec.url)}</div>
                    <div class="flex items-center gap-1.5 text-[10px] dm-text-muted">
                      <span class="truncate">{formatTime(rec.timestampMs)}</span>
                      {rec.fromPreviousProcess && (
                        <Badge tone="warning" class="px-1.5 py-0 text-[9px]">
                          {rec.previousPid != null
                            ? ml(locale, "prevProcess", { pid: rec.previousPid })
                            : ml(locale, "prevCrash")}
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td class="whitespace-nowrap px-2 py-1.5 text-right dm-text-secondary">
                    {formatDuration(rec.durationMs)}
                  </td>
                  <td class="whitespace-nowrap px-2.5 py-1.5 text-right dm-text-secondary">
                    {formatBytes(rec.responseBytes)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
