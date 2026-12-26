# UX/UI Design System Integration — YouRadius.com (`YR-Master-Rebuild-v1.1.9`)

**Status:** Responsive + Strict Same-Origin CSP Enforced (v1.1.9 · Synced `$39` / `3900` Integer Cents)
**Deterministic Posture:** `AI_ENABLED = false` (`AI stays off by default — built on exact, step-by-step math`); integer-cent math (`ROUND_HALF_UP`); `textContent`-only DOM rendering.

## Color & Surface Hierarchy (Light Mode Only)
- **Dominant Surfaces (60%):** Sandstone canvas (`#F5F2EB`) and parchment cards (`#FBF9F5`), recessed band (`#EAE4D7`), elevated inputs (`#FFFFFF`).
- **Structural Ink & Chrome (30%):** Deep navy (`#1B365D` / `#10243E`) and muted teal (`#2C6E73`).
- **Functional Accents (10%):** Forest green (`#4A7C59`) for primary nav and verified status; conversion orange (`#F97316`) for high-contrast CTAs and active states.

## Brand, Layout & CSP Rules
- **Attribution & framing:** `YouRadius.com` — Joe, `Solutions Analyst & Application Developer` (`DIY Custom Quote Builder` for `3–10 truck` Los Angeles HVAC, electrical, and plumbing shops).
- High-contrast **light mode only** (`color-scheme: light only`); explicit `#F5F2EB` sandstone `html, body` background and `#FBF9F5` parchment cards across `tokens.css`, `primitives.css`, and `<meta name="theme-color" content="#F5F2EB" />` on all 5 HTML routes; zero dark mode styles.
- Responsive mobile-first grids capped at `980px` desktop canvas width (`min-height: 1745px` at `>= 980px`), with zero top stage/debug banner and zero `Responsive` / `Fit Stage` toggles.
- Single unified `<nav id="yrActionBar" class="yr-nav" aria-label="Primary">` mounted at the top of `<body>` across all 5 HTML routes (zero duplicate nav bars, zero numbered section/debug prefixes); preserve `#yrActionBar` and `.yr-nav-list` flex safety (`min-width: 0`, `max-width: 100%`, `white-space: nowrap`, `48×48px` minimum touch targets, no parent `overflow: hidden` clipping, `overflow-x: auto; -webkit-overflow-scrolling: touch` on `<= 640px`).
- All navigation links use explicit root-relative routes (`/`, `/la`, `/hvac`, `/electrical`, `/plumbing`) and static labels (`Home`, `LA`, `HVAC`, `Electrical`, `Plumbing`) with trailing-slash-normalized `aria-current="page"`.
- All HTML pages (`/`, `/la`, `/hvac`, `/electrical`, `/plumbing`, listed in `sitemap.xml`) link `/tokens.css`, `/primitives.css`, and `/app.js`.
- 301 permanent redirect enforced from `/los-angeles-trade-shops` to `/la` in `vercel.json` and `netlify.toml`.
- Zero inline `<script>`, zero inline `<style>`, zero `on*` event handlers, and zero `style=` attributes.
- `src/core-engine.js` remains isolated from DOM rendering; `$39` (`3900` cents) 72-hour audit credit is evaluated outside quote math within a 30-day window.
