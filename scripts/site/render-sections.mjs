import { demoHref, REPO_URL, routePath } from "./locales-config.mjs";
import { esc, renderCodeBlock, renderFaqSection, renderTable } from "./shared-snippets.mjs";

export const STAR_SVG =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.4l2.92 6.08 6.68.92-4.88 4.68 1.18 6.62L12 17.52 6.1 20.7l1.18-6.62L2.4 9.4l6.68-.92L12 2.4z"/></svg>';

function renderBreadcrumb(locale, ui, label) {
  return `<nav class="breadcrumb" aria-label="${esc(ui.breadcrumbLabel)}">
  <a href="${routePath(locale, "overview")}" data-locale="${locale.id}">DroidXRay</a>
  <span aria-hidden="true">/</span>
  <span>${esc(label)}</span>
</nav>`;
}

export function renderOverviewBody(locale, content) {
  const { ui, scenarios, overview: ov } = content;
  const chips = scenarios
    .map(
      (s) =>
        `<a class="chip" href="${demoHref(locale, s.id)}" data-locale="${locale.id}">${esc(s.label)} · <span>${esc(s.hint)}</span></a>`,
    )
    .join("\n      ");
  const stats = ov.stats
    .map(
      (s) =>
        `<div class="card"><div class="stat-value">${esc(s.value)}</div><div class="stat-label">${esc(s.label)}</div></div>`,
    )
    .join("\n      ");
  const quickSteps = ov.quickSteps
    .map(
      (step) =>
        `<h3>${esc(step.title)}</h3><p>${step.body}</p>${renderCodeBlock(step.snippetKey, ui.copyLabel, ui.copiedLabel)}`,
    )
    .join("\n    ");
  const safety = ov.safetyCards
    .map((c) => `<article class="card"><h3>${esc(c.title)}</h3><p>${c.body}</p></article>`)
    .join("\n      ");
  const guides = ov.guidesCards
    .map(
      (g) =>
        `<article class="card"><h3><a href="${routePath(locale, g.kind)}" data-locale="${locale.id}">${esc(g.title)}</a></h3><p>${esc(g.body)}</p></article>`,
    )
    .join("\n      ");

  return `<section class="hero">
  <div class="eyebrow">${esc(ov.eyebrow)}</div>
  <h1>${esc(ov.h1)}</h1>
  <p class="lead">${ov.lead}</p>
  <div class="actions">
    <a class="btn btn-primary" href="${demoHref(locale)}" data-locale="${locale.id}">🚀 ${esc(ui.tryDemoCta)}</a>
    <a class="btn btn-star" href="${REPO_URL}" rel="noopener noreferrer">${STAR_SVG}<span>${esc(ui.starCta)}</span></a>
    <button type="button" class="btn" data-open-install>⚡ ${esc(ui.quickInstallCta)}</button>
  </div>
  <p class="hero-micro">${esc(ov.bookmarkMicro)}</p>
  <div class="stats-grid">${stats}</div>
  <figure class="demo-frame">
    <a class="demo-gif-link" href="${demoHref(locale, "login-401")}" data-locale="${locale.id}">
      <img src="/assets/demo.gif" width="1120" height="700" alt="${esc(ov.demoAlt)}" loading="eager" decoding="async" />
    </a>
    <div class="scenario-chips">${chips}</div>
    <figcaption class="demo-caption">${esc(ov.demoCaption)}</figcaption>
  </figure>
</section>
<section id="start-by-goal">
  <h2>${esc(ov.goalsHeading)}</h2>
  <p>${esc(ov.goalsLead)}</p>
  ${renderTable(ov.goalsCols, ov.goalsRows)}
</section>
<section id="quickstart">
  <h2>${esc(ov.quickHeading)}</h2>
  <p>${ov.quickLead}</p>
  ${quickSteps}
</section>
<section id="capabilities">
  <h2>${esc(ov.capHeading)}</h2>
  <p>${ov.capLead}</p>
  ${renderTable(ov.capCols, ov.capRows)}
</section>
<section id="comparison-summary">
  <h2>${esc(ov.cmpHeading)}</h2>
  <p>${esc(ov.cmpLead)}</p>
  ${renderTable(ov.cmpCols, ov.cmpRows)}
  <p><a href="${routePath(locale, "alternatives")}" data-locale="${locale.id}"><strong>${esc(ov.cmpLinkText)}</strong></a></p>
</section>
<section id="safety">
  <h2>${esc(ov.safetyHeading)}</h2>
  <div class="card-grid">${safety}</div>
</section>
<section id="guides">
  <h2>${esc(ov.guidesHeading)}</h2>
  <div class="card-grid-2">${guides}</div>
  <div class="callout">${ov.machineCallout}</div>
</section>
${renderFaqSection(ov.faqHeading, ov.faq)}`;
}

export function renderAlternativesBody(locale, content) {
  const { ui, alternatives: alt } = content;
  const cards = alt.decisionCards
    .map(
      (c) =>
        `<article class="card"><h3>${esc(c.title)}</h3><ul>${c.items.map((it) => `<li>${esc(it)}</li>`).join("")}</ul></article>`,
    )
    .join("\n    ");
  return `${renderBreadcrumb(locale, ui, alt.breadcrumb)}
<h1>${esc(alt.h1)}</h1>
<p class="lead">${esc(alt.lead)}</p>
<section id="matrix">
  <h2>${esc(alt.matrixHeading)}</h2>
  ${renderTable(alt.matrixCols, alt.matrixRows)}
</section>
<section id="decision-guide">
  <h2>${esc(alt.decisionHeading)}</h2>
  <div class="card-grid-2">${cards}</div>
</section>
${renderFaqSection(alt.faqHeading, alt.faq)}
<div class="callout callout-ok">
  <p style="margin:0">${esc(alt.ctaCallout)} <a href="${demoHref(locale)}" data-locale="${locale.id}">${esc(ui.tryDemoCta)} →</a> · <a href="${routePath(locale, "ai-agents")}" data-locale="${locale.id}">${esc(ui.nav.aiAgents)} →</a></p>
</div>`;
}

export function renderAiAgentsBody(locale, content) {
  const { ui, aiAgents: ai } = content;
  const setups = ai.setupBlocks
    .map(
      (b) =>
        `<h3>${esc(b.title)}</h3>${renderCodeBlock(b.snippetKey, ui.copyLabel, ui.copiedLabel)}`,
    )
    .join("\n  ");
  const playbooks = ai.playbooks
    .map(
      (p) =>
        `<article class="card"><h3>${esc(p.title)}</h3><p><em>${esc(p.meta)}</em></p><ol>${p.steps.map((s) => `<li>${s}</li>`).join("")}</ol></article>`,
    )
    .join("\n    ");
  return `${renderBreadcrumb(locale, ui, ai.breadcrumb)}
<h1>${esc(ai.h1)}</h1>
<p class="lead">${ai.lead}</p>
<section id="client-setup">
  <h2>${esc(ai.setupHeading)}</h2>
  ${setups}
</section>
<section id="agent-skill">
  <h2>${esc(ai.skillHeading)}</h2>
  <p>${ai.skillLead}</p>
  ${renderCodeBlock("skillInstall", ui.copyLabel, ui.copiedLabel)}
  <div class="callout">${ai.skillCallout}</div>
</section>
<section id="playbooks">
  <h2>${esc(ai.playbooksHeading)}</h2>
  <div class="card-grid-2">${playbooks}</div>
</section>
<div class="callout callout-ok">
  <p style="margin:0">${esc(ai.ctaCallout)} <a href="${routePath(locale, "cross-platform")}" data-locale="${locale.id}">${esc(ui.nav.crossPlatform)} →</a> · <a href="/llms-full.txt"><code>llms-full.txt</code> →</a></p>
</div>`;
}

export function renderCrossPlatformBody(locale, content) {
  const { ui, crossPlatform: cp } = content;
  return `${renderBreadcrumb(locale, ui, cp.breadcrumb)}
<h1>${esc(cp.h1)}</h1>
<p class="lead">${cp.lead}</p>
<section id="capability-matrix">
  <h2>${esc(cp.matrixHeading)}</h2>
  ${renderTable(cp.matrixCols, cp.matrixRows)}
</section>
<section id="react-native">
  <h2>${esc(cp.rnHeading)}</h2>
  <p>${cp.rnLead}</p>
  ${renderCodeBlock("rnGradle", ui.copyLabel, ui.copiedLabel)}
  <p>${cp.rnHookLead}</p>
  ${renderCodeBlock("rnOkHttp", ui.copyLabel, ui.copiedLabel)}
  <ul>${cp.rnNotes.map((n) => `<li>${n}</li>`).join("")}</ul>
</section>
<section id="flutter">
  <h2>${esc(cp.flutterHeading)}</h2>
  <p>${cp.flutterLead}</p>
  ${renderCodeBlock("flutterGradle", ui.copyLabel, ui.copiedLabel)}
  <p>${cp.flutterBridgeLead}</p>
  ${renderCodeBlock("flutterChannel", ui.copyLabel, ui.copiedLabel)}
</section>
<section id="kmp">
  <h2>${esc(cp.kmpHeading)}</h2>
  <p>${cp.kmpLead}</p>
  ${renderCodeBlock("kmpSetup", ui.copyLabel, ui.copiedLabel)}
</section>
<section id="capacitor">
  <h2>${esc(cp.capHeading)}</h2>
  <p>${cp.capLead}</p>
</section>
<section id="connect">
  <h2>${esc(cp.connectHeading)}</h2>
  ${renderCodeBlock("crossConnect", ui.copyLabel, ui.copiedLabel)}
</section>`;
}

export function renderBenchmarksBody(locale, content) {
  const { ui, benchmarks: bm } = content;
  return `${renderBreadcrumb(locale, ui, bm.breadcrumb)}
<h1>${esc(bm.h1)}</h1>
<p class="lead">${bm.lead}</p>
<section id="measured">
  <h2>${esc(bm.measuredHeading)}</h2>
  ${renderTable(bm.measuredCols, bm.measuredRows, [1, 2])}
</section>
<section id="ci-gates">
  <h2>${esc(bm.ciHeading)}</h2>
  <p>${bm.ciLead}</p>
  ${renderTable(bm.ciCols, bm.ciRows, [1])}
</section>
<section id="slos">
  <h2>${esc(bm.sloHeading)}</h2>
  <p>${bm.sloLead}</p>
  ${renderTable(bm.sloCols, bm.sloRows, [1])}
</section>
<section id="reproduce">
  <h2>${esc(bm.reproHeading)}</h2>
  <p>${bm.reproLead}</p>
  ${renderCodeBlock("benchRepro", ui.copyLabel, ui.copiedLabel)}
</section>`;
}

export function renderInstallDialog(ui) {
  const keys = ["gradleTwoLines", "mcpQuick", "skillInstall", "browser"];
  const blocks = ui.modalSteps
    .map(
      (label, i) =>
        `<h3>${esc(label)}</h3>${renderCodeBlock(keys[i], ui.copyLabel, ui.copiedLabel)}`,
    )
    .join("\n  ");
  return `<dialog id="quick-install-dialog" class="install-dialog" aria-labelledby="install-dialog-title">
  <div class="dialog-head">
    <h2 id="install-dialog-title">${esc(ui.modalTitle)}</h2>
    <button type="button" class="btn" data-close-install>${esc(ui.closeLabel)}</button>
  </div>
  <p>${esc(ui.modalSub)}</p>
  ${blocks}
</dialog>`;
}
