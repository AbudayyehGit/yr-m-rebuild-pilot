import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

const routes = [
  "index.html",
  "la.html",
  "hvac.html",
  "electrical.html",
  "plumbing.html",
  "portal.html",
  "admin.html",
  "tools/quote-builder.html",
  "tools/hvac-calc.html",
  "tools/electrical-calc.html",
  "tools/plumbing-calc.html",
  "tools/logops-toolbox.html",
];

const requiredTokens = ["#F5F2EB", "#FBF9F5", "#1B365D", "#4A7C59", "#F97316"];
const forbiddenStrings = ["You Radius dot com", "Tailormaker", "Buildmaker"];

let failed = false;

// Validate light-mode CSS tokens
const tokensPath = path.join(root, "assets/css/tokens.css");
if (!fs.existsSync(tokensPath)) {
  console.error("[verify-ui] Missing assets/css/tokens.css");
  failed = true;
} else {
  const tokens = fs.readFileSync(tokensPath, "utf8");
  for (const hex of requiredTokens) {
    if (!tokens.toUpperCase().includes(hex)) {
      console.error(`[verify-ui] Missing required CSS token ${hex} in assets/css/tokens.css`);
      failed = true;
    }
  }
}

// Validate shop-core exports & hooks
const shopCorePath = path.join(root, "assets/js/shop-core.js");
if (!fs.existsSync(shopCorePath)) {
  console.error("[verify-ui] Missing assets/js/shop-core.js");
  failed = true;
} else {
  const core = fs.readFileSync(shopCorePath, "utf8");
  for (const req of ["export const AI_ENABLED = false", "export const toCents", "export const formatUSD", "yr_audit_queue", "yrBound"]) {
    if (!core.includes(req)) {
      console.error(`[verify-ui] Missing required shop-core.js contract: ${req}`);
      failed = true;
    }
  }
}

// Validate every HTML route against AGENTS.md invariants
for (const rel of routes) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    console.error(`[verify-ui] Missing route: ${rel}`);
    failed = true;
    continue;
  }
  const html = fs.readFileSync(full, "utf8");

  if (!html.includes('data-ai-enabled="false"')) {
    console.error(`[verify-ui] ${rel} missing data-ai-enabled="false"`);
    failed = true;
  }
  if (!html.includes('class="yr-theme-light"')) {
    console.error(`[verify-ui] ${rel} missing class="yr-theme-light"`);
    failed = true;
  }
  if (!html.includes("YouRadius.com")) {
    console.error(`[verify-ui] ${rel} missing "YouRadius.com" brand attribution`);
    failed = true;
  }
  for (const bad of forbiddenStrings) {
    if (html.toLowerCase().includes(bad.toLowerCase())) {
      console.error(`[verify-ui] ${rel} contains forbidden string: "${bad}"`);
      failed = true;
    }
  }
}

// Verify key storefront/offer/builder copy invariants across routes
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
const laHtml = fs.readFileSync(path.join(root, "la.html"), "utf8");
const portalHtml = fs.readFileSync(path.join(root, "portal.html"), "utf8");
const qbHtml = fs.readFileSync(path.join(root, "tools/quote-builder.html"), "utf8");

if (!indexHtml.includes("Joe") || !laHtml.includes("Joe")) {
  console.error('[verify-ui] Storefront routes index.html / la.html must credit "Joe"');
  failed = true;
}
if (!portalHtml.includes("$49 Sheet &amp; Quote Audit") || !portalHtml.includes("72-hour") || !portalHtml.includes("30 days")) {
  console.error('[verify-ui] portal.html missing "$49 Sheet & Quote Audit" 72h / 30-day credit terms');
  failed = true;
}
if (!qbHtml.includes("DIY Custom Quote Builder")) {
  console.error('[verify-ui] tools/quote-builder.html missing "DIY Custom Quote Builder" heading');
  failed = true;
}

if (failed) {
  process.exit(1);
}
console.log(`[verify-ui] OK (${routes.length} routes, light-mode tokens, brand/offer copy, and shop-core contracts verified)`);
