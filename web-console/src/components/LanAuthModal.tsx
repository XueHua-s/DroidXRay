import { useEffect, useState } from "preact/hooks";
import { useI18n } from "../i18n";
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
  const { t } = useI18n();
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
      title={t("lanAuth.title")}
      subtitle={t("lanAuth.subtitle")}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} class="space-y-4">
        {reason && <div class="dm-callout-danger px-3 py-2 text-xs">{reason}</div>}

        <div>
          <label for="lan-bearer-input" class="block text-xs font-medium dm-text">
            {t("lanAuth.tokenLabel")}
          </label>
          <div class="relative mt-1.5">
            <IconLock size={14} class="absolute left-2.5 top-2.5 dm-text-muted" />
            <input
              id="lan-bearer-input"
              type="password"
              value={draft}
              onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value)}
              placeholder={t("lanAuth.tokenPlaceholder")}
              class="dm-input w-full py-2 pl-8 pr-3 font-mono-tabular text-xs"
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
              class="dm-btn-danger px-3 py-1.5 text-xs"
            >
              {t("lanAuth.clearToken")}
            </button>
          ) : (
            <span class="text-[11px] dm-text-muted">{t("lanAuth.loopbackHint")}</span>
          )}

          <div class="flex items-center gap-2">
            <button type="button" onClick={onClose} class="dm-btn px-3 py-1.5 text-xs">
              {t("common.cancel")}
            </button>
            <button type="submit" class="dm-btn-primary px-3.5 py-1.5 text-xs">
              {t("lanAuth.submit")}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
