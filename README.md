# YouRadius.com (v1.1.9)

Responsive, strict same-origin CSP (`default-src 'self'; script-src 'self'; style-src 'self';`), zero-AI (`AI_ENABLED = false`), deterministic trade-shop quote engine for **YouRadius.com**.

## Core Guarantees
- **Brand & attribution:** `YouRadius.com` — built by **Joe**, Solutions & QA Developer (no last name in public storefront copy).
- **Framing:** Header badge `$0/mo. Unlimited Techs • 72h Audit Credited to Tool` with `AI_ENABLED = false` (`DIY Custom Quote Builder` for `3–10 truck` Los Angeles HVAC, electrical, and plumbing shops).
- **Audit default & credit (v1.1.9 reverted to $39):** `$39` / `3900` integer cents, 72-hour turnaround, 100% credited within 30 days toward eligible standalone Calc/LogOps tools or toolboxes (evaluated outside quote math via `applyAuditCreditOutsideQuote`).
- **Tax & rounding:** `taxBps: 950` (9.50% LA CDTFA Reg 1521 parts-only tax; `$0` installation labor tax) using integer-cent `ROUND_HALF_UP` helpers (`divRoundHalfUp`, `calculateQuote`).
- **Safe DOM & CSP:** External `/app.js`, `/bag-ui.js`, `/auth-gate.js`, `/portal/portal.js`, `/tokens.css`, and `/primitives.css`; `textContent` and explicit DOM node creation (`replaceChildren`, `createElement`, `createElementNS`) only; zero `'unsafe-inline'`, zero inline `<script>`, zero inline `<style>`, zero `on*` / `style=` attributes.
- **Navigation & mobile action bar:** Single unified `<nav id="yrActionBar" class="yr-nav" aria-label="Primary">` mounted at the top of `<body>` across all 6 routes (`/`, `/la`, `/hvac`, `/electrical`, `/plumbing`, `/portal`) with centered logo, icon controls (`Home`, `My Account` / `Lock Portal`, `Menu`, `Bag`), and `48×48px` minimum touch targets.
- **Light-mode palette parity:** Explicit `#F5F2EB` sandstone `html, body` background, `#FBF9F5` parchment cards, deep navy (`#1B365D`), muted teal (`#2C6E73`), forest green (`#4A7C59`), and conversion orange (`#F97316`) across `tokens.css`, `primitives.css`, and all 6 HTML route meta tags (`color-scheme`, `theme-color`).
- **Routes & redirects:** `/`, `/la`, `/hvac`, `/electrical`, `/plumbing` (listed in `sitemap.xml`), plus local mock-gated `/portal` (`noindex, nofollow`), and 301 redirect from `/los-angeles-trade-shops` to `/la` in `vercel.json` and `netlify.toml`.
