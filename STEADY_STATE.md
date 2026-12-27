# YouRadius.com — Steady-State Baseline (2026-12-27)

Verified clean baseline ready to push to `main` targeting `yr-m-rebuild-pilot.vercel.app`.

## SSOT & Runtime Invariants
- Brand: `YouRadius.com`
- Attribution: `Joe` (Solutions Analyst & Application Developer)
- Core offer: `$49 Sheet & Quote Audit` (72-hour turnaround; 100% credited within 30 days)
- Builder name: `DIY Custom Quote Builder`
- AI flag: `data-ai-enabled="false"` on all 12 HTML routes (`AI_ENABLED = false` in JS modules)
- Light-mode tokens (`assets/css/tokens.css`): `#F5F2EB`, `#FBF9F5`, `#1B365D`, `#4A7C59`, `#F97316`, `#D6D0C4`
- Math: Integer-cent rounding across `assets/js/shop-core.js`, `assets/js/catalog-headless.js`, and all calculators

## Key Entry Points
- Storefront & routes: `index.html`, `la.html`, `hvac.html`, `electrical.html`, `plumbing.html`, `portal.html`, `admin.html`
- Calculators: `tools/quote-builder.html`, `tools/hvac-calc.html`, `tools/electrical-calc.html`, `tools/plumbing-calc.html`, `tools/logops-toolbox.html`
- Shared data/runtime: `STARTER_DATA.json` (7 LA corridors, 6 SKUs), `assets/css/tokens.css`, `assets/css/primitives.css`, `assets/js/shop-core.js`
- Unstyled drop-in catalog: `catalog-embed.html` + `assets/js/catalog-headless.js`
- Hosting & checks: `vercel.json` (`cleanUrls: true`), `scripts/verify-build.mjs`, `scripts/verify-ui.mjs` (`npm run verify`)

## Persistence Boundary
- `localStorage` keys: `yr_audit_queue` (audit intake/admin queue) and `yr_bag` (client-side catalog bag)
- No backend intake endpoint is connected in this baseline.
- `public/assets/aistudio/` retains the 3 uploaded reference screenshots only (no duplicate HTML/CSS/JS files).
- `.github/workflows/verify.yml` and `ui-guard.yml` were not uploaded in this workspace.
