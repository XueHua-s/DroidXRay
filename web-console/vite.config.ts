import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const THIRD_PARTY_LICENSE_COMMENT =
  "<!-- Third-party notices: Preact (c) 2015-present Jason Miller (MIT); Tailwind CSS (c) Tailwind Labs, Inc. (MIT) -->";

function injectThirdPartyLicenseBanner(html: string): string {
  if (html.includes(THIRD_PARTY_LICENSE_COMMENT)) {
    return html;
  }
  const doctypePattern = /^(<!doctype html>)(\r?\n)?/i;
  if (doctypePattern.test(html)) {
    return html.replace(doctypePattern, `$1\n${THIRD_PARTY_LICENSE_COMMENT}\n`);
  }
  return `${THIRD_PARTY_LICENSE_COMMENT}\n${html}`;
}

function gzipSingleFilePlugin(): Plugin {
  let outDir = "dist";
  return {
    name: "droidxray-gzip-singlefile",
    apply: "build",
    enforce: "post",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const htmlPath = resolve(outDir, "index.html");
      const gzPath = resolve(outDir, "index.html.gz");
      const htmlWithNotices = injectThirdPartyLicenseBanner(readFileSync(htmlPath, "utf8"));
      const raw = Buffer.from(htmlWithNotices, "utf8");
      writeFileSync(htmlPath, raw);
      const compressed = gzipSync(raw, { level: 9 });
      writeFileSync(gzPath, compressed);
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), viteSingleFile(), gzipSingleFilePlugin()],
  oxc: {
    jsx: {
      runtime: "automatic",
      importSource: "preact",
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:18080",
      "/mcp": "http://127.0.0.1:18080",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    sourcemap: false,
  },
});
