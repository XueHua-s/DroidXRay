import type { EN_INSPECTOR_ENTRIES } from "./locales/inspectors/en";
import type { EN_SHELL_ENTRIES } from "./locales/shell/en";

export type LocaleId = "zh-CN" | "zh-TW" | "en" | "ja" | "ko" | "es" | "fr" | "de";

export interface LocaleOption {
  id: LocaleId;
  nativeLabel: string;
  shortLabel: string;
}

export const LOCALE_OPTIONS: readonly LocaleOption[] = [
  { id: "zh-CN", nativeLabel: "简体中文", shortLabel: "简中" },
  { id: "zh-TW", nativeLabel: "繁體中文", shortLabel: "繁中" },
  { id: "en", nativeLabel: "English", shortLabel: "EN" },
  { id: "ja", nativeLabel: "日本語", shortLabel: "日本語" },
  { id: "ko", nativeLabel: "한국어", shortLabel: "한국어" },
  { id: "es", nativeLabel: "Español", shortLabel: "ES" },
  { id: "fr", nativeLabel: "Français", shortLabel: "FR" },
  { id: "de", nativeLabel: "Deutsch", shortLabel: "DE" },
] as const;

type MapTuple<T extends readonly unknown[], V> = { readonly [K in keyof T]: V };

export type ShellTranslationKey = (typeof EN_SHELL_ENTRIES)[number][0];
export type InspectorTranslationKey = (typeof EN_INSPECTOR_ENTRIES)[number][0];
export type TranslationKey = ShellTranslationKey | InspectorTranslationKey;
export type TranslationDictionary = Record<TranslationKey, string>;
export type ShellLocaleTuple = MapTuple<typeof EN_SHELL_ENTRIES, string>;
export type InspectorLocaleTuple = MapTuple<typeof EN_INSPECTOR_ENTRIES, string>;
export type TranslationParams = Record<string, string | number>;
