import type { LocaleId, LocaleTuple, TranslationDictionary, TranslationKey } from "../types";
import { de } from "./de";
import { EN_ENTRIES } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { ja } from "./ja";
import { ko } from "./ko";
import { zhCN } from "./zh-CN";
import { zhTW } from "./zh-TW";

function fromLocaleTuple(values: LocaleTuple): TranslationDictionary {
  const dict = {} as Record<TranslationKey, string>;
  for (let i = 0; i < EN_ENTRIES.length; i++) {
    const entry = EN_ENTRIES[i];
    if (entry) {
      dict[entry[0]] = values[i] ?? entry[1];
    }
  }
  return dict;
}

const enDict = {} as Record<TranslationKey, string>;
for (const [key, val] of EN_ENTRIES) {
  enDict[key] = val;
}

export const LOCALES: Record<LocaleId, TranslationDictionary> = {
  "zh-CN": fromLocaleTuple(zhCN),
  "zh-TW": fromLocaleTuple(zhTW),
  en: enDict,
  ja: fromLocaleTuple(ja),
  ko: fromLocaleTuple(ko),
  es: fromLocaleTuple(es),
  fr: fromLocaleTuple(fr),
  de: fromLocaleTuple(de),
};
