import type { ToastMessage } from "../transport";
import { IconAlert, IconCheck, IconX, IconZap } from "./Icons";

const TOAST_STYLE: Record<ToastMessage["kind"], string> = {
  info: "border-cyan-500/35 bg-[#101826] text-cyan-100",
  success: "border-emerald-500/35 bg-[#0e1b18] text-emerald-100",
  warning: "border-amber-500/35 bg-[#1d180e] text-amber-100",
  error: "border-rose-500/40 bg-[#1f1116] text-rose-100",
  mock: "border-violet-500/50 bg-[#191229] text-violet-100",
};

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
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
          class={`pointer-events-auto flex items-start justify-between gap-2 rounded-md border px-3 py-2.5 text-xs shadow-xl ${TOAST_STYLE[toast.kind]}`}
        >
          <div class="flex items-start gap-2 min-w-0">
            {toast.kind === "mock" ? (
              <IconZap size={14} class="mt-0.5 text-violet-300" />
            ) : toast.kind === "success" ? (
              <IconCheck size={14} class="mt-0.5 text-emerald-400" />
            ) : (
              <IconAlert size={14} class="mt-0.5 text-amber-300" />
            )}
            <div class="min-w-0">
              <div class="font-semibold leading-tight">{toast.title}</div>
              {toast.detail && (
                <div class="mt-0.5 truncate font-mono-tabular text-[11px] opacity-85">
                  {toast.detail}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            class="rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <IconX size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
