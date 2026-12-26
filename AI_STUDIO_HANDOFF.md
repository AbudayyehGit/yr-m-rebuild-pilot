# YouRadius.com — AI Studio Handoff & Lock Contract (v1.1.9)

## Protected Intent (Do Not Alter Without Explicit Request)
- **Brand spelling & attribution:** `YouRadius.com` (never split into spaced words). Attribute public storefront/role copy to `Joe` (no last name in public storefront copy) as `Solutions Analyst & Application Developer`.
- **Framing:** `AI stays off by default — built on exact, step-by-step math` and `DIY Custom Quote Builder` for `3–10 truck` Los Angeles HVAC, electrical, and plumbing shops.
- **Action bar & top menu hygiene:** Single unified `<nav id="yrActionBar" class="yr-nav" aria-label="Primary">` mounted at the top of `<body>` across all 5 HTML routes (zero duplicate nav bars, zero top stage/debug banner, zero `Responsive` / `Fit Stage` toggles, zero numbered section/debug prefixes). All nav links use explicit root-relative routes (`/`, `/la`, `/hvac`, `/electrical`, `/plumbing`) with static labels (`Home`, `LA`, `HVAC`, `Electrical`, `Plumbing`), trailing-slash-normalized `aria-current="page"` matching, and zero appended route-suffix artifacts. Keep `#yrActionBar` and `.yr-nav-list` flex-safe (`min-width: 0`, `max-width: 100%`, `white-space: nowrap`, `48x48px` minimum touch targets, no parent `overflow: hidden` clipping, horizontal scroll on `<= 640px`).
- **Audit default & credit (v1.1.9 reverted to $39):** `$39` / `3900` integer cents, 72-hour turnaround, 100% credited within 30 days toward standalone Calc/LogOps tools or toolboxes, evaluated outside quote math via `evaluateAuditCredit`.
- **Zero-AI deterministic posture:** `aiEnabled: false` (`AI_ENABLED = false`) in `quote.schema.json` and `src/core-engine.js`; integer-cent `ROUND_HALF_UP` math (`toCentsRoundHalfUp`, `divRoundHalfUp`, `computeMultiLineQuote`); `taxBps: 950` (9.50% LA CDTFA Reg 1521 parts-only tax; $0 installation labor tax). Zero `0.095` float multiplication anywhere.
- **Strict same-origin CSP:** No `'unsafe-inline'` in `vercel.json` or `netlify.toml`; enforce `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, and 301 permanent redirect from `/los-angeles-trade-shops` to `/la`.
- **Safe DOM sinks (`app.js`):** Render exclusively via `textContent` and explicit DOM node creation (`replaceChildren`, `createElement`). Zero `innerHTML`, `outerHTML`, `document.write`, `eval`, or inline `on*` / `style=` injection.
- **High-contrast light mode only (no dark mode):** Explicitly set `html, body`, `.stage-wrapper`, and `.yr-canvas` to sandstone (`#F5F2EB`) with parchment (`#FBF9F5`) card surfaces, deep navy (`#1B365D`), muted teal (`#2C6E73`), forest green (`#4A7C59`), and conversion orange (`#F97316`), plus `<meta name="color-scheme" content="light only" />` and `<meta name="theme-color" content="#F5F2EB" />` on all 5 HTML routes so no grey fallback background appears.

## Batch 1 Files (Root & Engine)
1. `AI_STUDIO_HANDOFF.md`
2. `aistudio.project.json`
3. `quote.schema.json`
4. `app.js`
5. `tokens.css`
6. `primitives.css`
7. `vercel.json`
8. `netlify.toml`
9. `src/core-engine.js`

## Batch 2 Alignment Expectations
Batch 2 consumes Batch 1 tokens, primitives, schema, and `app.js` / `src/core-engine.js` contracts across:
- `index.html`
- `la/index.html`
- `hvac/index.html`
- `electrical/index.html`
- `plumbing/index.html`
- `sitemap.xml`
- `README.md`
- `docs/design-system/UX_UI_DESIGN_SYSTEM.md`

All Batch 2 HTML pages must link `/tokens.css`, `/primitives.css`, and `/app.js` with zero inline `<script>`, zero inline `<style>`, zero `on*` attributes, and zero `style=` attributes.
