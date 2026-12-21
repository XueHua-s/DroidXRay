import { useI18n } from "../i18n";
import type { ToastMessage } from "../transport";
import { IconAlert, IconCheck, IconX, IconZap } from "./Icons";

const TOAST_ACCENT: Record<ToastMessage["kind"], string> = {
  info: "text-[var(--dm-info-dot)]",
  success: "text-[var(--dm-success-dot)]",
  warning: "text-[var(--dm-warning-dot)]",
  error: "text-[var(--dm-danger-dot)]",
  mock: "text-[var(--dm-purple-dot)]",
};

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  const { t } = useI18n();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      class="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          class="pointer-events-auto dm-popover flex items-start justify-between gap-2.5 px-3.5 py-2.5 text-xs dm-text"
        >
          <div class="flex items-start gap-2 min-w-0">
            <span class={`mt-0.5 shrink-0 ${TOAST_ACCENT[toast.kind]}`}>
              {toast.kind === "mock" ? (
                <IconZap size={14} />
              ) : toast.kind === "success" ? (
                <IconCheck size={14} />
              ) : (
                <IconAlert size={14} />
              )}
            </span>
            <div class="min-w-0">
              <div class="font-medium leading-snug dm-text">{toast.title}</div>
              {toast.detail && (
                <div class="mt-0.5 truncate font-mono-tabular text-[11px] dm-text-secondary">
                  {toast.detail}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            class="dm-btn-ghost p-0.5"
            aria-label={t("toast.dismissNotification")}
          >
            <IconX size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
