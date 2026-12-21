import type { ComponentChildren } from "preact";
import { useEffect, useId, useRef } from "preact/hooks";
import { useI18n } from "../i18n";
import { IconAlert, IconX } from "./Icons";

/**
 * Global LIFO stack of active overlay instances (`Modal` and `ConfirmModal`).
 *
 * Invariant: When dialogs nest (e.g., `JsonEditor`'s expanded `<Modal>` opened inside
 * `KvEntryModal` or `SqliteCellModal`, or a `ConfirmModal` layered over a form),
 * pressing `Escape` MUST address only the topmost overlay. If that topmost overlay is
 * `busy`, it stays at the top of the stack and absorbs `Escape` so underlying modals
 * cannot dismiss out from under an in-flight destructive action.
 */
const activeModalStack: symbol[] = [];

function useModalEscapeStack(open: boolean, canClose: boolean, onClose: () => void): void {
  const latestRef = useRef({ canClose, onClose });
  latestRef.current = { canClose, onClose };

  // Depend ONLY on `open` so parent re-renders passing fresh `onClose` closures never
  // pop and re-push an ancestor modal onto the top of `activeModalStack`.
  useEffect(() => {
    if (!open) {
      return;
    }
    const modalToken = Symbol("modal");
    activeModalStack.push(modalToken);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activeModalStack[activeModalStack.length - 1] === modalToken) {
        e.preventDefault();
        e.stopPropagation();
        if (latestRef.current.canClose) {
          latestRef.current.onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const idx = activeModalStack.lastIndexOf(modalToken);
      if (idx !== -1) {
        activeModalStack.splice(idx, 1);
      }
    };
  }, [open]);
}

/**
 * Accessible overlay dialog (`role="dialog"`) participating in the shared LIFO
 * `Escape` dismissal stack.
 */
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
  useModalEscapeStack(open, true, onClose);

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

/**
 * Accessible confirmation overlay (`role="alertdialog"`) sharing the LIFO `Escape`
 * stack with `Modal`. Defaults initial focus to Cancel when `danger` is true so an
 * accidental `Enter` press never triggers destructive data loss.
 */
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

  useModalEscapeStack(open, !busy, onClose);

  useEffect(() => {
    if (!open) {
      return;
    }
    const target = danger ? cancelBtnRef.current : confirmBtnRef.current;
    target?.focus();
  }, [open, danger]);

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
