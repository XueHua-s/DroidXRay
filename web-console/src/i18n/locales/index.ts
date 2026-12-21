import type {
  InspectorLocaleTuple,
  LocaleId,
  ShellLocaleTuple,
  TranslationDictionary,
  TranslationKey,
} from "../types";
import { de as inspDe } from "./inspectors/de";
import { EN_INSPECTOR_ENTRIES } from "./inspectors/en";
import { es as inspEs } from "./inspectors/es";
import { fr as inspFr } from "./inspectors/fr";
import { ja as inspJa } from "./inspectors/ja";
import { ko as inspKo } from "./inspectors/ko";
import { zhCN as inspZhCN } from "./inspectors/zh-CN";
import { zhTW as inspZhTW } from "./inspectors/zh-TW";
import { de as shellDe } from "./shell/de";
import { EN_SHELL_ENTRIES } from "./shell/en";
import { es as shellEs } from "./shell/es";
import { fr as shellFr } from "./shell/fr";
import { ja as shellJa } from "./shell/ja";
import { ko as shellKo } from "./shell/ko";
import { zhCN as shellZhCN } from "./shell/zh-CN";
import { zhTW as shellZhTW } from "./shell/zh-TW";

/**
 * Assemble a complete locale dictionary from the two domain-split compact tuples.
 * Storing keys once in English and parallel tuples per language preserves gzip
 * density while hiding the internal split behind the single `useI18n().t()` API.
 */
function buildLocaleDictionary(
  shellValues: ShellLocaleTuple,
  inspectorValues: InspectorLocaleTuple,
): TranslationDictionary {
  const dict = {} as Record<TranslationKey, string>;
  for (let i = 0; i < EN_SHELL_ENTRIES.length; i++) {
    const entry = EN_SHELL_ENTRIES[i];
    if (entry) {
      dict[entry[0]] = shellValues[i] ?? entry[1];
    }
  }
  for (let i = 0; i < EN_INSPECTOR_ENTRIES.length; i++) {
    const entry = EN_INSPECTOR_ENTRIES[i];
    if (entry) {
      dict[entry[0]] = inspectorValues[i] ?? entry[1];
    }
  }
  return dict;
}

const enDict = {} as Record<TranslationKey, string>;
for (const [key, val] of EN_SHELL_ENTRIES) {
  enDict[key] = val;
}
for (const [key, val] of EN_INSPECTOR_ENTRIES) {
  enDict[key] = val;
}

export const LOCALES: Record<LocaleId, TranslationDictionary> = {
  "zh-CN": buildLocaleDictionary(shellZhCN, inspZhCN),
  "zh-TW": buildLocaleDictionary(shellZhTW, inspZhTW),
  en: enDict,
  ja: buildLocaleDictionary(shellJa, inspJa),
  ko: buildLocaleDictionary(shellKo, inspKo),
  es: buildLocaleDictionary(shellEs, inspEs),
  fr: buildLocaleDictionary(shellFr, inspFr),
  de: buildLocaleDictionary(shellDe, inspDe),
};
