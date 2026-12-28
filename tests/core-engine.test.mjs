import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  AUDIT_ITEM,
  BUNDLE_PRICING,
  divRoundHalfUp,
  computeLaborCents,
  computeTaxCents,
  calculateQuote,
  applyAuditCreditOutsideQuote,
  createEmptyBag,
  addItemToBag,
  removeItemFromBag,
  toggleToolInBag,
  computeBuildBundleSummary
} from '../src/core/core-engine.js';
import {
  TOOL_CATALOG,
  TOOL_PACK_3_PRICE_CENTS,
  TOOL_PACK_5_PRICE_CENTS,
  TOOL_FULL_SUITE_PRICE_CENTS,
  PACK_ITEMS
} from '../src/data/catalog-data.js';
import { TOOL_ENGINES } from '../src/engines/tool-engines.js';

test('core invariants match schema contract', () => {
  const schema = JSON.parse(fs.readFileSync(new URL('../schemas/quote.schema.json', import.meta.url), 'utf8'));
  assert.equal(AI_ENABLED, false);
  assert.equal(SCHEMA_VERSION, schema.properties.schema.const);
  assert.equal(DEFAULT_TAX_BPS, schema.properties.taxBps.default);
  assert.equal(DEFAULT_AUDIT_PRICE_CENTS, schema.properties.auditTracking.properties.auditCreditCents.const);
  assert.equal(DEFAULT_AUDIT_PRICE_CENTS, 4900);
});

test('divRoundHalfUp rounds halves away from zero', () => {
  assert.equal(divRoundHalfUp(5, 2), 3);
  assert.equal(divRoundHalfUp(4, 2), 2);
  assert.equal(divRoundHalfUp(1, 2), 1);
  assert.equal(divRoundHalfUp(-5, 2), -3);
  assert.throws(() => divRoundHalfUp(10, 0));
  assert.throws(() => divRoundHalfUp(1.5, 2));
});

test('computeLaborCents and computeTaxCents enforce integer-cent math', () => {
  assert.equal(computeLaborCents(90, 12000), 18000);
  assert.equal(computeTaxCents(148000, 950), 14060);
  assert.equal(computeTaxCents(192000, 950), 18240);
  assert.equal(computeTaxCents(164000, 950), 15580);
});

test('calculateQuote taxes parts only ($0 labor tax) and preserves last valid state', () => {
  const state = {
    schema: SCHEMA_VERSION,
    aiEnabled: false,
    currency: 'USD',
    taxBps: DEFAULT_TAX_BPS,
    rateCards: [{ id: 'hvac-std', trade: 'hvac', label: 'HVAC', laborRateCentsPerHour: 108621, dispatchFeeCents: 0 }],
    lineItems: [{ id: 'li-1', rateCardId: 'hvac-std', laborMinutes: 60, materialsCents: 148000 }]
  };
  const res = calculateQuote(state);
  assert.equal(res.ok, true);
  assert.deepEqual(res.totals, {
    laborCents: 108621,
    dispatchCents: 0,
    materialsCents: 148000,
    subtotalCents: 256621,
    taxCents: 14060,
    totalCents: 270681
  });

  const invalid = calculateQuote({ ...state, aiEnabled: true }, res.state);
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.totals, res.totals);
});

test('applyAuditCreditOutsideQuote keeps quote total unchanged ($49 credit)', () => {
  const active = applyAuditCreditOutsideQuote(69500, DEFAULT_AUDIT_PRICE_CENTS, true);
  assert.deepEqual(active, {
    quoteTotalCents: 69500,
    auditCreditAppliedCents: 4900,
    netInvoiceCents: 64600
  });
  const expired = applyAuditCreditOutsideQuote(69500, DEFAULT_AUDIT_PRICE_CENTS, false);
  assert.equal(expired.auditCreditAppliedCents, 0);
  assert.equal(expired.netInvoiceCents, 69500);
});

test('bag operations accumulate and remove items deterministically', () => {
  let bag = createEmptyBag();
  bag = addItemToBag(bag, AUDIT_ITEM);
  bag = addItemToBag(bag, AUDIT_ITEM);
  assert.equal(bag.itemCount, 2);
  assert.equal(bag.subtotalCents, 9800);
  bag = removeItemFromBag(bag, AUDIT_ITEM.id);
  assert.equal(bag.itemCount, 0);
  assert.equal(bag.subtotalCents, 0);
});

test('build bag bundle thresholds apply 3-tool $695, 5-tool $1,095, and full suite $1,595 caps', () => {
  let bag = createEmptyBag();
  const byId = (id) => TOOL_CATALOG.find((t) => t.id === id);

  // 2 tools: $299 + $249 = $548 (no cap)
  bag = toggleToolInBag(bag, byId('tool-01-pricebook-quoter'), true);
  bag = toggleToolInBag(bag, byId('tool-04-change-order-tm'), true);
  assert.equal(bag.subtotalCents, 54800);
  assert.equal(bag.savingsCents, 0);

  // 3 premium $299 tools: capped at $695
  let pack3 = createEmptyBag();
  pack3 = toggleToolInBag(pack3, TOOL_CATALOG[0], true);
  pack3 = toggleToolInBag(pack3, TOOL_CATALOG[1], true);
  pack3 = toggleToolInBag(pack3, TOOL_CATALOG[2], true);
  assert.equal(pack3.subtotalCents, 69500);
  assert.equal(pack3.bundle.bundleTier, 'three-tool');
  assert.equal(pack3.savingsCents, 89700 - 69500);

  // 3 budget $229 tools: $687 < $695 (never charge more than raw sum)
  let budget3 = createEmptyBag();
  budget3 = toggleToolInBag(budget3, byId('tool-12-hydronic-pipe-headloss'), true);
  budget3 = toggleToolInBag(budget3, byId('tool-13-conduit-fill-vdrop'), true);
  budget3 = toggleToolInBag(budget3, byId('tool-14-truck-stock-par'), true);
  assert.equal(budget3.subtotalCents, 68700);
  assert.equal(budget3.savingsCents, 0);

  // 5 tools (top 5): capped at $1,095
  let pack5 = createEmptyBag();
  for (let i = 0; i < 5; i += 1) {
    pack5 = toggleToolInBag(pack5, TOOL_CATALOG[i], true);
  }
  assert.equal(pack5.subtotalCents, 109500);
  assert.equal(pack5.bundle.bundleTier, 'five-tool');

  // All 16 tools: capped at $1,595
  let suite = createEmptyBag();
  for (const tool of TOOL_CATALOG) {
    suite = toggleToolInBag(suite, tool, true);
  }
  assert.equal(suite.subtotalCents, 159500);
  assert.equal(computeBuildBundleSummary(suite.items).bundleTier, 'full-suite');

  // Unchecking removes tool without duplicating
  suite = toggleToolInBag(suite, TOOL_CATALOG[0], false);
  assert.equal(suite.itemCount, 15);
});

test('all 16 catalog tools are ranked 1-16 with working engines and unique interface previews', () => {
  assert.equal(TOOL_CATALOG.length, 16);
  const seenImages = new Set();
  TOOL_CATALOG.forEach((tool, idx) => {
    assert.equal(tool.rank, idx + 1, `Unexpected rank for ${tool.id}`);
    const engine = TOOL_ENGINES[tool.id];
    assert.ok(engine, `Missing engine for ${tool.id}`);
    const defaults = Object.fromEntries(engine.fields.map((f) => [f.key, f.value]));
    const out = engine.compute(defaults);
    assert.ok(Array.isArray(out.rows) && out.rows.length > 0);
    assert.ok(typeof out.totalValue === 'string' && out.totalValue.length > 0);
    assert.ok(typeof out.badgeText === 'string' && out.badgeText.length > 0);

    assert.ok(typeof tool.image === 'string' && tool.image.length > 0, `Missing image for ${tool.id}`);
    assert.equal(seenImages.has(tool.image), false, `Duplicate image for ${tool.id}: ${tool.image}`);
    seenImages.add(tool.image);
    assert.ok(typeof tool.imageAlt === 'string' && tool.imageAlt.length > 0, `Missing imageAlt for ${tool.id}`);
    assert.ok(typeof tool.caption === 'string' && tool.caption.length > 0, `Missing caption for ${tool.id}`);
    const diskRel = tool.image.startsWith('/assets/')
      ? `../public${tool.image}`
      : `..${tool.image}`;
    assert.ok(fs.existsSync(new URL(diskRel, import.meta.url)), `Image file missing: ${tool.image}`);
  });
});

test('SSOT pricing, catalog split, assets, and CSP invariants stay aligned', () => {
  // Pack constants derive from core-engine BUNDLE_PRICING
  assert.equal(TOOL_PACK_3_PRICE_CENTS, BUNDLE_PRICING.threeToolCents);
  assert.equal(TOOL_PACK_5_PRICE_CENTS, BUNDLE_PRICING.fiveToolCents);
  assert.equal(TOOL_FULL_SUITE_PRICE_CENTS, BUNDLE_PRICING.fullSuiteCents);
  assert.equal(PACK_ITEMS.pack3.priceCents, BUNDLE_PRICING.threeToolCents);
  assert.equal(PACK_ITEMS.pack5.priceCents, BUNDLE_PRICING.fiveToolCents);
  assert.equal(PACK_ITEMS.suite.priceCents, BUNDLE_PRICING.fullSuiteCents);

  // Catalog split: exactly Core 10 + Custom & LA 6 = 16
  assert.equal(TOOL_CATALOG.filter((t) => t.isCore10).length, 10);
  assert.equal(TOOL_CATALOG.filter((t) => t.isCustomLa).length, 6);

  // Every asset under public/assets is referenced by HTML or src/
  const walk = (urlDir) => {
    const out = [];
    for (const entry of fs.readdirSync(urlDir, { withFileTypes: true })) {
      const next = new URL(`${entry.name}${entry.isDirectory() ? '/' : ''}`, urlDir);
      if (entry.isDirectory()) out.push(...walk(next));
      else out.push(next);
    }
    return out;
  };
  const htmlFiles = ['../index.html', '../la/index.html', '../hvac/index.html', '../electrical/index.html', '../plumbing/index.html', '../catalog/index.html', '../portal/index.html'];
  const srcFiles = walk(new URL('../src/', import.meta.url)).filter((u) => u.pathname.endsWith('.js') || u.pathname.endsWith('.css'));
  const allCode = [
    ...htmlFiles.map((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')),
    ...srcFiles.map((u) => fs.readFileSync(u, 'utf8'))
  ].join('\n');

  const publicAssetsDir = new URL('../public/assets/', import.meta.url);
  for (const assetUrl of walk(publicAssetsDir)) {
    const rel = assetUrl.pathname.slice(assetUrl.pathname.indexOf('/assets/'));
    assert.ok(allCode.includes(rel), `Orphaned asset not referenced: ${rel}`);
  }

  // Zero legacy $39 audit IDs and zero inline style/handler/script violations
  assert.equal(allCode.includes('audit-sheet-quote-39'), false);
  for (const f of htmlFiles) {
    const html = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.equal(/\sstyle=/i.test(html), false, `Inline style attr in ${f}`);
    assert.equal(/\bon[a-z]+=/i.test(html), false, `Inline event attr in ${f}`);
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, `Inline script tag in ${f}`);
    assert.equal(/<style\b/i.test(html), false, `Inline style tag in ${f}`);
  }
});
