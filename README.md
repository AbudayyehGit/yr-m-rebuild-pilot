# TrueShopCalc

Trade quoting, dispatch, and shop-ops browser tools for 3–10 truck Los Angeles HVAC, electrical, and plumbing contractors, built with strict same-origin CSP (`default-src 'self'; script-src 'self'; style-src 'self';`) and zero AI (`AI_ENABLED = false`).

## Core Guarantees
- **Brand & attribution:** `TrueShopCalc` — built by **Joe**, Solutions & QA Developer (no last name in public storefront copy).
- **16-Tool Pricing Menu (`/catalog`):** All 16 browser tools are ordered by demand rank (1–16) with Ranks 1–3 highlighted as **Core Shop Essentials**, filtered by trade (`Multi-Trade`, `HVAC`, `Electrical`, `Plumbing`, plus full-width `All Tools` reset button below) and sortable by `Default`, `Price: Low to High`, or `Price: High to Low`.
- **Flat Tier Pricing:**
  - **Flagship (5 tools):** `$199.00` each (Ranks 1, 2, 3, 5, 9)
  - **Trade & Compliance (6 tools):** `$149.00` each (Ranks 4, 6, 8, 10, 11, 13)
  - **Field & Calc (5 tools):** `$129.00` each (Ranks 7, 12, 14, 15, 16)
- **Founder Special, Audit & Multi-Tool Discount:** Checking the **$49.00 Founder Credit** applies a `$49.00` credit to **orders containing tools only** (not audit-only). The standalone **Sheet & Quote Audit** is **$99.00** (limit 1 per cart) and includes a **$49.00** Founder Credit toward any tool purchase within 30 days. For each tool after the first tool in the cart, an additional **5% discount** is applied to the **total of the entire purchase** using integer-cent `ROUND_HALF_UP` arithmetic (2 tools = 5%, 3 tools = 10%, 4 tools = 15%, ..., 6+ tools = 25% max).
- **Tax & rounding:** `taxBps: 950` (9.50% LA CDTFA Reg 1521 parts-only tax; `$0.00` installation labor tax) using integer-cent `ROUND_HALF_UP` arithmetic (`divRoundHalfUp`, `calculateQuote`) with `Number.isSafeInteger` guards.
- **Safe DOM & CSP:** External ES modules and stylesheets under `/src/`; `textContent` and explicit DOM node creation (`replaceChildren`, `createElement`, `createElementNS`) only; zero inline `<script>`, zero inline `<style>`, zero `on*` / `style=` attributes, zero `innerHTML`, zero `window.alert` / `window.open`.
- **UI & palette:** Light-mode only (`#F5F2EB` background, `#1B365D` navy text, `#4A7C59` forest green, `#C2410C` burnt-orange primary CTAs), WCAG 2.2 AA contrast, minimum `48×48px` touch targets, sticky header (`z-index: 80`) visible above the Cart drawer and Build Summary Bar, and local preview-gated `/portal` (`noindex, nofollow`).
- **Routes & redirects:** `/`, `/catalog`, `/la`, `/hvac`, `/electrical`, `/plumbing`, `/examples` (listed in `public/sitemap.xml`), plus gated `/portal` (disallowed in `public/robots.txt`) and `/admin`, and 301 redirect from `/los-angeles-trade-shops` to `/la`.

## Project Structure
```text
├── index.html, la/, hvac/, electrical/, plumbing/, examples/, catalog/, portal/, admin/
├── src/
│   ├── core/core-engine.js          # Integer-cent quote, tax, PRICING_TIERS & audit credit math
│   ├── data/catalog-data.js         # 16-tool demand-sorted pricing table (ranks 1–16) & previews
│   ├── engines/                     # tool-engines.js (16 calculators) & workbench-engines.js (Quote/Dispatch/Costing)
│   ├── modules/                     # ergonomic-controls, shop-workbench, catalog-tool-card, cart-ui, auth-gate, dom-helpers
│   ├── pages/                       # Route controllers (app.js, catalog.js, portal.js, admin.js)
│   └── styles/                      # tokens.css & primitives.css
├── schemas/quote.schema.json        # JSON Schema Draft 2020-12 contract (4900c credit / 9900c audit)
├── public/
│   ├── assets/brand/                # Condensed transparent brand logo (trueshopcalc-logo.png)
│   ├── assets/aistudio/             # Hub trade proof photos
│   ├── assets/tool-previews/        # 16 unique cropped live tool interface previews (PNG)
│   ├── robots.txt
│   └── sitemap.xml
└── tests/core-engine.test.mjs       # Node unit, API & SSOT tests (15 tests)
```

## Scripts
- `npm run dev` — Start Vite dev server on `0.0.0.0:3000`
- `npm test` — Run unit and SSOT tests (`node --test`)
- `npm run lint` — Type-check via `tsc --noEmit`
- `npm run build` — Build unbundled strict-CSP output into `dist/`
