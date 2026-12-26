# YouRadius.com (v1.1.9)

Responsive, strict same-origin CSP (`default-src 'self'; script-src 'self'; style-src 'self';`), zero-AI (`AI_ENABLED = false`), deterministic trade-shop quote engine for **YouRadius.com**.

## Core Guarantees
- **Brand & attribution:** `YouRadius.com` — built by **Joe**, Solutions Analyst & Application Developer (no last name in public storefront copy).
- **Framing:** `AI stays off by default — built on exact, step-by-step math` and `DIY Custom Quote Builder` for `3–10 truck` Los Angeles HVAC, electrical, and plumbing shops.
- **Audit default & credit (v1.1.9 reverted to $39):** `$39` / `3900` integer cents, 72-hour turnaround, 100% credited within 30 days toward standalone Calc/LogOps tools or toolboxes (evaluated outside quote math via `evaluateAuditCredit`).
- **Tax & rounding:** `taxBps: 950` (9.50% LA CDTFA Reg 1521 parts-only tax; `$0` installation labor tax) using integer-cent `ROUND_HALF_UP` helpers (`toCentsRoundHalfUp`, `divRoundHalfUp`, `computeMultiLineQuote`).
- **Safe DOM & CSP:** External `/app.js`, `/tokens.css`, and `/primitives.css`; `textContent` and explicit DOM node creation (`replaceChildren`, `createElement`) only; zero `'unsafe-inline'`, zero inline `<script>`, zero inline `<style>`, zero `on*` / `style=` attributes.
- **Navigation & mobile action bar:** Single unified `<nav id="yrActionBar" class="yr-nav" aria-label="Primary">` mounted at the top of `<body>` across all 5 routes (no top stage/debug banner, no `Responsive` / `Fit Stage` toggles, no duplicate nav bars, no numbered debug prefixes). Explicit root-relative routes (`/`, `/la`, `/hvac`, `/electrical`, `/plumbing`) with static labels (`Home`, `LA`, `HVAC`, `Electrical`, `Plumbing`), trailing-slash-normalized `aria-current="page"`, and flex-safe `48×48px` `#yrActionBar` / `.yr-nav-list` horizontal scroll on `<= 640px`.
- **Light-mode palette parity:** Explicit `#F5F2EB` sandstone `html, body` background, `#FBF9F5` parchment cards, deep navy (`#1B365D`), muted teal (`#2C6E73`), forest green (`#4A7C59`), and conversion orange (`#F97316`) across `tokens.css`, `primitives.css`, and all 5 HTML route meta tags (`color-scheme`, `theme-color`).
- **Routes & redirects:** `/`, `/la`, `/hvac`, `/electrical`, `/plumbing` (listed in `sitemap.xml`), plus 301 redirect from `/los-angeles-trade-shops` to `/la` in `vercel.json` and `netlify.toml`.

See `AI_STUDIO_HANDOFF.md`, `aistudio.project.json`, and `docs/design-system/UX_UI_DESIGN_SYSTEM.md` for full contract details.
