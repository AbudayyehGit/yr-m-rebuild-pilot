# YouRadius.com (v1.1.9)

Responsive, strict same-origin CSP (`default-src 'self'; script-src 'self'; style-src 'self';`), zero-AI (`AI_ENABLED = false`), deterministic trade-shop quote engine for **YouRadius.com**.

## Core Guarantees
- **Brand & attribution:** `YouRadius.com` — built by **Joe**, Solutions & QA Developer (no last name in public storefront copy).
- **Framing:** Header badge `$0/mo. Unlimited Techs • 72h Audit Credited to Tool` with `AI_ENABLED = false` (`DIY Custom Quote Builder` for `3–10 truck` Los Angeles HVAC, electrical, and plumbing shops).
- **Audit default & credit (v1.1.9):** `$39` / `3900` integer cents, 72-hour turnaround, 100% credited within 30 days toward eligible standalone Calc/LogOps tools or toolboxes (evaluated outside quote math via `applyAuditCreditOutsideQuote`).
- **Tax & rounding:** `taxBps: 950` (9.50% LA CDTFA Reg 1521 parts-only tax; `$0` installation labor tax) using integer-cent `ROUND_HALF_UP` helpers (`divRoundHalfUp`, `calculateQuote`).
- **Safe DOM & CSP:** External ES modules and stylesheets under `/src/`; `textContent` and explicit DOM node creation (`replaceChildren`, `createElement`, `createElementNS`) only; zero `'unsafe-inline'`, zero inline `<script>`, zero inline `<style>`, zero `on*` / `style=` attributes.
- **Navigation & mobile action bar:** Single unified `<nav id="yrActionBar" class="yr-nav" aria-label="Primary">` mounted at the top of `<body>` across all 7 routes (`/`, `/catalog`, `/la`, `/hvac`, `/electrical`, `/plumbing`, `/portal`) with centered logo, icon controls (`Home`, `My Account` / `Lock Portal`, `Menu`, `Bag`), and `48×48px` minimum touch targets.
- **Light-mode palette parity:** Explicit `#F5F2EB` / `#E4E1D6` drafting-desk light background, `#FBF9F5` parchment cards, deep navy (`#1B365D`), muted teal (`#2C6E73`), forest green (`#4A7C59`), and conversion orange (`#F97316`).
- **Routes & redirects:** `/`, `/catalog`, `/la`, `/hvac`, `/electrical`, `/plumbing` (listed in `public/sitemap.xml`), plus local preview-gated `/portal` (`noindex, nofollow`, disallowed in `public/robots.txt`), and 301 redirect from `/los-angeles-trade-shops` to `/la` in `vercel.json`, `netlify.toml`, and Vite dev/preview middleware.

## Project Structure
```text
├── index.html, la/, hvac/, electrical/, plumbing/, catalog/, portal/   # Static HTML routes
├── src/
│   ├── core/core-engine.js          # Integer-cent quote, tax, audit credit & bag math
│   ├── data/catalog-data.js         # 10-tool catalog metadata & CSP-safe SVG icons
│   ├── engines/tool-engines.js      # 10 deterministic trade calculation engines
│   ├── modules/                     # Shared auth gate, bag drawer & DOM helpers
│   ├── pages/                       # Route controllers (app.js, catalog.js, portal.js)
│   └── styles/                      # Design tokens & component stylesheets
├── schemas/quote.schema.json        # JSON Schema Draft 2020-12 contract
├── public/                          # robots.txt, sitemap.xml & static media assets
└── tests/core-engine.test.mjs       # Node unit tests for engine, schema & 10 tools
```

## Scripts
- `npm run dev` — Start Vite dev server on `0.0.0.0:3000`
- `npm test` — Run deterministic unit tests (`node --test`)
- `npm run lint` — Type-check via `tsc --noEmit`
- `npm run build` — Build unbundled strict-CSP output into `dist/`
