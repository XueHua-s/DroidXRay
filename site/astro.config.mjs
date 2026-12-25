import react from "@astrojs/react";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://droidxray.pages.dev",
  output: "static",
  trailingSlash: "always",
  outDir: "./dist",
  integrations: [react()],
  devToolbar: { enabled: false },
  build: {
    format: "directory",
  },
});
