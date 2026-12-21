/**
 * Stateless visual shell micro-primitives: status `Badge`, `CopyButton`,
 * `ErrorBanner`, MCP 32 KB `TruncatedBanner`, and `EmptyState`.
 *
 * Overlay dialogs live in `Modal.tsx` and JSON code rendering lives in
 * `JsonCodeBlock.tsx` so lightweight primitives carry zero modal-stack or lexer
 * coupling.
 */
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { useI18n } from "../i18n";
import { copyTextToClipboard, type McpTruncatedEnvelope } from "../transport";
import { IconAlert, IconCheck, IconCopy, IconX } from "./Icons";

export type BadgeTone =
  | "neutral"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "purple"
  | "emerald"
  | "amber"
  | "rose"
  | "cyan"
  | "violet"
  | "zinc";

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral: "dm-badge-neutral",
  zinc: "dm-badge-neutral",
  success: "dm-badge-success",
  emerald: "dm-badge-success",
  warning: "dm-badge-warning",
  amber: "dm-badge-warning",
  danger: "dm-badge-danger",
  rose: "dm-badge-danger",
  info: "dm-badge-info",
  cyan: "dm-badge-info",
  purple: "dm-badge-purple",
  violet: "dm-badge-purple",
};

export function Badge({
  children,
  tone = "neutral",
  class: className = "",
}: {
  children: ComponentChildren;
  tone?: BadgeTone;
  class?: string;
}) {
  return (
    <span
      class={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono-tabular text-[10px] font-medium leading-tight ${TONE_STYLES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function CopyButton({
  text,
  label,
  copiedLabel,
  class: className = "",
}: {
  text: string;
  label?: string;
  copiedLabel?: string;
  class?: string;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleClick = async (e: MouseEvent) => {
    e.stopPropagation();
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => void handleClick(e)}
      class={`dm-btn px-2 py-1 text-[11px] ${className}`}
    >
      {copied ? (
        <IconCheck size={12} class="text-[var(--dm-success-dot)]" />
      ) : (
        <IconCopy size={12} class="dm-text-muted" />
      )}
      <span>{copied ? (copiedLabel ?? t("common.copied")) : (label ?? t("common.copy"))}</span>
    </button>
  );
}

export function ErrorBanner({
  title,
  message,
  onDismiss,
}: {
  title?: string;
  message: string;
  onDismiss?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div class="dm-callout-danger flex items-start justify-between gap-2 px-3 py-2 text-xs">
      <div class="flex items-start gap-2 min-w-0">
        <IconAlert size={14} class="mt-0.5 shrink-0" />
        <div class="min-w-0">
          <div class="font-medium">{title ?? t("common.operationFailed")}</div>
          <div class="mt-0.5 break-words font-mono-tabular text-[11px] opacity-90">{message}</div>
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          class="rounded p-0.5 opacity-70 transition hover:opacity-100"
          aria-label={t("common.dismiss")}
        >
          <IconX size={13} />
        </button>
      )}
    </div>
  );
}

export function TruncatedBanner({ envelope }: { envelope: McpTruncatedEnvelope }) {
  const { t } = useI18n();
  return (
    <div class="dm-callout-warning p-3 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-medium">
          {t("common.truncatedTitle", {
            returned: envelope.returnedBytes ?? 0,
            original: envelope.originalBytes ?? 0,
          })}
        </span>
        {envelope.nextCursor && <Badge tone="warning">cursor: {envelope.nextCursor}</Badge>}
      </div>
      {envelope.hint && <p class="mt-1 text-[11px] opacity-90">{envelope.hint}</p>}
      {envelope.preview && (
        <pre class="dm-code mt-2 max-h-56 overflow-auto p-2.5 font-mono-tabular text-[11px]">
          {envelope.preview}
        </pre>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ComponentChildren;
}) {
  return (
    <div class="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--dm-border-strong)] bg-[var(--dm-surface)] px-6 py-10 text-center">
      <p class="text-xs font-medium dm-text">{title}</p>
      {description && (
        <p class="mt-1 max-w-md font-mono-tabular text-[11px] leading-relaxed dm-text-muted">
          {description}
        </p>
      )}
      {action && <div class="mt-3">{action}</div>}
    </div>
  );
}
