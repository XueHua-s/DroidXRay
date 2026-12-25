import { CONTENT_BY_LOCALE as RAW_CONTENT_BY_LOCALE } from "../../../scripts/site/content/index.mjs";
import {
  MAVEN_URL,
  NPM_URL,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_URL,
  OG_IMAGE_WIDTH,
  ORIGIN,
  LOCALES as RAW_LOCALES,
  PAGE_KINDS as RAW_PAGE_KINDS,
  REPO_URL,
  absoluteUrl as rawAbsoluteUrl,
  demoHref as rawDemoHref,
  findLocale as rawFindLocale,
  routePath as rawRoutePath,
  VERSION,
} from "../../../scripts/site/locales-config.mjs";
import { buildPageSchemas as rawBuildPageSchemas } from "../../../scripts/site/schema.mjs";
import {
  LANG_SUGGESTIONS as RAW_LANG_SUGGESTIONS,
  SNIPPETS as RAW_SNIPPETS,
} from "../../../scripts/site/shared-snippets.mjs";

export {
  MAVEN_URL,
  NPM_URL,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_URL,
  OG_IMAGE_WIDTH,
  ORIGIN,
  REPO_URL,
  VERSION,
};

export type LocaleId = "en" | "zh-CN" | "zh-TW" | "ja" | "ko" | "es" | "fr" | "de";
export type PageKind = "overview" | "alternatives" | "ai-agents" | "cross-platform" | "benchmarks";
export type SnippetKey = keyof typeof RAW_SNIPPETS;

export interface LocaleDef {
  id: LocaleId;
  nativeLabel: string;
  shortLabel: string;
  prefix: string;
  htmlLang: string;
  hreflangs: readonly string[];
  ogLocale: string;
}

export interface UiStrings {
  siteDesc: string;
  appAltName: string;
  appSubCategory: string;
  browserReq: string;
  llmsFullTitle: string;
  primaryNavLabel: string;
  breadcrumbLabel: string;
  languageLabel: string;
  languagesFooterLabel: string;
  nav: {
    overview: string;
    liveDemo: string;
    alternatives: string;
    aiAgents: string;
    crossPlatform: string;
    benchmarks: string;
  };
  starCta: string;
  tryDemoCta: string;
  quickInstallCta: string;
  copyLabel: string;
  copiedLabel: string;
  closeLabel: string;
  modalTitle: string;
  modalSub: string;
  modalSteps: readonly string[];
  footerMeta: string;
  datasetName: string;
  datasetDesc: string;
  helpLabels: readonly string[];
}

export interface ScenarioItem {
  id: string;
  label: string;
  hint: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface StatItem {
  value: string;
  label: string;
}

export interface QuickStep {
  title: string;
  body: string;
  snippetKey: SnippetKey;
}

export interface CardItem {
  title: string;
  body: string;
}

export interface GuideCardItem {
  kind: PageKind;
  title: string;
  body: string;
}

export interface DecisionCard {
  title: string;
  items: readonly string[];
}

export interface SetupBlock {
  title: string;
  snippetKey: SnippetKey;
}

export interface PlaybookItem {
  title: string;
  meta: string;
  steps: readonly string[];
}

export interface HowToStep {
  name: string;
  text: string;
  hash: string;
}

export interface BasePageMeta {
  title: string;
  description: string;
  ogImageAlt: string;
  h1: string;
  lead: string;
  breadcrumb?: string;
  aboutTopics?: readonly string[];
}

export interface OverviewPageData extends BasePageMeta {
  keywords: string;
  featureList: readonly string[];
  eyebrow: string;
  bookmarkMicro: string;
  stats: readonly StatItem[];
  demoAlt: string;
  demoCaption: string;
  goalsHeading: string;
  goalsLead: string;
  goalsCols: readonly string[];
  goalsRows: readonly (readonly string[])[];
  quickHeading: string;
  quickLead: string;
  quickSteps: readonly QuickStep[];
  capHeading: string;
  capLead: string;
  capCols: readonly string[];
  capRows: readonly (readonly string[])[];
  cmpHeading: string;
  cmpLead: string;
  cmpCols: readonly string[];
  cmpRows: readonly (readonly string[])[];
  cmpLinkText: string;
  safetyHeading: string;
  safetyCards: readonly CardItem[];
  guidesHeading: string;
  guidesCards: readonly GuideCardItem[];
  machineCallout: string;
  faqHeading: string;
  faq: readonly FaqItem[];
}

export interface AlternativesPageData extends BasePageMeta {
  breadcrumb: string;
  aboutTopics: readonly string[];
  matrixHeading: string;
  matrixCols: readonly string[];
  matrixRows: readonly (readonly string[])[];
  decisionHeading: string;
  decisionCards: readonly DecisionCard[];
  faqHeading: string;
  faq: readonly FaqItem[];
  ctaCallout: string;
}

export interface AiAgentsPageData extends BasePageMeta {
  breadcrumb: string;
  aboutTopics: readonly string[];
  howToName: string;
  howToSteps: readonly HowToStep[];
  setupHeading: string;
  setupBlocks: readonly SetupBlock[];
  skillHeading: string;
  skillLead: string;
  skillCallout: string;
  playbooksHeading: string;
  playbooks: readonly PlaybookItem[];
  ctaCallout: string;
}

export interface CrossPlatformPageData extends BasePageMeta {
  breadcrumb: string;
  aboutTopics: readonly string[];
  howToName: string;
  howToSteps: readonly HowToStep[];
  matrixHeading: string;
  matrixCols: readonly string[];
  matrixRows: readonly (readonly string[])[];
  rnHeading: string;
  rnLead: string;
  rnHookLead: string;
  rnNotes: readonly string[];
  flutterHeading: string;
  flutterLead: string;
  flutterBridgeLead: string;
  kmpHeading: string;
  kmpLead: string;
  capHeading: string;
  capLead: string;
  connectHeading: string;
}

export interface BenchmarksPageData extends BasePageMeta {
  breadcrumb: string;
  aboutTopics: readonly string[];
  measuredHeading: string;
  measuredCols: readonly string[];
  measuredRows: readonly (readonly string[])[];
  ciHeading: string;
  ciLead: string;
  ciCols: readonly string[];
  ciRows: readonly (readonly string[])[];
  sloHeading: string;
  sloLead: string;
  sloCols: readonly string[];
  sloRows: readonly (readonly string[])[];
  reproHeading: string;
  reproLead: string;
}

export interface LocaleContent {
  ui: UiStrings;
  scenarios: readonly ScenarioItem[];
  overview: OverviewPageData;
  alternatives: AlternativesPageData;
  aiAgents: AiAgentsPageData;
  crossPlatform: CrossPlatformPageData;
  benchmarks: BenchmarksPageData;
}

export interface SnippetItem {
  lang: string;
  code: string;
}

export interface LangSuggestion {
  href: string;
  msg: string;
  cta: string;
  dismiss: string;
}

export const LOCALES = RAW_LOCALES as readonly LocaleDef[];
export const PAGE_KINDS = RAW_PAGE_KINDS as readonly PageKind[];
export const CONTENT_BY_LOCALE = RAW_CONTENT_BY_LOCALE as Record<LocaleId, LocaleContent>;
export const SNIPPETS = RAW_SNIPPETS as Record<SnippetKey, SnippetItem>;
export const LANG_SUGGESTIONS = RAW_LANG_SUGGESTIONS as Record<
  Exclude<LocaleId, "en">,
  LangSuggestion
>;

export function findLocale(localeOrId: LocaleId | LocaleDef): LocaleDef {
  return rawFindLocale(localeOrId) as LocaleDef;
}

export function routePath(localeOrId: LocaleId | LocaleDef, pageKind: PageKind): string {
  return rawRoutePath(localeOrId, pageKind);
}

export function absoluteUrl(localeOrId: LocaleId | LocaleDef, pageKind: PageKind): string {
  return rawAbsoluteUrl(localeOrId, pageKind);
}

export function demoHref(localeOrId: LocaleId | LocaleDef, hash = ""): string {
  return rawDemoHref(localeOrId, hash);
}

const PAGE_PROP_BY_KIND = {
  overview: "overview",
  alternatives: "alternatives",
  "ai-agents": "aiAgents",
  "cross-platform": "crossPlatform",
  benchmarks: "benchmarks",
} as const;

export function getPageMeta(locale: LocaleDef, pageKind: PageKind) {
  const content = CONTENT_BY_LOCALE[locale.id];
  const { ui } = content;
  const page = content[PAGE_PROP_BY_KIND[pageKind]];
  const url = absoluteUrl(locale, pageKind);
  const schemas = rawBuildPageSchemas({ locale, pageKind, url, page, ui }) as Record<
    string,
    unknown
  >[];
  const isRootOverview = locale.id === "en" && pageKind === "overview";
  return { content, ui, page, url, schemas, isRootOverview };
}
