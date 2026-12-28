import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  AUDIT_ITEM,
  ADDITIONAL_TOOL_DISCOUNT_BPS,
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
import { TOOL_CATALOG } from '../src/data/catalog-data.js';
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
  const active = applyAuditCreditOutsideQuote(56810, DEFAULT_AUDIT_PRICE_CENTS, true);
  assert.deepEqual(active, {
    quoteTotalCents: 56810,
    auditCreditAppliedCents: 4900,
    netInvoiceCents: 51910
  });
  const expired = applyAuditCreditOutsideQuote(56810, DEFAULT_AUDIT_PRICE_CENTS, false);
  assert.equal(expired.auditCreditAppliedCents, 0);
  assert.equal(expired.netInvoiceCents, 56810);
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

test('single pricing plan charges 1st tool full price and takes 5% off total per extra tool', () => {
  assert.equal(ADDITIONAL_TOOL_DISCOUNT_BPS, 500);
  const byId = (id) => TOOL_CATALOG.find((t) => t.id === id);

  // 1 tool ($299): 0% off
  let one = createEmptyBag();
  one = toggleToolInBag(one, byId('tool-01-pricebook-quoter'), true);
  assert.equal(one.subtotalCents, 29900);
  assert.equal(one.savingsCents, 0);
  assert.equal(one.bundle.discountPct, 0);
  assert.equal(one.bundle.bundleTier, 'single');

  // 2 tools ($299 + $249 = $548): 5% off total ($27.40 off -> $520.60)
  let two = toggleToolInBag(one, byId('tool-04-change-order-tm'), true);
  assert.equal(two.bundle.discountPct, 5);
  assert.equal(two.savingsCents, 2740);
  assert.equal(two.subtotalCents, 52060);
  assert.equal(two.bundle.bundleTier, 'multi-tool');

  // Adding $49 Audit to a bag containing any tools does NOT increase the discount %,
  // and the $49 Audit price is automatically subtracted from the total.
  const twoWithAudit = addItemToBag(two, AUDIT_ITEM);
  assert.equal(twoWithAudit.bundle.toolCount, 2);
  assert.equal(twoWithAudit.bundle.discountPct, 5);
  assert.equal(twoWithAudit.bundle.auditCents, 4900);
  assert.equal(twoWithAudit.bundle.auditCreditCents, 4900);
  assert.equal(twoWithAudit.bundle.rawGrandTotalCents, 52060 + 4900);
  assert.equal(twoWithAudit.subtotalCents, 52060);

  // Audit alone (0 tools) charges full $49 with no credit applied
  const auditOnly = addItemToBag(createEmptyBag(), AUDIT_ITEM);
  assert.equal(auditOnly.bundle.auditCreditCents, 0);
  assert.equal(auditOnly.subtotalCents, 4900);

  // Multiple audits in a bag with tools cap automatic credit at 1 × $49 Audit
  const twoAuditsWithTool = addItemToBag(addItemToBag(one, AUDIT_ITEM), AUDIT_ITEM);
  assert.equal(twoAuditsWithTool.bundle.auditCents, 9800);
  assert.equal(twoAuditsWithTool.bundle.auditCreditCents, 4900);
  assert.equal(twoAuditsWithTool.subtotalCents, 29900 + 4900);

  // 3 premium $299 tools ($897): 10% off total ($89.70 off -> $807.30)
  let three = createEmptyBag();
  three = toggleToolInBag(three, TOOL_CATALOG[0], true);
  three = toggleToolInBag(three, TOOL_CATALOG[1], true);
  three = toggleToolInBag(three, TOOL_CATALOG[2], true);
  assert.equal(three.bundle.discountPct, 10);
  assert.equal(three.savingsCents, 8970);
  assert.equal(three.subtotalCents, 80730);

  // 5 tools (top 5 = $1,445): 20% off total ($289.00 off -> $1,156.00)
  let five = createEmptyBag();
  for (let i = 0; i < 5; i += 1) {
    five = toggleToolInBag(five, TOOL_CATALOG[i], true);
  }
  assert.equal(five.bundle.discountPct, 20);
  assert.equal(five.bundle.rawToolsCents, 144500);
  assert.equal(five.savingsCents, 28900);
  assert.equal(five.subtotalCents, 115600);

  // All 16 tools: 15 extra tools -> 75% off total
  let all16 = createEmptyBag();
  for (const tool of TOOL_CATALOG) {
    all16 = toggleToolInBag(all16, tool, true);
  }
  const rawAll16 = TOOL_CATALOG.reduce((sum, t) => sum + t.foundingPriceCents, 0);
  const expectedSavings = divRoundHalfUp(rawAll16 * 7500, 10000);
  assert.equal(all16.bundle.discountPct, 75);
  assert.equal(all16.savingsCents, expectedSavings);
  assert.equal(all16.subtotalCents, rawAll16 - expectedSavings);
  assert.equal(computeBuildBundleSummary(all16.items).bundleTier, 'multi-tool');

  // Unchecking removes tool and steps discount back down by 5%
  const fifteen = toggleToolInBag(all16, TOOL_CATALOG[0], false);
  assert.equal(fifteen.itemCount, 15);
  assert.equal(fifteen.bundle.discountPct, 70);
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
  // Single multi-tool discount rule: 5% (500 bps) per additional tool
  assert.equal(ADDITIONAL_TOOL_DISCOUNT_BPS, 500);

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

  // Zero legacy $39 audit IDs, zero removed auto pack literals, and zero inline style/handler/script violations
  assert.equal(allCode.includes('audit-sheet-quote-39'), false);
  const readmeText = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const codeAndDocs = `${allCode}\n${readmeText}`;
  for (const forbidden of [
    'BUNDLE_PRICING',
    'TOOL_PACK_',
    'TOOL_FULL_SUITE',
    'PACK_ITEMS',
    'data-add-pack',
    '3-Tool Pack',
    '5-Tool Pack',
    'Full Suite',
    '1,095',
    '1,595',
    '$695',
    '48-Hour',
    '48h Sheet'
  ]) {
    assert.equal(codeAndDocs.includes(forbidden), false, `Removed pricing/audit remnant found: ${forbidden}`);
  }
  for (const f of htmlFiles) {
    const html = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.equal(/\sstyle=/i.test(html), false, `Inline style attr in ${f}`);
    assert.equal(/\bon[a-z]+=/i.test(html), false, `Inline event attr in ${f}`);
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, `Inline script tag in ${f}`);
    assert.equal(/<style\b/i.test(html), false, `Inline style tag in ${f}`);
  }
});
