import { useEffect, useRef, useState } from "react";
import {
  type FaqItem,
  type LocaleDef,
  routePath,
  SNIPPETS,
  type SnippetKey,
  type UiStrings,
} from "../lib/site-data";

export function StarIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.4l2.92 6.08 6.68.92-4.88 4.68 1.18 6.62L12 17.52 6.1 20.7l1.18-6.62L2.4 9.4l6.68-.92L12 2.4z" />
    </svg>
  );
}

interface RichHtmlProps {
  as?: "p" | "div" | "li" | "th" | "td";
  html: string;
  className?: string;
  scope?: string;
}

export function RichHtml({ as = "p", html, className, scope }: RichHtmlProps) {
  const Tag = as;
  return (
    <Tag
      className={className}
      scope={scope}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted build-time localized HTML from scripts/site/content
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

interface CodeBlockProps {
  snippetKey: SnippetKey;
  copyLabel: string;
  copiedLabel: string;
}

export function CodeBlock({ snippetKey, copyLabel, copiedLabel }: CodeBlockProps) {
  const item = SNIPPETS[snippetKey];
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = () => {
    const markCopied = () => {
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 1800);
    };

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(item.code).catch(() => {});
      markCopied();
      return;
    }

    const ta = document.createElement("textarea");
    ta.value = item.code;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch {
      // Clipboard fallback ignored if blocked.
    }
    document.body.removeChild(ta);
    markCopied();
  };

  return (
    <div className="code-block">
      <div className="code-head">
        <span>{item.lang}</span>
        <button
          type="button"
          className="copy-btn"
          data-copy-btn=""
          data-copied={copied ? "true" : "false"}
          onClick={handleCopy}
        >
          {copied ? `✓ ${copiedLabel}` : copyLabel}
        </button>
      </div>
      <pre>
        <code>{item.code}</code>
      </pre>
    </div>
  );
}

interface DataTableProps {
  cols: readonly string[];
  rows: readonly (readonly string[])[];
  monoCols?: readonly number[];
}

export function DataTable({ cols, rows, monoCols = [] }: DataTableProps) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {cols.map((col) => (
              <RichHtml key={col} as="th" scope="col" html={col} />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, idx) => (
                <RichHtml
                  key={`${row[0]}-${cols[idx] ?? idx}`}
                  as="td"
                  className={monoCols.includes(idx) ? "mono" : undefined}
                  html={cell}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface FaqSectionProps {
  heading: string;
  items: readonly FaqItem[];
}

export function FaqSection({ heading, items }: FaqSectionProps) {
  return (
    <section id="faq">
      <h2>{heading}</h2>
      <div className="faq-list">
        {items.map((item, idx) => (
          <details key={item.q} className="faq-item" open={idx === 0 ? true : undefined}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

interface BreadcrumbProps {
  locale: LocaleDef;
  ui: UiStrings;
  label: string;
}

export function Breadcrumb({ locale, ui, label }: BreadcrumbProps) {
  return (
    <nav className="breadcrumb" aria-label={ui.breadcrumbLabel}>
      <a href={routePath(locale, "overview")} data-locale={locale.id}>
        DroidXRay
      </a>
      <span aria-hidden="true">/</span>
      <span>{label}</span>
    </nav>
  );
}
