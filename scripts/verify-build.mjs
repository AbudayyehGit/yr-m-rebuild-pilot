import fs from 'node:fs';
import path from 'node:path';
import { getAllCatalogItems, getCatalogItemBySku } from '../src/data/catalog-data.js';

const ROOT = process.cwd();
const TEXT_EXTS = new Set(['.html', '.js', '.mjs', '.ts', '.css', '.json', '.svg']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git', 'scripts']);
const BANNED_HEX_RE = /#(?:EA580C|F97316)/i;
const LEGACY_TERM_RE = new RegExp(['b', 'a', 'g'].join(''), 'i');
const SSOT_FILES = new Set(['src/core/core-engine.js', 'src/data/catalog-data.js']);
const SKU_LITERAL_RE = /YR-(?:AUD|BLD|TOOL)-[A-Z0-9-]+/;
const SERVER_SECRET_RE = /\b(?:STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET)\b/;
const HARDCODED_PRICE_RE = /\b(?:4900|29750|59750|89750|59500|119500|179500)\b|\$(?:49|595|1195|1795)\b/;
const failures = [];

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (TEXT_EXTS.has(path.extname(entry.name).toLowerCase())) out.push(full);
  }
  return out;
}

const files = walk(ROOT);
const htmlFiles = files.filter((f) => f.endsWith('.html'));

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  if (rel !== 'bun.lock' && LEGACY_TERM_RE.test(content)) {
    failures.push(`Legacy term found in ${rel}`);
  }
  if (BANNED_HEX_RE.test(content)) {
    failures.push(`Banned orange hex (#EA580C/#F97316) found in ${rel}`);
  }
  if (/\.(?:js|mjs|ts)$/.test(rel) && !rel.startsWith('tests/') && !SSOT_FILES.has(rel) && SKU_LITERAL_RE.test(content)) {
    failures.push(`Duplicate/ad hoc SKU literal outside SSOT in ${rel}`);
  }
  if (/\.(?:html|js|mjs|ts)$/.test(rel) && /\sstyle=["']/i.test(content)) {
    failures.push(`Inline style attribute found in ${rel}`);
  }
  if (!rel.startsWith('api/') && SERVER_SECRET_RE.test(content)) {
    failures.push(`Server-only Stripe env var referenced outside api/ in ${rel}`);
  }
}

const requiredApiEndpoints = ['api/create-checkout-session.js', 'api/stripe-webhook.js'];
for (const ep of requiredApiEndpoints) {
  const full = path.join(ROOT, ep);
  if (!fs.existsSync(full)) {
    failures.push(`Missing required Stripe endpoint: ${ep}`);
    continue;
  }
  const src = fs.readFileSync(full, 'utf8');
  if (!src.includes('catalog-data.js')) {
    failures.push(`Endpoint ${ep} must import SSOT catalog-data.js`);
  }
  if (HARDCODED_PRICE_RE.test(src)) {
    failures.push(`Hardcoded dollar price found in ${ep}`);
  }
}

const allItems = getAllCatalogItems();
const seenSkus = new Set();
for (const item of allItems) {
  if (!item.sku || typeof item.sku !== 'string') {
    failures.push(`SSOT item missing sku: ${item.id}`);
    continue;
  }
  if (seenSkus.has(item.sku)) {
    failures.push(`Duplicate SSOT sku: ${item.sku}`);
  }
  seenSkus.add(item.sku);
  for (const field of ['amountCents', 'regularCents', 'depositCents', 'balanceCents']) {
    if (!Number.isSafeInteger(item[field])) {
      failures.push(`SSOT item ${item.sku} missing integer ${field}`);
    }
  }
}

for (const htmlFile of htmlFiles) {
  const rel = path.relative(ROOT, htmlFile).replace(/\\/g, '/');
  const html = fs.readFileSync(htmlFile, 'utf8');
  if (/\sstyle=/i.test(html)) {
    failures.push(`Inline style attribute found in ${rel}`);
  }
  for (const match of html.matchAll(/data-sku="([^"]+)"/g)) {
    if (!getCatalogItemBySku(match[1])) {
      failures.push(`Invalid data-sku="${match[1]}" in ${rel}`);
    }
  }
}

if (failures.length > 0) {
  console.error('verify-build FAILED:\n' + failures.map((f) => ` - ${f}`).join('\n'));
  process.exit(1);
}

console.log(`verify-build PASS: ${files.length} text files scanned, ${seenSkus.size} unique SSOT SKUs and ${requiredApiEndpoints.length} Stripe endpoints verified.`);
