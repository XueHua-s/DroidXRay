import { Fragment } from "react";
import {
  demoHref,
  type LocaleDef,
  type OverviewPageData,
  REPO_URL,
  routePath,
  type ScenarioItem,
  type UiStrings,
} from "../lib/site-data";
import { CodeBlock, DataTable, FaqSection, RichHtml, StarIcon } from "./PagePrimitives";
import { openQuickInstallDialog } from "./SiteChrome";

interface OverviewPageProps {
  locale: LocaleDef;
  ui: UiStrings;
  scenarios: readonly ScenarioItem[];
  overview: OverviewPageData;
}

export function OverviewPage({ locale, ui, scenarios, overview: ov }: OverviewPageProps) {
  return (
    <>
      <section className="hero">
        <div className="eyebrow">{ov.eyebrow}</div>
        <h1>{ov.h1}</h1>
        <RichHtml as="p" className="lead" html={ov.lead} />
        <div className="actions">
          <a className="btn btn-primary" href={demoHref(locale)} data-locale={locale.id}>
            🚀 {ui.tryDemoCta}
          </a>
          <a className="btn btn-star" href={REPO_URL} rel="noopener noreferrer">
            <StarIcon />
            <span>{ui.starCta}</span>
          </a>
          <button
            type="button"
            className="btn"
            data-open-install=""
            onClick={openQuickInstallDialog}
          >
            ⚡ {ui.quickInstallCta}
          </button>
        </div>
        <p className="hero-micro">{ov.bookmarkMicro}</p>
        <div className="stats-grid">
          {ov.stats.map((stat) => (
            <div key={stat.value} className="card">
              <div className="stat-value">{stat.value}</div>
              <div className="stat-label">{stat.label}</div>
            </div>
          ))}
        </div>
        <figure className="demo-frame">
          <a className="demo-gif-link" href={demoHref(locale, "login-401")} data-locale={locale.id}>
            <img
              src="/assets/demo.gif"
              width={1120}
              height={700}
              alt={ov.demoAlt}
              loading="eager"
              decoding="async"
            />
          </a>
          <div className="scenario-chips">
            {scenarios.map((scenario) => (
              <a
                key={scenario.id}
                className="chip"
                href={demoHref(locale, scenario.id)}
                data-locale={locale.id}
              >
                {scenario.label} · <span>{scenario.hint}</span>
              </a>
            ))}
          </div>
          <figcaption className="demo-caption">{ov.demoCaption}</figcaption>
        </figure>
      </section>

      <section id="start-by-goal">
        <h2>{ov.goalsHeading}</h2>
        <p>{ov.goalsLead}</p>
        <DataTable cols={ov.goalsCols} rows={ov.goalsRows} />
      </section>

      <section id="quickstart">
        <h2>{ov.quickHeading}</h2>
        <RichHtml as="p" html={ov.quickLead} />
        {ov.quickSteps.map((step) => (
          <Fragment key={step.title}>
            <h3>{step.title}</h3>
            <RichHtml as="p" html={step.body} />
            <CodeBlock
              snippetKey={step.snippetKey}
              copyLabel={ui.copyLabel}
              copiedLabel={ui.copiedLabel}
            />
          </Fragment>
        ))}
      </section>

      <section id="capabilities">
        <h2>{ov.capHeading}</h2>
        <RichHtml as="p" html={ov.capLead} />
        <DataTable cols={ov.capCols} rows={ov.capRows} />
      </section>

      <section id="comparison-summary">
        <h2>{ov.cmpHeading}</h2>
        <p>{ov.cmpLead}</p>
        <DataTable cols={ov.cmpCols} rows={ov.cmpRows} />
        <p>
          <a href={routePath(locale, "alternatives")} data-locale={locale.id}>
            <strong>{ov.cmpLinkText}</strong>
          </a>
        </p>
      </section>

      <section id="safety">
        <h2>{ov.safetyHeading}</h2>
        <div className="card-grid">
          {ov.safetyCards.map((card) => (
            <article key={card.title} className="card">
              <h3>{card.title}</h3>
              <RichHtml as="p" html={card.body} />
            </article>
          ))}
        </div>
      </section>

      <section id="guides">
        <h2>{ov.guidesHeading}</h2>
        <div className="card-grid-2">
          {ov.guidesCards.map((guide) => (
            <article key={guide.kind} className="card">
              <h3>
                <a href={routePath(locale, guide.kind)} data-locale={locale.id}>
                  {guide.title}
                </a>
              </h3>
              <p>{guide.body}</p>
            </article>
          ))}
        </div>
        <RichHtml as="div" className="callout" html={ov.machineCallout} />
      </section>

      <FaqSection heading={ov.faqHeading} items={ov.faq} />
    </>
  );
}
