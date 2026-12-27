import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

const requiredFiles = [
  "AGENTS.md",
  "SETUP_ORDER.md",
  "STARTER_DATA.json",
  "vercel.json",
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
  "assets/css/tokens.css",
  "assets/css/primitives.css",
  "assets/js/shop-core.js",
];

let failed = false;

for (const rel of requiredFiles) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    console.error(`[verify-build] MISSING: ${rel}`);
    failed = true;
  }
}

// Check STARTER_DATA.json is valid JSON with corridors
try {
  const starter = JSON.parse(fs.readFileSync(path.join(root, "STARTER_DATA.json"), "utf8"));
  if (!Array.isArray(starter.corridors) || starter.corridors.length === 0) {
    console.error("[verify-build] STARTER_DATA.json missing non-empty corridors array");
    failed = true;
  }
  if (starter.aiEnabled !== false) {
    console.error("[verify-build] STARTER_DATA.json aiEnabled must be false");
    failed = true;
  }
  if (!Array.isArray(starter.catalog) || starter.catalog.length === 0) {
    console.error("[verify-build] STARTER_DATA.json missing non-empty catalog array");
    failed = true;
  } else {
    for (const item of starter.catalog) {
      if (!item.sku || !item.name || !Number.isInteger(item.priceCents) || item.priceCents <= 0) {
        console.error(`[verify-build] Invalid catalog entry: ${JSON.stringify(item)}`);
        failed = true;
      }
      const routeFile = String(item.route || "").split("#")[0].split("?")[0];
      if (!routeFile || !fs.existsSync(path.resolve(root, routeFile))) {
        console.error(`[verify-build] Broken catalog route in STARTER_DATA.json: ${item.route}`);
        failed = true;
      }
    }
  }
} catch (err) {
  console.error(`[verify-build] Invalid STARTER_DATA.json: ${err.message}`);
  failed = true;
}

// Check relative href/src/import links inside every HTML route resolve on disk
const htmlRoutes = requiredFiles.filter((f) => f.endsWith(".html"));
for (const rel of htmlRoutes) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) continue;
  const html = fs.readFileSync(full, "utf8");
  const dir = path.dirname(full);
  const refs = new Set();
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) refs.add(m[1]);
  for (const m of html.matchAll(/from\s+"([^"]+)"/g)) refs.add(m[1]);

  for (const ref of refs) {
    if (/^(https?:|mailto:|tel:|#)/.test(ref)) continue;
    const cleanRef = ref.split("#")[0].split("?")[0];
    if (!cleanRef) continue;
    const resolved = path.resolve(dir, cleanRef);
    if (!fs.existsSync(resolved)) {
      console.error(`[verify-build] BROKEN LINK in ${rel}: ${ref}`);
      failed = true;
    }
  }
}

// Check dist/ outputs if build has run
const distDir = path.join(root, "dist");
if (fs.existsSync(distDir)) {
  for (const rel of [...htmlRoutes, "assets/css/tokens.css", "assets/css/primitives.css", "assets/js/shop-core.js", "STARTER_DATA.json"]) {
    if (!fs.existsSync(path.join(distDir, rel))) {
      console.error(`[verify-build] MISSING IN dist/: ${rel}`);
      failed = true;
    }
  }
}

if (failed) {
  process.exit(1);
}
console.log(`[verify-build] OK (${requiredFiles.length} core files & all relative links verified)`);
