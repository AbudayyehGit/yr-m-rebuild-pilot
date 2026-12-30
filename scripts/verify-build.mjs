import fs from 'node:fs';
import path from 'node:path';
import { getAllCatalogItems, getCatalogItemBySku } from '../src/data/catalog-data.js';

const ROOT = process.cwd();
const TEXT_EXTS = new Set(['.html', '.js', '.mjs', '.ts', '.css', '.json', '.svg']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git', 'scripts']);
const BANNED_HEX_RE = /#(?:EA580C|F97316)/i;
const LEGACY_TERM_RE = new RegExp(['b', 'a', 'g'].join(''), 'i');
const SSOT_FILES = new Set(['src/core/core-engine.js', 'src/data/catalog-data.js']);
const SKU_LITERAL_RE = /TSC-(?:AUD|BLD|TOOL)-[A-Z0-9-]+/;
const SERVER_SECRET_RE = /\b(?:STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET|ADMIN_SECRET)\b/;
const HARDCODED_PRICE_RE = /\b(?:9900|4900|29750|59750|89750|59500|119500|179500)\b|\$(?:99|49|595|1195|1795)\b/;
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
  if (!rel.startsWith('api/') && !rel.startsWith('tests/') && SERVER_SECRET_RE.test(content)) {
    failures.push(`Server-only secret env var referenced outside api/ in ${rel}`);
  }
}

// Verify all 7 canonical API endpoints exist and uphold security invariants
const requiredApiEndpoints = [
  'api/session.js',
  'api/orders.js',
  'api/create-checkout-session.js',
  'api/stripe-webhook.js',
  'api/checkout-status.js',
  'api/charge-milestone-2.js',
  'api/handoff-zip.js',
  'api/sandbox-demo.js'
];
for (const ep of requiredApiEndpoints) {
  const full = path.join(ROOT, ep);
  if (!fs.existsSync(full)) {
    failures.push(`Missing required API endpoint: ${ep}`);
    continue;
  }
  const src = fs.readFileSync(full, 'utf8');
  if (HARDCODED_PRICE_RE.test(src)) {
    failures.push(`Hardcoded dollar price found in ${ep}`);
  }
}

const checkoutSrc = fs.readFileSync(path.join(ROOT, 'api/create-checkout-session.js'), 'utf8');
if (!checkoutSrc.includes('catalog-data.js')) {
  failures.push('api/create-checkout-session.js must import SSOT catalog-data.js');
}
const webhookSrc = fs.readFileSync(path.join(ROOT, 'api/stripe-webhook.js'), 'utf8');
if (!webhookSrc.includes('bodyParser: false') || !webhookSrc.includes('constructEvent')) {
  failures.push('api/stripe-webhook.js must disable bodyParser and verify webhook signature with constructEvent');
}
const m2Src = fs.readFileSync(path.join(ROOT, 'api/charge-milestone-2.js'), 'utf8');
if (!m2Src.includes('resolveActor') || !m2Src.includes('isAdmin')) {
  failures.push('api/charge-milestone-2.js must gate access with resolveActor().isAdmin');
}
const zipSrc = fs.readFileSync(path.join(ROOT, 'api/handoff-zip.js'), 'utf8');
if (!zipSrc.includes('resolveActor') || !zipSrc.includes('HANDED_OFF') || !zipSrc.includes('balance_due_cents > 0')) {
  failures.push('api/handoff-zip.js must gate downloads on resolveActor, HANDED_OFF, and balance_due_cents === 0');
}
const zipBuilderSrc = fs.readFileSync(path.join(ROOT, 'api/_lib/handoff-zip-builder.js'), 'utf8');
if (!zipBuilderSrc.includes('FORBIDDEN_ZIP_ENTRY_RE') || !zipBuilderSrc.includes('FORBIDDEN_CONTENT_RE')) {
  failures.push('api/_lib/handoff-zip-builder.js must enforce zip entry and secret exclusion guards');
}

// Verify Vite dev/preview middleware mounts all 8 API routes
const viteSrc = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
for (const route of [
  '/api/session',
  '/api/orders',
  '/api/create-checkout-session',
  '/api/stripe-webhook',
  '/api/checkout-status',
  '/api/charge-milestone-2',
  '/api/handoff-zip',
  '/api/sandbox-demo'
]) {
  if (!viteSrc.includes(route)) {
    failures.push(`vite.config.ts missing middleware route: ${route}`);
  }
}

// Verify vercel.json does not hijack /api/* paths with an SPA fallback
const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
if (Array.isArray(vercelCfg.rewrites)) {
  for (const rw of vercelCfg.rewrites) {
    if (rw.source === '/(.*)' || rw.source === '/:path*') {
      failures.push(`vercel.json catch-all rewrite "${rw.source}" would shadow /api/* endpoints`);
    }
  }
  const hasApiPassthrough = vercelCfg.rewrites.some((rw) => rw.source === '/api/(.*)' && rw.destination === '/api/$1');
  if (!hasApiPassthrough) {
    failures.push('vercel.json must include explicit /api/(.*) -> /api/$1 rewrite');
  }
} else {
  failures.push('vercel.json missing rewrites array for /api/(.*)');
}

// Verify SSOT SKU integrity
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

// Verify HTML hygiene & data-sku validity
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

// Verify src/ UI invariants (SSOT #C2410C, <kbd> + pointer: coarse hide rule, altKey preventDefault, tabular-nums)
const srcFiles = files.filter((f) => path.relative(ROOT, f).replace(/\\/g, '/').startsWith('src/'));
let hasKbdUsageInSrc = false;
let hasPointerCoarseKbdHide = false;
let hasTabularNumsCss = false;
let hasTabularNumsMarkup = false;

for (const srcFile of srcFiles) {
  const rel = path.relative(ROOT, srcFile).replace(/\\/g, '/');
  const content = fs.readFileSync(srcFile, 'utf8');
  if (BANNED_HEX_RE.test(content)) {
    failures.push(`SSOT violation: banned hex (#EA580C/#F97316) found in ${rel}`);
  }
  if (/\.(?:js|mjs|ts)$/.test(rel)) {
    if (/createElement\(\s*['"]kbd['"]\s*\)|<kbd\b/i.test(content)) {
      hasKbdUsageInSrc = true;
    }
    if (content.includes('tsc-tabular-nums') || content.includes('tabular-nums')) {
      hasTabularNumsMarkup = true;
    }
    if (content.includes('altKey')) {
      // Verify altKey shortcut branches call preventDefault()
      const altMatchIdx = content.indexOf('if (event.altKey');
      const altWindow = altMatchIdx !== -1 ? content.slice(altMatchIdx, altMatchIdx + 450) : content;
      if (!/preventDefault\s*\(/.test(altWindow)) {
        failures.push(`altKey shortcut handler missing preventDefault() in ${rel}`);
      }
    }
  }
  if (rel.endsWith('.css')) {
    if (/pointer:\s*coarse[\s\S]*?kbd[\s\S]*?display:\s*none\s*!important/i.test(content)) {
      hasPointerCoarseKbdHide = true;
    }
    if (/font-variant-numeric:\s*tabular-nums/i.test(content)) {
      hasTabularNumsCss = true;
    }
  }
}

if (!hasKbdUsageInSrc) {
  failures.push('src/ missing <kbd> shortcut badge elements');
}
if (!hasPointerCoarseKbdHide) {
  failures.push('src/ CSS missing @media (max-width: 767px), (pointer: coarse) { kbd { display: none !important; } } rule');
}
if (!hasTabularNumsCss || !hasTabularNumsMarkup) {
  failures.push('src/ missing tabular-nums CSS or tsc-tabular-nums numeric readout bindings');
}

if (failures.length > 0) {
  console.error('verify-build FAILED:\n' + failures.map((f) => ` - ${f}`).join('\n'));
  process.exit(1);
}

console.log(`verify-build PASS: ${files.length} text files scanned, ${seenSkus.size} unique SSOT SKUs, ${requiredApiEndpoints.length} API endpoints, src/ tokens/shortcuts/tabular-nums, auth gates, zip exclusions, and vercel.json verified.`);
