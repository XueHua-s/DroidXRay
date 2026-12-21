import type { LocaleId, TranslationDictionary } from "../types";
import { en } from "./en";
import { zhCN } from "./zh-CN";

// Stage 2 (`ui-locales`) will replace the temporary `en` fallbacks below with
// dedicated `zh-TW`, `ja`, `ko`, `es`, `fr`, and `de` locale modules.
export const LOCALES: Record<LocaleId, TranslationDictionary> = {
  "zh-CN": zhCN,
  "zh-TW": en,
  en,
  ja: en,
  ko: en,
  es: en,
  fr: en,
  de: en,
};
