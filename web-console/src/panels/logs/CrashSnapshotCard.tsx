import { useState } from "preact/hooks";
import { IconAlert, IconChevronDown, IconChevronRight } from "../../components/Icons";
import { Badge, CopyButton } from "../../components/ShellPrimitives";
import { useI18n } from "../../i18n";
import { ml } from "../../i18n/microLabels";
import { type CrashSnapshot, formatShortDateTime } from "../../transport";
import { LEVEL_STYLE } from "./LogDetailPane";

export function CrashSnapshotCard({
  crash,
  expanded,
  onToggleExpanded,
}: {
  crash: CrashSnapshot;
  expanded: boolean;
  onToggleExpanded: () => void;
}) {
  const { locale, t } = useI18n();
  const [preCrashLogsOpen, setPreCrashLogsOpen] = useState(false);
  const preCrashLogs = crash.recentLogs ?? [];

  return (
    <div class="dm-callout-danger mx-3 mt-3 overflow-hidden shrink-0">
      <div class="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={onToggleExpanded}
          class="flex flex-1 items-center gap-2 min-w-0 text-left hover:opacity-90 focus:outline-none"
        >
          {expanded ? (
            <IconChevronDown size={13} class="shrink-0" />
          ) : (
            <IconChevronRight size={13} class="shrink-0" />
          )}
          <IconAlert size={14} class="shrink-0" />
          <span class="shrink-0 whitespace-nowrap text-xs font-semibold">
            {t("logs.lastCrash")}
          </span>
          <Badge tone="danger">{crash.threadName}</Badge>
          <span class="truncate font-mono-tabular text-xs">
            {crash.exceptionClass}
            {crash.message ? `: ${crash.message}` : ""}
          </span>
        </button>
        <div class="flex items-center gap-2 shrink-0">
          <span class="font-mono-tabular text-[10px] opacity-80">
            {formatShortDateTime(crash.timestampMs)}
          </span>
          <CopyButton text={crash.stackTrace} label={t("logs.copyStack")} />
        </div>
      </div>

      {expanded && (
        <>
          <pre class="dm-code max-h-56 overflow-auto rounded-none border-x-0 border-b-0 p-3 font-mono-tabular text-[11px] leading-relaxed text-[var(--dm-danger-text)]">
            {crash.stackTrace}
          </pre>
          {preCrashLogs.length > 0 && (
            <div class="border-t dm-border bg-[var(--dm-surface)]">
              <button
                type="button"
                onClick={() => setPreCrashLogsOpen((v) => !v)}
                class="flex w-full items-center gap-1.5 bg-[var(--dm-subtle)] px-3 py-1.5 text-left font-mono-tabular text-[11px] font-medium dm-text-secondary hover:text-[var(--dm-text)]"
              >
                {preCrashLogsOpen ? (
                  <IconChevronDown size={12} class="shrink-0" />
                ) : (
                  <IconChevronRight size={12} class="shrink-0" />
                )}
                <span>{ml(locale, "preCrashLogs", { count: preCrashLogs.length })}</span>
              </button>
              {preCrashLogsOpen && (
                <div class="max-h-48 overflow-auto border-t dm-border">
                  <table class="dm-table font-mono-tabular text-[10px]">
                    <tbody>
                      {preCrashLogs.map((entry, idx) => {
                        const st = LEVEL_STYLE[entry.level] ?? LEVEL_STYLE.I;
                        return (
                          <tr key={`${entry.timestamp}-${idx}`}>
                            <td class="whitespace-nowrap px-2 py-0.5 align-top dm-text-muted">
                              {entry.timestamp}
                            </td>
                            <td class="px-1.5 py-0.5 align-top text-center">
                              <span
                                class={`inline-block rounded border px-1 py-0 text-[9px] font-bold ${st?.pill ?? "dm-badge-neutral"}`}
                              >
                                {entry.level}
                              </span>
                            </td>
                            <td
                              class="max-w-[140px] truncate px-2 py-0.5 align-top font-medium text-[var(--dm-accent-text)]"
                              title={entry.tag}
                            >
                              {entry.tag}
                            </td>
                            <td
                              class={`px-2 py-0.5 align-top break-words whitespace-pre-wrap ${st?.row ?? "dm-text"}`}
                            >
                              {entry.message}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
