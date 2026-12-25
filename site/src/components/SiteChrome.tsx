import { type ChangeEvent, useEffect, useRef, useState } from "react";
import {
  LANG_SUGGESTIONS,
  type LangSuggestion,
  type LocaleId,
  REPO_URL,
  type SnippetKey,
  type UiStrings,
} from "../lib/site-data";
import { CodeBlock, StarIcon } from "./PagePrimitives";

export const OPEN_INSTALL_EVENT = "droidxray:open-install";

export function persistDroidXRayLocale(localeId: string): void {
  try {
    if (localeId) {
      window.localStorage.setItem("droidxray.locale", localeId);
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export function openQuickInstallDialog(): void {
  window.dispatchEvent(new CustomEvent(OPEN_INSTALL_EVENT));
}

function detectBrowserLocale(): Exclude<LocaleId, "en"> | null {
  const list = navigator.languages?.length ? navigator.languages : [navigator.language || ""];
  for (const raw of list) {
    const tag = String(raw || "").toLowerCase();
    if (!tag) continue;
    if (tag.startsWith("en")) return null;
    if (
      tag.startsWith("zh-tw") ||
      tag.startsWith("zh-hk") ||
      tag.startsWith("zh-mo") ||
      tag.startsWith("zh-hant")
    ) {
      return "zh-TW";
    }
    if (tag.startsWith("zh")) return "zh-CN";
    if (tag.startsWith("ja")) return "ja";
    if (tag.startsWith("ko")) return "ko";
    if (tag.startsWith("es")) return "es";
    if (tag.startsWith("fr")) return "fr";
    if (tag.startsWith("de")) return "de";
  }
  return null;
}

export function RootLocaleBanner() {
  const [match, setMatch] = useState<{
    localeId: Exclude<LocaleId, "en">;
    info: LangSuggestion;
  } | null>(null);

  useEffect(() => {
    let dismissed = "";
    try {
      dismissed = window.sessionStorage.getItem("droidxray.langBannerDismissed") || "";
    } catch {
      dismissed = "";
    }
    if (dismissed) return;
    const detected = detectBrowserLocale();
    if (!detected) return;
    setMatch({ localeId: detected, info: LANG_SUGGESTIONS[detected] });
  }, []);

  if (!match) {
    return <div id="lang-banner" className="lang-banner" hidden />;
  }

  const handleDismiss = () => {
    setMatch(null);
    try {
      window.sessionStorage.setItem("droidxray.langBannerDismissed", "1");
    } catch {
      // Ignore storage errors.
    }
  };

  return (
    <div id="lang-banner" className="lang-banner">
      <div className="lang-banner-inner">
        <span data-banner-msg="">{match.info.msg}</span>
        <div className="lang-banner-actions">
          <a
            className="btn btn-primary"
            href={match.info.href}
            data-locale={match.localeId}
            data-banner-go=""
            onClick={() => persistDroidXRayLocale(match.localeId)}
          >
            {match.info.cta}
          </a>
          <button type="button" className="btn" data-banner-close="" onClick={handleDismiss}>
            {match.info.dismiss}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface LocaleRouteOption {
  id: LocaleId;
  nativeLabel: string;
  href: string;
}

interface HeaderControlsProps {
  localeId: LocaleId;
  currentRoute: string;
  options: readonly LocaleRouteOption[];
  languageLabel: string;
  starCta: string;
}

export function HeaderControls({
  localeId,
  currentRoute,
  options,
  languageLabel,
  starCta,
}: HeaderControlsProps) {
  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[data-locale],a[href^='/demo/']");
      if (link) {
        persistDroidXRayLocale(link.getAttribute("data-locale") || localeId);
      }
      if (target.closest("[data-open-install]")) {
        openQuickInstallDialog();
      }
    };
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, [localeId]);

  const handleSelectChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextHref = event.target.value;
    const selected = options.find((opt) => opt.href === nextHref);
    persistDroidXRayLocale(selected?.id || localeId);
    if (nextHref) {
      window.location.href = nextHref;
    }
  };

  return (
    <>
      <select
        className="lang-select"
        aria-label={languageLabel}
        value={currentRoute}
        onChange={handleSelectChange}
      >
        {options.map((opt) => (
          <option key={opt.id} value={opt.href} data-locale={opt.id}>
            {opt.nativeLabel}
          </option>
        ))}
      </select>
      <a className="btn btn-star" href={REPO_URL} rel="noopener noreferrer">
        <StarIcon />
        <span>{starCta}</span>
      </a>
    </>
  );
}

const MODAL_SNIPPET_KEYS: readonly SnippetKey[] = [
  "gradleTwoLines",
  "mcpQuick",
  "skillInstall",
  "browser",
];

interface QuickInstallDialogProps {
  ui: Pick<
    UiStrings,
    "modalTitle" | "modalSub" | "modalSteps" | "closeLabel" | "copyLabel" | "copiedLabel"
  >;
}

export function QuickInstallDialog({ ui }: QuickInstallDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    const handleOpen = () => {
      if (!dlg.open) {
        dlg.showModal();
      }
    };
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target === dlg) {
        dlg.close();
      }
    };

    window.addEventListener(OPEN_INSTALL_EVENT, handleOpen);
    dlg.addEventListener("click", handleBackdropClick);
    return () => {
      window.removeEventListener(OPEN_INSTALL_EVENT, handleOpen);
      dlg.removeEventListener("click", handleBackdropClick);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      id="quick-install-dialog"
      className="install-dialog"
      aria-labelledby="install-dialog-title"
    >
      <div className="dialog-head">
        <h2 id="install-dialog-title">{ui.modalTitle}</h2>
        <button
          type="button"
          className="btn"
          data-close-install=""
          onClick={() => dialogRef.current?.close()}
        >
          {ui.closeLabel}
        </button>
      </div>
      <p>{ui.modalSub}</p>
      {ui.modalSteps.map((label, idx) => (
        <div key={label}>
          <h3>{label}</h3>
          <CodeBlock
            snippetKey={MODAL_SNIPPET_KEYS[idx]}
            copyLabel={ui.copyLabel}
            copiedLabel={ui.copiedLabel}
          />
        </div>
      ))}
    </dialog>
  );
}
