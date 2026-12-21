import { type ComponentChildren, createContext } from "preact";
import { useCallback, useContext, useEffect, useMemo, useState } from "preact/hooks";
import { LOCALES } from "./locales";
import {
  LOCALE_OPTIONS,
  type LocaleId,
  type LocaleOption,
  type TranslationKey,
  type TranslationParams,
} from "./types";

export {
  LOCALE_OPTIONS,
  type LocaleId,
  type LocaleOption,
  type TranslationDictionary,
  type TranslationKey,
  type TranslationParams,
} from "./types";

const STORAGE_KEY = "droidxray.locale";
const SUPPORTED_IDS = new Set<string>(LOCALE_OPTIONS.map((o) => o.id));

interface I18nContextValue {
  locale: LocaleId;
  setLocale: (locale: LocaleId) => void;
  t: (key: TranslationKey, params?: TranslationParams) => string;
  locales: readonly LocaleOption[];
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const val = params[name];
    return val === undefined ? match : String(val);
  });
}

function matchBrowserLocale(rawTag: string | undefined): LocaleId | null {
  if (!rawTag) {
    return null;
  }
  const normalized = rawTag.trim().toLowerCase();
  if (normalized.startsWith("zh")) {
    if (
      normalized.includes("tw") ||
      normalized.includes("hk") ||
      normalized.includes("mo") ||
      normalized.includes("hant")
    ) {
      return "zh-TW";
    }
    return "zh-CN";
  }
  if (normalized.startsWith("ja")) return "ja";
  if (normalized.startsWith("ko")) return "ko";
  if (normalized.startsWith("es")) return "es";
  if (normalized.startsWith("fr")) return "fr";
  if (normalized.startsWith("de")) return "de";
  if (normalized.startsWith("en")) return "en";
  return null;
}

function detectInitialLocale(): LocaleId {
  if (typeof window === "undefined") {
    return "en";
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && SUPPORTED_IDS.has(stored)) {
      return stored as LocaleId;
    }
  } catch {
    // Ignore storage access failures.
  }

  const candidates =
    typeof navigator !== "undefined" ? [...(navigator.languages ?? []), navigator.language] : [];
  for (const tag of candidates) {
    const matched = matchBrowserLocale(tag);
    if (matched) {
      return matched;
    }
  }
  return "en";
}

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  setLocale: () => {},
  t: (key, params) => interpolate(LOCALES.en[key] ?? key, params),
  locales: LOCALE_OPTIONS,
});

export function I18nProvider({ children }: { children: ComponentChildren }) {
  const [locale, setLocaleState] = useState<LocaleId>(() => detectInitialLocale());

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: LocaleId) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore persistence errors.
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams): string => {
      const dict = LOCALES[locale] ?? LOCALES.en;
      const template = dict[key] ?? LOCALES.en[key] ?? key;
      return interpolate(template, params);
    },
    [locale],
  );

  const value = useMemo(
    () => ({ locale, setLocale, t, locales: LOCALE_OPTIONS }),
    [locale, setLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
