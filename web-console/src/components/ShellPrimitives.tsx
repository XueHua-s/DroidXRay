import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { copyTextToClipboard, type McpTruncatedEnvelope, tryPrettyJson } from "../transport";
import { IconAlert, IconCheck, IconCopy, IconX } from "./Icons";

export type BadgeTone = "emerald" | "amber" | "rose" | "cyan" | "violet" | "zinc";

const TONE_STYLES: Record<BadgeTone, string> = {
  emerald: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
  amber: "border-amber-500/35 bg-amber-500/10 text-amber-300",
  rose: "border-rose-500/35 bg-rose-500/10 text-rose-300",
  cyan: "border-cyan-500/35 bg-cyan-500/10 text-cyan-300",
  violet: "border-violet-500/35 bg-violet-500/10 text-violet-300",
  zinc: "border-[#2a3444] bg-[#161c26] text-zinc-300",
};

export function Badge({
  children,
  tone = "zinc",
  class: className = "",
}: {
  children: ComponentChildren;
  tone?: BadgeTone;
  class?: string;
}) {
  return (
    <span
      class={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium leading-tight ${TONE_STYLES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function CopyButton({
  text,
  label = "Copy",
  copiedLabel = "Copied",
  class: className = "",
}: {
  text: string;
  label?: string;
  copiedLabel?: string;
  class?: string;
}) {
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
      class={`inline-flex items-center gap-1 rounded border border-[#2a3444] bg-[#151b26] px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${className}`}
    >
      {copied ? (
        <IconCheck size={12} class="text-emerald-400" />
      ) : (
        <IconCopy size={12} class="text-zinc-400" />
      )}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}

export function ErrorBanner({
  title = "Operation failed",
  message,
  onDismiss,
}: {
  title?: string;
  message: string;
  onDismiss?: () => void;
}) {
  return (
    <div class="flex items-start justify-between gap-2 rounded border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
      <div class="flex items-start gap-2 min-w-0">
        <IconAlert size={14} class="mt-0.5 text-rose-400" />
        <div class="min-w-0">
          <div class="font-medium text-rose-200">{title}</div>
          <div class="mt-0.5 break-words font-mono-tabular text-[11px] text-rose-300/90">
            {message}
          </div>
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          class="rounded p-0.5 text-rose-300 hover:bg-rose-500/20"
          aria-label="Dismiss error"
        >
          <IconX size={13} />
        </button>
      )}
    </div>
  );
}

export function TruncatedBanner({ envelope }: { envelope: McpTruncatedEnvelope }) {
  return (
    <div class="rounded border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
      <div class="flex items-center justify-between gap-2">
        <span class="font-medium">
          MCP Output Guard truncated payload ({envelope.returnedBytes ?? 0} /{" "}
          {envelope.originalBytes ?? 0} B)
        </span>
        {envelope.nextCursor && <Badge tone="amber">cursor: {envelope.nextCursor}</Badge>}
      </div>
      {envelope.hint && <p class="mt-1 text-[11px] text-amber-300/90">{envelope.hint}</p>}
      {envelope.preview && (
        <pre class="mt-2 max-h-56 overflow-auto rounded border border-amber-500/20 bg-[#0a0c10] p-2 font-mono-tabular text-[11px] text-zinc-300">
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
    <div class="flex flex-col items-center justify-center rounded border border-dashed border-[#242e3d] bg-[#0d1117]/60 px-6 py-10 text-center">
      <p class="text-xs font-medium text-zinc-300">{title}</p>
      {description && (
        <p class="mt-1 max-w-md font-mono-tabular text-[11px] text-zinc-500">{description}</p>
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
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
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
        aria-label="Close modal backdrop"
        onClick={onClose}
        class="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
      />
      <div
        class={`relative z-10 w-full ${maxWidth} max-h-[88vh] flex flex-col overflow-hidden rounded-lg border border-[#2a3444] bg-[#0f131a] shadow-2xl`}
      >
        <div class="flex items-start justify-between gap-3 border-b border-[#1e2633] px-4 py-3">
          <div>
            <h2 class="text-sm font-semibold text-zinc-100">{title}</h2>
            {subtitle && <p class="mt-0.5 text-[11px] text-zinc-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            class="rounded p-1 text-zinc-400 transition hover:bg-[#1a2230] hover:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            aria-label="Close modal"
          >
            <IconX size={15} />
          </button>
        </div>
        <div class="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function JsonCodeBlock({
  text,
  maxHeight = "max-h-96",
}: {
  text: string | null | undefined;
  maxHeight?: string;
}) {
  if (!text) {
    return <div class="font-mono-tabular text-[11px] text-zinc-500">(empty)</div>;
  }
  const { formatted, isJson } = tryPrettyJson(text);
  return (
    <div class="relative">
      <div class="mb-1.5 flex items-center justify-between">
        <span class="font-mono-tabular text-[10px] uppercase tracking-wider text-zinc-500">
          {isJson ? "JSON (pretty)" : "Raw text"}
        </span>
        <CopyButton text={formatted} label="Copy" />
      </div>
      <pre
        class={`${maxHeight} overflow-auto rounded border border-[#1e2633] bg-[#0a0c10] p-3 font-mono-tabular text-[11px] leading-relaxed text-zinc-200 whitespace-pre-wrap break-all`}
      >
        {formatted}
      </pre>
    </div>
  );
}
