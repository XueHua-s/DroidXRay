# Third-Party Notices

**DroidXRay** is licensed under the [Apache License, Version 2.0](./LICENSE). This document provides third-party copyright notices, license terms, and provenance disclosures across DroidXRay's published artifacts and repository-only development tooling.

---

## 1. Published Runtime Artifacts (Maven & npm)

### 1.1 `io.github.droidxray:droidxray` (Android Debug Runtime AAR)

`:droidxray` declares only two runtime (`implementation`) dependencies in its published Maven POM:

- **AndroidX App Startup (`androidx.startup:startup-runtime`)**
  - Copyright (c) The Android Open Source Project
  - License: Apache License, Version 2.0 (`https://www.apache.org/licenses/LICENSE-2.0`)
  - Source: `https://developer.android.com/jetpack/androidx/releases/startup`
- **Kotlin Standard Library (`org.jetbrains.kotlin:kotlin-stdlib`)**
  - Copyright (c) 2010-present JetBrains s.r.o. and Kotlin Programming Language contributors
  - License: Apache License, Version 2.0 (`https://www.apache.org/licenses/LICENSE-2.0`)
  - Source: `https://github.com/JetBrains/kotlin`

> **Note on Optional Host Integrations (`compileOnly`)**: Optional ecosystem integrations (`com.squareup.okhttp3:okhttp`, `androidx.datastore:datastore-preferences`, `androidx.sqlite:sqlite`, `com.tencent:mmkv`, and `androidx.compose.ui:ui`) are compiled strictly as `compileOnly` stubs. None of these libraries are bundled inside `:droidxray` or declared as transitive dependencies in published Maven POMs.

### 1.2 `io.github.droidxray:droidxray-noop` (Android Release No-Op AAR)

`:droidxray-noop` bundles **zero** third-party code or web assets and depends at runtime solely on:

- **Kotlin Standard Library (`org.jetbrains.kotlin:kotlin-stdlib`)** — Copyright (c) 2010-present JetBrains s.r.o. and Kotlin Programming Language contributors, Apache License, Version 2.0.

### 1.3 `@droidxray/mcp-stdio-bridge` (npm CLI Package)

`@droidxray/mcp-stdio-bridge` has **zero third-party runtime dependencies**. The published `dist/droidxray-bridge.mjs` bundle contains only first-party DroidXRay code (Apache License, Version 2.0) running against Node.js (`>= 22.12.0`) built-in standard modules.

---

## 2. Bundled Web Console Assets Inside `:droidxray` (`assets/droidxray/index.html.gzip`)

The Debug-only `:droidxray` AAR embeds a pre-compressed single-file browser workbench at `assets/droidxray/index.html.gzip` (built from `web-console/dist/index.html.gz`; never included in `:droidxray-noop`). That single-file HTML/JS/CSS bundle incorporates the following MIT-licensed components:

### 2.1 Preact (`preact`)

- Source: `https://github.com/preactjs/preact`
- License: MIT

```text
The MIT License (MIT)

Copyright (c) 2015-present Jason Miller

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### 2.2 Tailwind CSS (`tailwindcss`)

- Source: `https://github.com/tailwindlabs/tailwindcss`
- License: MIT

```text
MIT License

Copyright (c) Tailwind Labs, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 3. Repository-Only AI Coding Skills (`.agents/skills/`)

The Markdown runbooks and helper scripts under [`.agents/skills/`](./.agents/skills/) (indexed by [`skills-lock.json`](./skills-lock.json)) are **repository-only engineering documentation for AI coding assistants**. They are **never** compiled into, packaged with, or distributed inside `:droidxray`, `:droidxray-noop`, or `@droidxray/mcp-stdio-bridge`.

Third-party upstream skill materials vendored and adapted for DroidXRay in this repository include:

- **`anr-audit-and-fix` & `r8-analyzer`** — Derived from [`android/skills`](https://github.com/android/skills), Copyright Google LLC, Apache License 2.0 ([`anr-audit-and-fix/LICENSE.txt`](./.agents/skills/anr-audit-and-fix/LICENSE.txt), [`r8-analyzer/LICENSE.txt`](./.agents/skills/r8-analyzer/LICENSE.txt)).
- **`frontend-design` & `mcp-builder`** — Derived from [`anthropics/skills`](https://github.com/anthropics/skills), Copyright 2026 Anthropic, PBC., Apache License 2.0 ([`frontend-design/LICENSE.txt`](./.agents/skills/frontend-design/LICENSE.txt), [`mcp-builder/LICENSE.txt`](./.agents/skills/mcp-builder/LICENSE.txt)).
- **`software-design-philosophy`** — Derived from [`wondelai/skills`](https://github.com/wondelai/skills), Copyright (c) 2025 Wondel.ai sp. z o.o., MIT License ([`.agents/skills/LICENSE.wondelai`](./.agents/skills/LICENSE.wondelai)).
- **`vite`** — Derived from [`antfu/skills`](https://github.com/antfu/skills) and [`vitejs/vite`](https://github.com/vitejs/vite), Copyright (c) Anthony Fu & Vite Contributors, MIT License ([`vite/LICENSE.txt`](./.agents/skills/vite/LICENSE.txt)).
- **`kotlin-api-design` & `release-kotlin-library`** — Derived from [`chrisbanes/skills`](https://github.com/chrisbanes/skills), Copyright (c) Chris Banes, Apache-2.0 / MIT attribution ([`kotlin-api-design/LICENSE.txt`](./.agents/skills/kotlin-api-design/LICENSE.txt), [`release-kotlin-library/LICENSE.txt`](./.agents/skills/release-kotlin-library/LICENSE.txt)).

See [`.agents/skills/README.md`](./.agents/skills/README.md) for the complete per-skill provenance index, pinned upstream Git revisions, license files, and local DroidXRay modification summary.
