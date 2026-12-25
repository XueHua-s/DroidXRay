import { execFileSync } from "node:child_process";
import type { APIRoute } from "astro";
import { absoluteUrl, LOCALES, ORIGIN, PAGE_KINDS } from "../lib/site-data";

function gitLastmod(): string {
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cI"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(out)) {
      return out;
    }
  } catch {
    // Fallback below if git metadata is unavailable.
  }
  return new Date().toISOString();
}

export const GET: APIRoute = () => {
  const lastmod = gitLastmod();
  const entries: string[] = [];

  for (const pageKind of PAGE_KINDS) {
    const altLines: string[] = [];
    for (const loc of LOCALES) {
      const href = absoluteUrl(loc, pageKind);
      for (const tag of loc.hreflangs) {
        if (tag !== "x-default") {
          altLines.push(`    <xhtml:link rel="alternate" hreflang="${tag}" href="${href}" />`);
        }
      }
    }
    altLines.push(
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${absoluteUrl("en", pageKind)}" />`,
    );

    for (const loc of LOCALES) {
      entries.push(
        [
          "  <url>",
          `    <loc>${absoluteUrl(loc, pageKind)}</loc>`,
          `    <lastmod>${lastmod}</lastmod>`,
          ...altLines,
          "  </url>",
        ].join("\n"),
      );
    }
  }

  entries.push(
    [
      "  <url>",
      `    <loc>${ORIGIN}/demo/</loc>`,
      `    <lastmod>${lastmod}</lastmod>`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/demo/" />`,
      "  </url>",
    ].join("\n"),
  );

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    "</urlset>\n",
  ].join("\n");

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
};
