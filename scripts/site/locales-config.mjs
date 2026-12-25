export const ORIGIN = "https://droidxray.pages.dev";
export const REPO_URL = "https://github.com/XueHua-s/DroidXRay";
export const MAVEN_URL = "https://central.sonatype.com/artifact/io.github.xuehua-s/droidxray";
export const NPM_URL = "https://www.npmjs.com/package/droidxray-mcp-bridge";
export const LICENSE_URL = "https://www.apache.org/licenses/LICENSE-2.0";
export const VERSION = "0.1.2";
export const OG_IMAGE_URL = `${ORIGIN}/assets/og-card.png`;
export const OG_IMAGE_WIDTH = 1280;
export const OG_IMAGE_HEIGHT = 640;

export const LOCALES = [
  {
    id: "en",
    nativeLabel: "English",
    shortLabel: "EN",
    prefix: "/",
    htmlLang: "en",
    hreflangs: ["en", "x-default"],
    ogLocale: "en_US",
  },
  {
    id: "zh-CN",
    nativeLabel: "简体中文",
    shortLabel: "简中",
    prefix: "/zh/",
    htmlLang: "zh-CN",
    hreflangs: ["zh-CN", "zh-Hans"],
    ogLocale: "zh_CN",
  },
  {
    id: "zh-TW",
    nativeLabel: "繁體中文",
    shortLabel: "繁中",
    prefix: "/zh-tw/",
    htmlLang: "zh-TW",
    hreflangs: ["zh-TW", "zh-Hant"],
    ogLocale: "zh_TW",
  },
  {
    id: "ja",
    nativeLabel: "日本語",
    shortLabel: "日本語",
    prefix: "/ja/",
    htmlLang: "ja",
    hreflangs: ["ja"],
    ogLocale: "ja_JP",
  },
  {
    id: "ko",
    nativeLabel: "한국어",
    shortLabel: "한국어",
    prefix: "/ko/",
    htmlLang: "ko",
    hreflangs: ["ko"],
    ogLocale: "ko_KR",
  },
  {
    id: "es",
    nativeLabel: "Español",
    shortLabel: "ES",
    prefix: "/es/",
    htmlLang: "es",
    hreflangs: ["es"],
    ogLocale: "es_ES",
  },
  {
    id: "fr",
    nativeLabel: "Français",
    shortLabel: "FR",
    prefix: "/fr/",
    htmlLang: "fr",
    hreflangs: ["fr"],
    ogLocale: "fr_FR",
  },
  {
    id: "de",
    nativeLabel: "Deutsch",
    shortLabel: "DE",
    prefix: "/de/",
    htmlLang: "de",
    hreflangs: ["de"],
    ogLocale: "de_DE",
  },
];

export const PAGE_KINDS = ["overview", "alternatives", "ai-agents", "cross-platform", "benchmarks"];

export const PAGE_PATHS = {
  overview: "",
  alternatives: "alternatives/",
  "ai-agents": "guides/ai-agents/",
  "cross-platform": "guides/cross-platform/",
  benchmarks: "benchmarks/",
};

export function findLocale(localeOrId) {
  if (typeof localeOrId === "string") {
    const found = LOCALES.find((item) => item.id === localeOrId);
    if (!found) {
      throw new Error(`Unknown locale id: ${localeOrId}`);
    }
    return found;
  }
  return localeOrId;
}

export function routePath(localeOrId, pageKind) {
  const locale = findLocale(localeOrId);
  const suffix = PAGE_PATHS[pageKind];
  if (suffix === undefined) {
    throw new Error(`Unknown page kind: ${pageKind}`);
  }
  return `${locale.prefix}${suffix}`;
}

export function absoluteUrl(localeOrId, pageKind) {
  return `${ORIGIN}${routePath(localeOrId, pageKind)}`;
}

export function demoHref(localeOrId, hash = "") {
  const locale = findLocale(localeOrId);
  const suffix = hash ? `#${hash}` : "";
  return `/demo/?lang=${locale.id}${suffix}`;
}
