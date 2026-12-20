import { chmodSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { "droidmcp-bridge": "src/cli.ts" },
  outDir: "dist",
  format: ["esm"],
  platform: "node",
  target: "node20",
  dts: false,
  clean: true,
  outExtensions: () => ({ js: ".mjs" }),
  banner: {
    js: "#!/usr/bin/env node",
  },
  onSuccess() {
    const outFile = resolve(import.meta.dirname, "dist/droidmcp-bridge.mjs");
    if (existsSync(outFile)) {
      chmodSync(outFile, 0o755);
    }
  },
});
