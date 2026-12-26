# ServiceQuote Lite -> YouRadius.com v1.1.9 Port Spec

## Included in Flattened Patch
- `src__core-engine.js` -> remap to `src/core-engine.js`
  - `AI_ENABLED = false`
  - `divRoundHalfUp` (integer-cent ROUND_HALF_UP)
  - `assertSafeInt` (`Number.isSafeInteger` guards)
  - `validateQuoteInputs` & `calculateQuote` with `lastValidState` preservation
  - `applyAuditCreditOutsideQuote` ($39 / 3900 cents, 30-day credit strictly outside quote/tax math)
- `quote.schema.json` -> `youradius.quote.v1.1.9` contract (`taxBps: 950`, `auditCreditCents: 3900`)
- `vercel.json` & `netlify.toml` -> strict same-origin CSP + 301 redirect `/los-angeles-trade-shops` -> `/la`
- `sitemap.xml` -> all 5 routes (`/`, `/la`, `/hvac`, `/electrical`, `/plumbing`)

## Excluded from Customer Storefront
- Do NOT import `docs/binder-05-to-08/`, `docs/chapters/`, or `packages/ga8-export-manifest.json` into the YouRadius.com storefront repo.
