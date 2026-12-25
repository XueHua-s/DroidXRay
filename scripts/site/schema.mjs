import {
  absoluteUrl,
  LICENSE_URL,
  MAVEN_URL,
  NPM_URL,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_URL,
  OG_IMAGE_WIDTH,
  ORIGIN,
  REPO_URL,
  VERSION,
} from "./locales-config.mjs";

const WEBSITE_ID = `${ORIGIN}/#website`;
const PUBLISHER_ID = `${ORIGIN}/#publisher`;
const APP_ID = `${ORIGIN}/#app`;
const SOURCE_ID = `${ORIGIN}/#source`;
const DATASET_ID = `${ORIGIN}/demo/catalog.json#dataset`;
const LOGO_URL = `${ORIGIN}/icon-512.png`;

const AUTHOR = {
  "@type": "Person",
  "@id": "https://github.com/XueHua-s#person",
  name: "XueHua-s",
  url: "https://github.com/XueHua-s",
};

const PUBLISHER = {
  "@type": "Organization",
  "@id": PUBLISHER_ID,
  name: "DroidXRay",
  url: `${ORIGIN}/`,
  logo: {
    "@type": "ImageObject",
    url: LOGO_URL,
    width: 512,
    height: 512,
  },
  sameAs: [REPO_URL, MAVEN_URL, NPM_URL],
};

const APP_REF = {
  "@type": "SoftwareApplication",
  "@id": APP_ID,
  name: "DroidXRay",
  url: `${ORIGIN}/`,
  sameAs: [REPO_URL, MAVEN_URL, NPM_URL],
};

const SOURCE_CODE = {
  "@type": "SoftwareSourceCode",
  "@id": SOURCE_ID,
  name: "DroidXRay",
  codeRepository: REPO_URL,
  programmingLanguage: ["Kotlin", "TypeScript"],
  runtimePlatform: ["Android JVM (API 23+)", "Node.js >= 22.12.0"],
  version: VERSION,
  license: LICENSE_URL,
  author: AUTHOR,
};

function buildWebSite(locale, ui) {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: "DroidXRay",
    url: `${ORIGIN}/`,
    description: ui.siteDesc,
    inLanguage: locale.htmlLang,
    publisher: PUBLISHER,
  };
}

function buildImageObject(caption) {
  return {
    "@type": "ImageObject",
    url: OG_IMAGE_URL,
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    caption,
  };
}

function buildBreadcrumb(locale, currentName, currentUrl) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "DroidXRay",
        item: absoluteUrl(locale, "overview"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: currentName,
        item: currentUrl,
      },
    ],
  };
}

function buildFaqSchema(locale, url, items) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    inLanguage: locale.htmlLang,
    url,
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": APP_ID },
    mainEntity: items.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: {
        "@type": "Answer",
        text: a,
      },
    })),
  };
}

function buildDemoDataset(locale, ui) {
  return {
    "@type": "Dataset",
    "@id": DATASET_ID,
    name: ui.datasetName,
    description: ui.datasetDesc,
    inLanguage: locale.htmlLang,
    license: LICENSE_URL,
    distribution: {
      "@type": "DataDownload",
      encodingFormat: "application/json",
      contentUrl: `${ORIGIN}/demo/catalog.json`,
    },
  };
}

function buildHowTo(locale, url, page) {
  return {
    "@type": "HowTo",
    "@id": `${url}#howto`,
    name: page.howToName,
    description: page.description,
    inLanguage: locale.htmlLang,
    tool: ["DroidXRay", "Gradle", "adb", "droidxray-mcp-bridge"].map((name) => ({
      "@type": "HowToTool",
      name,
    })),
    step: page.howToSteps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.name,
      text: step.text,
      url: `${url}${step.hash}`,
    })),
  };
}

export function buildPageSchemas({ locale, pageKind, url, page, ui }) {
  const webSite = buildWebSite(locale, ui);
  const pageImage = buildImageObject(page.ogImageAlt);

  if (pageKind === "overview") {
    const appSchema = {
      "@context": "https://schema.org",
      "@type": ["WebApplication", "SoftwareApplication"],
      "@id": APP_ID,
      url,
      name: "DroidXRay",
      alternateName: ui.appAltName,
      description: page.description,
      inLanguage: locale.htmlLang,
      isAccessibleForFree: true,
      applicationCategory: "DeveloperApplication",
      applicationSubCategory: ui.appSubCategory,
      operatingSystem: "Android 6.0+ (API 23+)",
      browserRequirements: ui.browserReq,
      softwareVersion: VERSION,
      codeRepository: REPO_URL,
      installUrl: MAVEN_URL,
      downloadUrl: MAVEN_URL,
      keywords: page.keywords,
      featureList: page.featureList,
      softwareHelp: [
        { "@type": "CreativeWork", name: ui.helpLabels[0], url: `${ORIGIN}/llms.txt` },
        { "@type": "CreativeWork", name: ui.helpLabels[1], url: `${ORIGIN}/llms-full.txt` },
        { "@type": "CreativeWork", name: ui.helpLabels[2], url: `${ORIGIN}/server.json` },
      ],
      logo: LOGO_URL,
      image: pageImage,
      screenshot: pageImage,
      sameAs: [REPO_URL, MAVEN_URL, NPM_URL],
      license: LICENSE_URL,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      author: AUTHOR,
      publisher: PUBLISHER,
      isPartOf: webSite,
      isBasedOn: SOURCE_CODE,
      hasPart: buildDemoDataset(locale, ui),
    };
    return [appSchema, buildFaqSchema(locale, url, page.faq)];
  }

  const article = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    "@id": `${url}#article`,
    url,
    name: page.title,
    headline: page.title,
    description: page.description,
    inLanguage: locale.htmlLang,
    isAccessibleForFree: true,
    image: pageImage,
    author: AUTHOR,
    publisher: PUBLISHER,
    isPartOf: webSite,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
      url,
      isPartOf: { "@id": WEBSITE_ID },
      breadcrumb: buildBreadcrumb(locale, page.breadcrumb, url),
    },
    about: [APP_REF, ...page.aboutTopics.map((name) => ({ "@type": "Thing", name }))],
  };

  if (pageKind === "alternatives") {
    return [article, buildFaqSchema(locale, url, page.faq)];
  }

  if (pageKind === "ai-agents" || pageKind === "cross-platform") {
    article.hasPart = [buildHowTo(locale, url, page)];
    return [article];
  }

  return [article];
}
