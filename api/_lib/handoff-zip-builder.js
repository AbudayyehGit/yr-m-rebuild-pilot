import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { AI_ENABLED, DEFAULT_TAX_BPS, SCHEMA_VERSION } from '../../src/core/core-engine.js';
import { scrubFormulaString, slugifyShopName } from './http.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..', '..');

const FORBIDDEN_ZIP_ENTRY_RE = /(?:^|\/)(?:admin|api\/stripe-webhook|api\/charge-milestone-2|api\/create-checkout-session|\.env|node_modules|\.git)(?:\/|$|\.)/i;
const FORBIDDEN_CONTENT_RE = /\b(?:STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET|ADMIN_SECRET)\b/;

function assertAllowedZipEntry(entryPath, content) {
  if (FORBIDDEN_ZIP_ENTRY_RE.test(entryPath)) {
    throw new Error(`Blocked excluded path from handoff zip: ${entryPath}`);
  }
  if (typeof content === 'string' && FORBIDDEN_CONTENT_RE.test(content)) {
    throw new Error(`Blocked secret env reference from handoff zip: ${entryPath}`);
  }
}

function addSafeFile(zip, manifest, entryPath, content) {
  assertAllowedZipEntry(entryPath, content);
  zip.file(entryPath, content);
  manifest.push(entryPath);
}

function readLocalSourceSafe(relPath) {
  const resolved = path.resolve(ROOT_DIR, relPath);
  const allowedBase = path.resolve(ROOT_DIR, 'src') + path.sep;
  if (!resolved.startsWith(allowedBase)) {
    throw new Error(`Refused path outside src/: ${relPath}`);
  }
  return fs.readFileSync(resolved, 'utf8');
}

export async function buildHandoffZipBuffer(order) {
  const zip = new JSZip();
  const manifest = [];
  const shopName = scrubFormulaString(order.shopName || 'Contractor Shop', 80) || 'Contractor Shop';
  const shopSlug = slugifyShopName(shopName);
  const trade = scrubFormulaString(order.trade || 'Multi-Trade', 40) || 'Multi-Trade';

  const shopRules = {
    schema: SCHEMA_VERSION,
    aiEnabled: AI_ENABLED,
    orderId: order.orderId,
    sku: order.sku,
    shopName,
    shopSlug,
    trade,
    currency: 'USD',
    taxBps: DEFAULT_TAX_BPS,
    laborTaxable: false,
    handedOffAt: order.updatedAt || new Date().toISOString()
  };

  addSafeFile(zip, manifest, 'src/config/shop-rules.json', JSON.stringify(shopRules, null, 2) + '\n');
  addSafeFile(zip, manifest, 'src/core/core-engine.js', readLocalSourceSafe('src/core/core-engine.js'));
  addSafeFile(zip, manifest, 'src/engines/tool-engines.js', readLocalSourceSafe('src/engines/tool-engines.js'));
  addSafeFile(zip, manifest, 'src/styles/tokens.css', readLocalSourceSafe('src/styles/tokens.css'));
  addSafeFile(zip, manifest, 'src/styles/primitives.css', readLocalSourceSafe('src/styles/primitives.css'));

  const standalonePkg = {
    name: `trueshopcalc-${shopSlug}`,
    private: true,
    version: '1.0.0',
    type: 'module',
    scripts: {
      dev: 'vite --port=3000 --host=0.0.0.0',
      build: 'vite build',
      preview: 'vite preview'
    },
    devDependencies: {
      vite: '^8.0.0'
    }
  };
  addSafeFile(zip, manifest, 'package.json', JSON.stringify(standalonePkg, null, 2) + '\n');

  const standaloneVercel = {
    cleanUrls: true,
    trailingSlash: false,
    headers: [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }
        ]
      }
    ]
  };
  addSafeFile(zip, manifest, 'vercel.json', JSON.stringify(standaloneVercel, null, 2) + '\n');

  const standaloneNetlify = [
    '[build]',
    '  publish = "dist"',
    '  command = "npm run build"',
    '',
    '[[headers]]',
    '  for = "/*"',
    '  [headers.values]',
    '    X-Content-Type-Options = "nosniff"',
    '    Referrer-Policy = "strict-origin-when-cross-origin"',
    ''
  ].join('\n');
  addSafeFile(zip, manifest, 'netlify.toml', standaloneNetlify);

  const dockerfile = [
    'FROM node:22-alpine AS build',
    'WORKDIR /app',
    'COPY package*.json ./',
    'RUN npm ci',
    'COPY . .',
    'RUN npm run build',
    '',
    'FROM nginx:alpine',
    'COPY --from=build /app/dist /usr/share/nginx/html',
    'EXPOSE 80',
    ''
  ].join('\n');
  addSafeFile(zip, manifest, 'Dockerfile', dockerfile);

  const escHtml = (val) => String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  const safeShopHtml = escHtml(shopName);
  const safeTradeHtml = escHtml(trade);
  const safeOrderHtml = escHtml(order.orderId);

  const standaloneIndex = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `  <title>${safeShopHtml} — Trade Operations Workspace</title>`,
    '  <link rel="stylesheet" href="/src/styles/tokens.css" />',
    '  <link rel="stylesheet" href="/src/styles/primitives.css" />',
    '</head>',
    '<body>',
    '  <main class="tsc-canvas">',
    `    <h1>${safeShopHtml}</h1>`,
    `    <p>Trade profile: ${safeTradeHtml} · Order ${safeOrderHtml} · Integer-cent Reg 1521 math (AI_ENABLED = false).</p>`,
    '  </main>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
  addSafeFile(zip, manifest, 'index.html', standaloneIndex);

  const readmeDoc = [
    `# ${shopName} — Single-Tenant Trade Workspace`,
    '',
    `- **Order:** \`${order.orderId}\``,
    `- **Build SKU:** \`${order.sku}\``,
    `- **Trade Profile:** ${trade}`,
    `- **Engine Schema:** \`${SCHEMA_VERSION}\` (\`AI_ENABLED = false\`)`,
    '',
    '## Quick Start',
    '1. `npm install`',
    '2. `npm run dev`',
    '3. Deploy to Vercel, Netlify, or Docker (`Dockerfile`).',
    ''
  ].join('\n');
  addSafeFile(zip, manifest, 'README.md', readmeDoc);

  const handoffDoc = [
    '# Handoff Summary',
    '',
    `Delivered to **${shopName}** (${trade}).`,
    `- Milestone 1 & Milestone 2 settled (\`balance_due_cents = 0\`).`,
    '- Configuration lives in `src/config/shop-rules.json`.',
    '- Tax & quote math runs locally in integer cents with `ROUND_HALF_UP`.',
    ''
  ].join('\n');
  addSafeFile(zip, manifest, 'HANDOFF.md', handoffDoc);

  const rulebookDoc = [
    '# Calculation Rulebook',
    '',
    '- Integer-cent arithmetic only (`Number.isSafeInteger` guarded).',
    '- Rounding: `ROUND_HALF_UP` via `divRoundHalfUp`.',
    `- Default tax rate: \`${DEFAULT_TAX_BPS}\` bps (parts/materials taxable; installation labor $0 tax).`,
    '- Zero AI dependency (`AI_ENABLED = false`).',
    '- Confirm CDTFA Reg 1521 fixture vs. materials treatment with your CPA.',
    ''
  ].join('\n');
  addSafeFile(zip, manifest, 'RULEBOOK.md', rulebookDoc);

  const ownerKeysDoc = [
    '# Owner Environment Keys (Placeholders Only)',
    '',
    'This single-tenant workspace runs entirely in the browser with no required API keys.',
    'If you connect external services later, store keys strictly in your host environment:',
    '',
    '```env',
    'APP_URL=https://your-shop-domain.example',
    'OPTIONAL_WEBHOOK_ENDPOINT=',
    '```',
    ''
  ].join('\n');
  addSafeFile(zip, manifest, 'OWNER-KEYS.md', ownerKeysDoc);

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  return {
    buffer,
    filename: `trueshopcalc-${shopSlug}-handoff.zip`,
    manifest
  };
}
