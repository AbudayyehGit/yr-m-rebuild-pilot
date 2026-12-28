# YouRadius.com (v1.1.9)

Steady-state baseline for the strict same-origin CSP (`default-src 'self'; script-src 'self'; style-src 'self';`), zero-AI (`AI_ENABLED = false`), deterministic trade-shop tool catalog for **YouRadius.com**.

## Core Guarantees
- **Brand & attribution:** `YouRadius.com` — built by **Joe**, Solutions & QA Developer (no last name in public storefront copy).
- **Single-location 16-tool catalog (`/catalog`):** All 16 deterministic browser tools (ranked 1–16) live exclusively inside `/catalog`, rendered via the uniform plastic-wrapped retail package card (`src/modules/catalog-tool-card.js`) with `Try this tool.` expansion, top LCD readout, `Add to build` checkbox, and `Done` collapse control.
- **Pricing plan:** Standalone prices run `$229–$299` each under one simple rule: the **first tool in the Build Bag is full price**, and **every additional tool added after that takes 5% off the total amount** (e.g., 2 tools = 5% off total, 3 tools = 10% off total, 5 tools = 20% off total, 16 tools = 75% off total).
- **Audit default & credit:** `$49` (`4900` integer cents) **72-Hour Sheet & Quote Audit**, 100% credited within 30 days toward any build. When added to a Build Bag containing any tools, the `$49` audit price is automatically subtracted from the total (it does not count toward the 5%-per-extra-tool discount, and quote/tax math remains isolated via `applyAuditCreditOutsideQuote`).
- **Tax & rounding:** `taxBps: 950` (9.50% LA CDTFA Reg 1521 parts-only tax; `$0` installation labor tax) using integer-cent `ROUND_HALF_UP` arithmetic (`divRoundHalfUp`, `calculateQuote`) with `Number.isSafeInteger` guards.
- **Safe DOM & CSP:** External ES modules and stylesheets under `/src/`; `textContent` and explicit DOM node creation (`replaceChildren`, `createElement`, `createElementNS`) only; zero inline `<script>`, zero inline `<style>`, zero `on*` / `style=` attributes, zero `innerHTML`, zero `window.alert` / `window.open`.
- **UI & navigation:** Light-mode shop-office drafting-desk canvas, sticky teal-to-navy gradient header bar (`--header-height: 64px`, `z-index: 80`) with `48×48px` minimum touch targets and transparent cropped header logo (`YouRadius_Logo_header.png`, matching `48px` button height; cream plaque kept in footer), overlay mobile menu (`Escape` / outside-click close), symmetrical equal-width button menus site-wide, floating Build Bag drawer and sticky Build Summary Bar docked cleanly beneath the visible header, clickable `/catalog` hero image jump to Tool #1, tactile beveled controls, brushed-steel calculator chassis with recessed LCD glass, and clean `/portal` verification gate (locked canvas hidden until unlocked).
- **Routes & redirects:** `/`, `/catalog`, `/la`, `/hvac`, `/electrical`, `/plumbing` (listed in `public/sitemap.xml`), plus local preview-gated `/portal` (`noindex, nofollow`, disallowed in `public/robots.txt`), and 301 redirect from `/los-angeles-trade-shops` to `/la` in `vercel.json`, `netlify.toml`, and Vite dev/preview middleware.

## Project Structure
```text
├── index.html, la/, hvac/, electrical/, plumbing/, catalog/, portal/   # Static HTML routes
├── src/
│   ├── core/core-engine.js          # Integer-cent quote, tax, audit credit & 5%-per-extra-tool math
│   ├── data/catalog-data.js         # 16-tool catalog metadata (ranks 1–16) & interface previews
│   ├── engines/tool-engines.js      # 16 deterministic trade calculation engines
│   ├── modules/                     # catalog-tool-card, bag-ui, auth-gate, dom-helpers
│   ├── pages/                       # Route controllers (app.js, catalog.js, portal.js)
│   └── styles/                      # tokens.css & primitives.css
├── schemas/quote.schema.json        # JSON Schema Draft 2020-12 contract (4900c audit)
├── public/
│   ├── assets/aistudio/             # Header/footer logos & hub proof photos
│   ├── assets/tool-previews/        # 16 unique cropped live tool interface previews (PNG)
│   ├── robots.txt
│   └── sitemap.xml
└── tests/core-engine.test.mjs       # Node unit tests (9 tests: math, schema, pricing plan, 16 tools, SSOT)
```

## Scripts
- `npm run dev` — Start Vite dev server on `0.0.0.0:3000`
- `npm test` — Run deterministic unit tests (`node --test`)
- `npm run lint` — Type-check via `tsc --noEmit`
- `npm run build` — Build unbundled strict-CSP output into `dist/`

## Steady-State Baseline (Verified 2026-12-28)
- `npm test`: 9/9 passing (schema invariants, rounding, Reg 1521 tax math, `$49` credit outside quote math, bag accumulation, single pricing plan `5%` off total per extra tool, all 16 tool engines + unique interface previews, SSOT pricing/assets/CSP invariants)
- `npm run build` & `npm run lint`: clean zero-error output
- All 7 routes return HTTP `200` (with 301 `/los-angeles-trade-shops` → `/la`), zero horizontal overflow on `390px` mobile, zero broken/orphaned images, sticky header always visible above Build Bag and Build Summary Bar, and clean strict-CSP / zero-AI / brand audits
