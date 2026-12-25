import { Fragment } from "react";
import {
  type AiAgentsPageData,
  type AlternativesPageData,
  type BenchmarksPageData,
  type CrossPlatformPageData,
  demoHref,
  type LocaleDef,
  routePath,
  type UiStrings,
} from "../lib/site-data";
import { Breadcrumb, CodeBlock, DataTable, FaqSection, RichHtml } from "./PagePrimitives";

interface AlternativesPageProps {
  locale: LocaleDef;
  ui: UiStrings;
  alternatives: AlternativesPageData;
}

export function AlternativesPage({ locale, ui, alternatives: alt }: AlternativesPageProps) {
  return (
    <>
      <Breadcrumb locale={locale} ui={ui} label={alt.breadcrumb} />
      <h1>{alt.h1}</h1>
      <p className="lead">{alt.lead}</p>
      <section id="matrix">
        <h2>{alt.matrixHeading}</h2>
        <DataTable cols={alt.matrixCols} rows={alt.matrixRows} />
      </section>
      <section id="decision-guide">
        <h2>{alt.decisionHeading}</h2>
        <div className="card-grid-2">
          {alt.decisionCards.map((card) => (
            <article key={card.title} className="card">
              <h3>{card.title}</h3>
              <ul>
                {card.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
      <FaqSection heading={alt.faqHeading} items={alt.faq} />
      <div className="callout callout-ok">
        <p style={{ margin: 0 }}>
          {alt.ctaCallout}{" "}
          <a href={demoHref(locale)} data-locale={locale.id}>
            {ui.tryDemoCta} →
          </a>{" "}
          ·{" "}
          <a href={routePath(locale, "ai-agents")} data-locale={locale.id}>
            {ui.nav.aiAgents} →
          </a>
        </p>
      </div>
    </>
  );
}

interface AiAgentsPageProps {
  locale: LocaleDef;
  ui: UiStrings;
  aiAgents: AiAgentsPageData;
}

export function AiAgentsPage({ locale, ui, aiAgents: ai }: AiAgentsPageProps) {
  return (
    <>
      <Breadcrumb locale={locale} ui={ui} label={ai.breadcrumb} />
      <h1>{ai.h1}</h1>
      <RichHtml as="p" className="lead" html={ai.lead} />
      <section id="client-setup">
        <h2>{ai.setupHeading}</h2>
        {ai.setupBlocks.map((block) => (
          <Fragment key={block.title}>
            <h3>{block.title}</h3>
            <CodeBlock
              snippetKey={block.snippetKey}
              copyLabel={ui.copyLabel}
              copiedLabel={ui.copiedLabel}
            />
          </Fragment>
        ))}
      </section>
      <section id="agent-skill">
        <h2>{ai.skillHeading}</h2>
        <RichHtml as="p" html={ai.skillLead} />
        <CodeBlock
          snippetKey="skillInstall"
          copyLabel={ui.copyLabel}
          copiedLabel={ui.copiedLabel}
        />
        <RichHtml as="div" className="callout" html={ai.skillCallout} />
      </section>
      <section id="playbooks">
        <h2>{ai.playbooksHeading}</h2>
        <div className="card-grid-2">
          {ai.playbooks.map((playbook) => (
            <article key={playbook.title} className="card">
              <h3>{playbook.title}</h3>
              <p>
                <em>{playbook.meta}</em>
              </p>
              <ol>
                {playbook.steps.map((step) => (
                  <RichHtml key={step} as="li" html={step} />
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>
      <div className="callout callout-ok">
        <p style={{ margin: 0 }}>
          {ai.ctaCallout}{" "}
          <a href={routePath(locale, "cross-platform")} data-locale={locale.id}>
            {ui.nav.crossPlatform} →
          </a>{" "}
          ·{" "}
          <a href="/llms-full.txt">
            <code>llms-full.txt</code> →
          </a>
        </p>
      </div>
    </>
  );
}

interface CrossPlatformPageProps {
  locale: LocaleDef;
  ui: UiStrings;
  crossPlatform: CrossPlatformPageData;
}

export function CrossPlatformPage({ locale, ui, crossPlatform: cp }: CrossPlatformPageProps) {
  return (
    <>
      <Breadcrumb locale={locale} ui={ui} label={cp.breadcrumb} />
      <h1>{cp.h1}</h1>
      <RichHtml as="p" className="lead" html={cp.lead} />
      <section id="capability-matrix">
        <h2>{cp.matrixHeading}</h2>
        <DataTable cols={cp.matrixCols} rows={cp.matrixRows} />
      </section>
      <section id="react-native">
        <h2>{cp.rnHeading}</h2>
        <RichHtml as="p" html={cp.rnLead} />
        <CodeBlock snippetKey="rnGradle" copyLabel={ui.copyLabel} copiedLabel={ui.copiedLabel} />
        <RichHtml as="p" html={cp.rnHookLead} />
        <CodeBlock snippetKey="rnOkHttp" copyLabel={ui.copyLabel} copiedLabel={ui.copiedLabel} />
        <ul>
          {cp.rnNotes.map((note) => (
            <RichHtml key={note} as="li" html={note} />
          ))}
        </ul>
      </section>
      <section id="flutter">
        <h2>{cp.flutterHeading}</h2>
        <RichHtml as="p" html={cp.flutterLead} />
        <CodeBlock
          snippetKey="flutterGradle"
          copyLabel={ui.copyLabel}
          copiedLabel={ui.copiedLabel}
        />
        <RichHtml as="p" html={cp.flutterBridgeLead} />
        <CodeBlock
          snippetKey="flutterChannel"
          copyLabel={ui.copyLabel}
          copiedLabel={ui.copiedLabel}
        />
      </section>
      <section id="kmp">
        <h2>{cp.kmpHeading}</h2>
        <RichHtml as="p" html={cp.kmpLead} />
        <CodeBlock snippetKey="kmpSetup" copyLabel={ui.copyLabel} copiedLabel={ui.copiedLabel} />
      </section>
      <section id="capacitor">
        <h2>{cp.capHeading}</h2>
        <RichHtml as="p" html={cp.capLead} />
      </section>
      <section id="connect">
        <h2>{cp.connectHeading}</h2>
        <CodeBlock
          snippetKey="crossConnect"
          copyLabel={ui.copyLabel}
          copiedLabel={ui.copiedLabel}
        />
      </section>
    </>
  );
}

interface BenchmarksPageProps {
  locale: LocaleDef;
  ui: UiStrings;
  benchmarks: BenchmarksPageData;
}

export function BenchmarksPage({ locale, ui, benchmarks: bm }: BenchmarksPageProps) {
  return (
    <>
      <Breadcrumb locale={locale} ui={ui} label={bm.breadcrumb} />
      <h1>{bm.h1}</h1>
      <RichHtml as="p" className="lead" html={bm.lead} />
      <section id="measured">
        <h2>{bm.measuredHeading}</h2>
        <DataTable cols={bm.measuredCols} rows={bm.measuredRows} monoCols={[1, 2]} />
      </section>
      <section id="ci-gates">
        <h2>{bm.ciHeading}</h2>
        <RichHtml as="p" html={bm.ciLead} />
        <DataTable cols={bm.ciCols} rows={bm.ciRows} monoCols={[1]} />
      </section>
      <section id="slos">
        <h2>{bm.sloHeading}</h2>
        <RichHtml as="p" html={bm.sloLead} />
        <DataTable cols={bm.sloCols} rows={bm.sloRows} monoCols={[1]} />
      </section>
      <section id="reproduce">
        <h2>{bm.reproHeading}</h2>
        <RichHtml as="p" html={bm.reproLead} />
        <CodeBlock snippetKey="benchRepro" copyLabel={ui.copyLabel} copiedLabel={ui.copiedLabel} />
      </section>
    </>
  );
}
