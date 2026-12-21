import type { ComponentChildren } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { useI18n } from "../i18n";
import { copyTextToClipboard, type McpTruncatedEnvelope, tryPrettyJson } from "../transport";
import { IconAlert, IconCheck, IconCopy, IconX } from "./Icons";
import { JSON_HIGHLIGHT_MAX_LENGTH, JSON_TOKEN_CLASSES, tokenizeJson } from "./jsonHighlight";

const openModalStack: symbol[] = [];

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

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  maxWidth = "max-w-xl",
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  children: ComponentChildren;
}) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) {
      return;
    }
    const modalToken = Symbol("modal");
    openModalStack.push(modalToken);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openModalStack[openModalStack.length - 1] === modalToken) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const idx = openModalStack.lastIndexOf(modalToken);
      if (idx !== -1) {
        openModalStack.splice(idx, 1);
      }
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label={t("common.close")}
        onClick={onClose}
        class="fixed inset-0 bg-[var(--dm-backdrop)] backdrop-blur-[2px]"
      />
      <div
        class={`relative z-10 w-full ${maxWidth} max-h-[88vh] flex flex-col overflow-hidden rounded-xl border border-[var(--dm-border)] bg-[var(--dm-surface)] shadow-[var(--dm-shadow-lg)]`}
      >
        <div class="flex items-start justify-between gap-3 border-b border-[var(--dm-border)] px-5 py-3.5">
          <div>
            <h2 class="text-sm font-semibold dm-text">{title}</h2>
            {subtitle && <p class="mt-0.5 text-[11px] dm-text-secondary">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            class="dm-btn-ghost p-1"
            aria-label={t("common.close")}
          >
            <IconX size={15} />
          </button>
        </div>
        <div class="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  const { t } = useI18n();
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const target = danger ? cancelBtnRef.current : confirmBtnRef.current;
    target?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, danger, busy, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <button
        type="button"
        aria-label={t("common.close")}
        disabled={busy}
        onClick={() => {
          if (!busy) {
            onClose();
          }
        }}
        class="fixed inset-0 bg-[var(--dm-backdrop)] backdrop-blur-[2px]"
      />
      <div class="relative z-10 w-full max-w-sm overflow-hidden rounded-xl border border-[var(--dm-border)] bg-[var(--dm-surface)] shadow-[var(--dm-shadow-lg)]">
        <div class="flex items-start gap-3 p-5">
          {danger && (
            <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border dm-badge-danger">
              <IconAlert size={16} />
            </span>
          )}
          <div class="min-w-0 flex-1">
            <h2 id={titleId} class="text-sm font-semibold dm-text">
              {title}
            </h2>
            <p id={descId} class="mt-1.5 break-words text-xs leading-relaxed dm-text-secondary">
              {description}
            </p>
          </div>
        </div>
        <div class="flex items-center justify-end gap-2 border-t border-[var(--dm-border)] bg-[var(--dm-subtle)] px-5 py-3">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={onClose}
            class="dm-btn px-3 py-1.5 text-xs"
          >
            {cancelLabel ?? t("common.cancel")}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            class={`${danger ? "dm-btn-danger-solid" : "dm-btn-primary"} px-3.5 py-1.5 text-xs`}
          >
            {confirmLabel ?? (danger ? t("common.delete") : t("common.save"))}
          </button>
        </div>
      </div>
    </div>
  );
}

export function JsonCodeBlock({
  text,
  maxHeight = "max-h-96",
  fillHeight = false,
}: {
  text: string | null | undefined;
  maxHeight?: string;
  fillHeight?: boolean;
}) {
  const { t } = useI18n();
  const [rawMode, setRawMode] = useState(false);

  const { formatted, isJson } = useMemo(() => tryPrettyJson(text), [text]);
  const display = !text ? "" : isJson && !rawMode ? formatted : text;
  const tokens = useMemo(
    () => (isJson && display.length <= JSON_HIGHLIGHT_MAX_LENGTH ? tokenizeJson(display) : null),
    [isJson, display],
  );

  if (!text) {
    return <div class="font-mono-tabular text-[11px] dm-text-muted">{t("common.empty")}</div>;
  }

  const flexFill = fillHeight || maxHeight.includes("flex-1");

  return (
    <div class={`relative ${flexFill ? "flex min-h-0 flex-1 flex-col" : ""}`}>
      <div class="mb-1.5 flex shrink-0 items-center justify-between gap-2">
        <span class="font-mono-tabular text-[10px] uppercase tracking-wider dm-text-muted">
          {isJson ? (rawMode ? "JSON" : t("common.jsonPretty")) : t("common.rawText")}
        </span>
        <div class="flex items-center gap-1.5">
          {isJson && (
            <fieldset class="dm-segmented" aria-label="JSON view mode">
              <button
                type="button"
                aria-pressed={!rawMode}
                onClick={() => setRawMode(false)}
                class={`rounded-[4px] px-2 py-0.5 font-mono-tabular text-[10px] font-medium transition ${
                  !rawMode
                    ? "bg-[var(--dm-surface)] dm-text shadow-[var(--dm-shadow-sm)]"
                    : "dm-text-muted hover:text-[var(--dm-text)]"
                }`}
              >
                {t("jsonEditor.pretty")}
              </button>
              <button
                type="button"
                aria-pressed={rawMode}
                onClick={() => setRawMode(true)}
                class={`rounded-[4px] px-2 py-0.5 font-mono-tabular text-[10px] font-medium transition ${
                  rawMode
                    ? "bg-[var(--dm-surface)] dm-text shadow-[var(--dm-shadow-sm)]"
                    : "dm-text-muted hover:text-[var(--dm-text)]"
                }`}
              >
                {t("jsonEditor.raw")}
              </button>
            </fieldset>
          )}
          <CopyButton text={display} />
        </div>
      </div>
      <pre
        class={`dm-code ${flexFill ? "min-h-0 flex-1" : maxHeight} overflow-auto p-3 font-mono-tabular text-[11px] leading-relaxed whitespace-pre-wrap break-all`}
      >
        {tokens
          ? tokens.map((tok) =>
              tok.type === "whitespace" ? (
                tok.value
              ) : (
                <span key={tok.offset} class={JSON_TOKEN_CLASSES[tok.type]}>
                  {tok.value}
                </span>
              ),
            )
          : display}
      </pre>
    </div>
  );
}
