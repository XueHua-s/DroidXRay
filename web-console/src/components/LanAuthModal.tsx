import { useEffect, useState } from "preact/hooks";
import { IconLock } from "./Icons";
import { Modal } from "./ShellPrimitives";

export function LanAuthModal({
  open,
  currentToken,
  reason,
  onApply,
  onClear,
  onClose,
}: {
  open: boolean;
  currentToken: string;
  reason?: string | null;
  onApply: (token: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(currentToken);

  useEffect(() => {
    if (open) {
      setDraft(currentToken);
    }
  }, [open, currentToken]);

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    onApply(draft.trim());
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="LAN Bearer Token Pairing"
      subtitle="Stored in sessionStorage only. Sent via Authorization: Bearer on RPC, SSE, and File transfers."
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} class="space-y-3.5">
        {reason && (
          <div class="rounded border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {reason}
          </div>
        )}

        <div>
          <label for="lan-bearer-input" class="block text-xs font-medium text-zinc-300">
            Pairing Token (from Android Logcat banner)
          </label>
          <div class="relative mt-1.5">
            <IconLock size={14} class="absolute left-2.5 top-2.5 text-zinc-500" />
            <input
              id="lan-bearer-input"
              type="password"
              value={draft}
              onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value)}
              placeholder="Paste token e.g. A7K9-3M2P..."
              class="w-full rounded border border-[#2a3444] bg-[#0a0c10] py-2 pl-8 pr-3 font-mono-tabular text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-1">
          {currentToken ? (
            <button
              type="button"
              onClick={() => {
                setDraft("");
                onClear();
              }}
              class="rounded border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              Clear Token
            </button>
          ) : (
            <span class="text-[11px] text-zinc-500">Loopback (adb forward) needs no token.</span>
          )}

          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              class="rounded border border-[#2a3444] bg-[#151b26] px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              class="rounded border border-emerald-500/45 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
            >
              Pair &amp; Reconnect
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
