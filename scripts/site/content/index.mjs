import { COMPARE_AGENTS as DE_CA } from "./de/compare-agents.mjs";
import { HOME as DE_HOME } from "./de/home.mjs";
import { PLATFORM_BENCH as DE_PB } from "./de/platform-bench.mjs";
import { COMPARE_AGENTS as EN_CA } from "./en/compare-agents.mjs";
import { HOME as EN_HOME } from "./en/home.mjs";
import { PLATFORM_BENCH as EN_PB } from "./en/platform-bench.mjs";
import { COMPARE_AGENTS as ES_CA } from "./es/compare-agents.mjs";
import { HOME as ES_HOME } from "./es/home.mjs";
import { PLATFORM_BENCH as ES_PB } from "./es/platform-bench.mjs";
import { COMPARE_AGENTS as FR_CA } from "./fr/compare-agents.mjs";
import { HOME as FR_HOME } from "./fr/home.mjs";
import { PLATFORM_BENCH as FR_PB } from "./fr/platform-bench.mjs";
import { COMPARE_AGENTS as JA_CA } from "./ja/compare-agents.mjs";
import { HOME as JA_HOME } from "./ja/home.mjs";
import { PLATFORM_BENCH as JA_PB } from "./ja/platform-bench.mjs";
import { COMPARE_AGENTS as KO_CA } from "./ko/compare-agents.mjs";
import { HOME as KO_HOME } from "./ko/home.mjs";
import { PLATFORM_BENCH as KO_PB } from "./ko/platform-bench.mjs";
import { COMPARE_AGENTS as ZH_CA } from "./zh-cn/compare-agents.mjs";
import { HOME as ZH_HOME } from "./zh-cn/home.mjs";
import { PLATFORM_BENCH as ZH_PB } from "./zh-cn/platform-bench.mjs";
import { COMPARE_AGENTS as ZH_TW_CA } from "./zh-tw/compare-agents.mjs";
import { HOME as ZH_TW_HOME } from "./zh-tw/home.mjs";
import { PLATFORM_BENCH as ZH_TW_PB } from "./zh-tw/platform-bench.mjs";

const merge = (home, compareAgents, platformBench) => ({
  ...home,
  ...compareAgents,
  ...platformBench,
});

export const CONTENT_BY_LOCALE = {
  en: merge(EN_HOME, EN_CA, EN_PB),
  "zh-CN": merge(ZH_HOME, ZH_CA, ZH_PB),
  "zh-TW": merge(ZH_TW_HOME, ZH_TW_CA, ZH_TW_PB),
  ja: merge(JA_HOME, JA_CA, JA_PB),
  ko: merge(KO_HOME, KO_CA, KO_PB),
  es: merge(ES_HOME, ES_CA, ES_PB),
  fr: merge(FR_HOME, FR_CA, FR_PB),
  de: merge(DE_HOME, DE_CA, DE_PB),
};
