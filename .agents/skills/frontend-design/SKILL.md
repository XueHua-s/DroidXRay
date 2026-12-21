---
name: frontend-design
description: >-
  Craft and visually verify DroidXRay's single-file dark Web debugging console
  (web-console/) with intentional developer-tool aesthetics, crisp information
  density, <= 180 KB gzip footprint, and screenshot-based self-verification.
  Use when designing, building, or polishing UI panels, layout, typography, or
  interaction states in web-console/.
license: Complete terms in LICENSE.txt
metadata:
  upstream: anthropics/skills@frontend-design
  optimized-for: DroidXRay Context Engineering
  modified-by: DroidXRay Contributors (Apache-2.0 §4(b); see LICENSE.txt)
---

# Web Console UI Craft & Visual Verification

Build `web-console/` as a sharp, zero-bloat, dark developer workstation (Network waterfall & Mock editor, SQLite studio, KV 3-engine editor, Sandbox file explorer, View/Compose UI tree, Live Logs, and one-click Claude/Cursor MCP setup modal) that opens instantly from an Android phone over `adb forward`.

## Design Direction & Budget

- **Hard asset budget (`dist/index.html.gz` / `assets/droidxray/index.html.gzip <= 180 KB`)**: Stay lightweight with Preact + Tailwind CSS + system/tabular monospace stacks. Avoid shipping heavy webfont bundles, bloated charting libraries, or decorative SVG bloat.
- **High-density developer ergonomics**: Prioritize scanability, tabular numeric alignment (latency, status codes, byte sizes, SQL rows), keyboard shortcuts, resizable split panes, and instant search/filter over decorative SaaS cards or marketing hero fluff.
- **Intentional dark palette**: Pick a cohesive 4–6 token palette (deep neutral canvas, subtle 1px hairline borders, crisp semantic status accents for HTTP 2xx/4xx/5xx, Mock-hit highlights, and Error logs) rather than neon clichés or identical shadowed cards.
- **Restrained motion**: Animate only purposeful state feedback (panel expand, Mock-hit pulse, live SSE row arrival, copy-command confirmation); respect `prefers-reduced-motion`.
- **Direct microcopy**: Use concrete active verbs ("Inject mock", "Run query", "Copy `claude mcp add`") and actionable empty/error states ("OkHttp interceptor not attached — add `DroidXRayOkHttp.interceptor()`") instead of vague apologies or filler labels.

## Visual Reference & Mandatory Self-Verification

Text and build logs miss clipped labels, overflowing SQL tables, broken dark-mode contrast, and misaligned split panes. For every UI change:

1. **Plan compactly before coding**: Define the panel's layout structure, key interactive states (loading, empty, error, truncated payload, live SSE update), and token usage.
2. **Render and visually inspect before finishing**:
   - Run the Vite dev/preview server (with fixture/mock RPC data when no device is attached).
   - Capture screenshots of modified panels at both desktop (`1440×900`) and narrow (`1024×768`) viewports, open the actual PNGs, and inspect them directly.
   - Fix any text clipping, horizontal table overflow, low-contrast status badges, or cramped spacing before reporting completion.
3. **Check accessibility floor**: Visible keyboard focus rings, readable contrast ratios, and clean scroll containment inside dense tables and JSON/tree viewers.
