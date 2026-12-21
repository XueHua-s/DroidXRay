---
name: vite
description: >-
  Configure and optimize Vite builds for DroidXRay's single-file Preact +
  Tailwind web-console/ (vite-plugin-singlefile + index.html.gz <= 180 KB) and
  Gradle buildWebConsole integration. Use when working on vite.config.ts, Vite
  plugins, bundle size budgets, dev-server proxy to Android, or Vite 8 Rolldown
  configuration.
metadata:
  author: Anthony Fu
  optimized-for: DroidXRay & Gemini 4 Neon Context Engineering
  version: "2026.11.5-droidxray"
  source: Generated from https://github.com/vitejs/vite, scripts at https://github.com/antfu/skills
---

# Vite (DroidXRay `web-console/`)

> Based on Vite v8 (Rolldown bundler + Oxc transformer). Use TypeScript (`vite.config.ts`), ESM only, and `pnpm`.

## DroidXRay Build Contract

- **Single-file + Gzip artifact**: Bundle `web-console/` with `vite-plugin-singlefile` and emit pre-compressed `dist/index.html.gz` copied into `:droidxray` generated assets (`build/generated/assets/droidxray/index.html.gz`).
- **Hard size gate (`verifyWebConsoleSize`)**: `index.html.gz` must stay `<= 184_320` bytes (`180 KB`). Keep dependencies minimal (Preact + Tailwind CSS); inspect bundle composition whenever size climbs near `150 KB`.
- **Deterministic Gradle caching**: Keep `buildWebConsole` inputs clean (`src/`, `index.html`, `package.json`, `pnpm-lock.yaml`, `vite.config.ts`) so unchanged frontend code hits Gradle `UP-TO-DATE` in `0 ms`.
- **Local dev proxy**: Proxy `/api`, `/mcp` during `pnpm dev` to `http://127.0.0.1:18080` (over `adb forward tcp:18080 tcp:18080`) for live device hot-reload without rebuilding the Android APK.

## Core Commands

```bash
pnpm dev          # Dev server with proxy to localhost:18080
pnpm build        # Production single-file bundle + index.html.gz
pnpm preview      # Preview production bundle for visual verification
```

## Deep References (Load On Demand)

| Topic | Description | Reference |
|---|---|---|
| Configuration | `vite.config.ts`, `defineConfig`, conditional configs, `loadEnv` | [core-config](references/core-config.md) |
| Features | `import.meta.glob`, asset queries (`?raw`, `?url`), `import.meta.env`, HMR API | [core-features](references/core-features.md) |
| Plugin API | Vite-specific hooks, virtual modules, plugin ordering (for post-build Gzip emission) | [core-plugin-api](references/core-plugin-api.md) |
| Build & Output | Production build options, chunking/inlining, JavaScript API | [build-and-ssr](references/build-and-ssr.md) |
| Environment API | Multi-environment configs and custom runtimes | [environment-api](references/environment-api.md) |
| Rolldown Migration | Vite 8 Rolldown bundler & Oxc transformer config changes | [rolldown-migration](references/rolldown-migration.md) |
