import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  PRICING_TIERS,
  AUDIT_ITEM,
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

const EXPECTED_MENU = [
  [1, 'Flat-Rate Pricebook & Good-Better-Best Quoter', 'Flagship', 'flagship', 19900],
  [2, 'Job Costing & True Margin Calculator', 'Flagship', 'flagship', 19900],
  [3, 'Service Dispatch & Tech Capacity Board', 'Flagship', 'flagship', 19900],
  [4, 'Change Order & T&M Ticket Builder', 'Trade & Compliance', 'trade', 14900],
  [5, 'CDTFA Reg 1521 Tax & Lump-Sum Split Calc', 'Flagship', 'flagship', 19900],
  [6, 'Preventive Maintenance (PM) Agreement Builder', 'Trade & Compliance', 'trade', 14900],
  [7, 'Truck Stock & Restock Par-Level Sheet', 'Field & Calc', 'field', 12900],
  [8, 'Electrical Panel Load & Service Upgrade Calc', 'Trade & Compliance', 'trade', 14900],
  [9, 'Manual J-Style HVAC Load & Sizing Estimator', 'Flagship', 'flagship', 19900],
  [10, 'Water Heater & Gas Line BTU Sizing Tool', 'Trade & Compliance', 'trade', 14900],
  [11, 'Permit, Title 24 / HERS & Inspection Tracker', 'Trade & Compliance', 'trade', 14900],
  [12, 'Conduit Fill & Voltage Drop Calculator', 'Field & Calc', 'field', 12900],
  [13, 'Duct Static Pressure & CFM Airflow Calculator', 'Trade & Compliance', 'trade', 14900],
  [14, 'Subcontractor & Bid Comparison Matrix', 'Field & Calc', 'field', 12900],
  [15, 'Field Sizing & Takeoff Pack', 'Field & Calc', 'field', 12900],
  [16, 'Hydronic / Pipe Sizing & Head Loss Calculator', 'Field & Calc', 'field', 12900]
];

test('core invariants match schema contract', () => {
  const schema = JSON.parse(fs.readFileSync(new URL('../schemas/quote.schema.json', import.meta.url), 'utf8'));
  assert.equal(AI_ENABLED, false);
  assert.equal(SCHEMA_VERSION, schema.properties.schema.const);
  assert.equal(DEFAULT_TAX_BPS, schema.properties.taxBps.default);
  assert.equal(DEFAULT_AUDIT_PRICE_CENTS, schema.properties.auditTracking.properties.auditCreditCents.const);
  assert.equal(DEFAULT_AUDIT_PRICE_CENTS, 4900);
  assert.equal(PRICING_TIERS.flagship.priceCents, 19900);
  assert.equal(PRICING_TIERS.trade.priceCents, 14900);
  assert.equal(PRICING_TIERS.field.priceCents, 12900);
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

test('applyAuditCreditOutsideQuote keeps quote total unchanged ($49.00 credit)', () => {
  const active = applyAuditCreditOutsideQuote(19900, DEFAULT_AUDIT_PRICE_CENTS, true);
  assert.deepEqual(active, {
    quoteTotalCents: 19900,
    auditCreditAppliedCents: 4900,
    netInvoiceCents: 15000
  });
  const expired = applyAuditCreditOutsideQuote(19900, DEFAULT_AUDIT_PRICE_CENTS, false);
  assert.equal(expired.auditCreditAppliedCents, 0);
  assert.equal(expired.netInvoiceCents, 19900);
});

test('bag operations accumulate and remove items accurately', () => {
  let bag = createEmptyBag();
  bag = addItemToBag(bag, AUDIT_ITEM);
  bag = addItemToBag(bag, AUDIT_ITEM);
  assert.equal(bag.itemCount, 2);
  assert.equal(bag.subtotalCents, 9800);
  assert.equal(bag.bundle.auditCreditCents, 0);
  assert.equal(bag.bundle.bundleTier, 'audit-only');
  bag = removeItemFromBag(bag, AUDIT_ITEM.id);
  assert.equal(bag.itemCount, 0);
  assert.equal(bag.subtotalCents, 0);
  assert.equal(bag.bundle.bundleTier, 'none');
});

test('flat tier pricing charges exact list prices with Free $49.00 Audit included on any tool', () => {
  const flagship = TOOL_CATALOG.find((t) => t.rank === 1);
  const trade = TOOL_CATALOG.find((t) => t.rank === 4);
  const field = TOOL_CATALOG.find((t) => t.rank === 7);

  // 1 Flagship tool ($199.00): exact list price, no % discount
  let one = createEmptyBag();
  one = toggleToolInBag(one, flagship, true);
  assert.equal(one.subtotalCents, 19900);
  assert.equal(one.savingsCents, 0);
  assert.equal(one.bundle.auditCreditCents, 0);
  assert.equal(one.bundle.bundleTier, 'founder-special');

  // 1 Flagship ($199.00) + 1 Field ($129.00) = $328.00 (zero % discount)
  const two = toggleToolInBag(one, field, true);
  assert.equal(two.subtotalCents, 32800);
  assert.equal(two.savingsCents, 0);
  assert.equal(two.bundle.rawToolsCents, 32800);
  assert.equal(two.bundle.toolsFinalCents, 32800);

  // 1 Flagship ($199.00) + 1 Trade ($149.00) + 1 Audit ($49.00) = $348.00 ($49.00 subtracted)
  let twoPlusAudit = toggleToolInBag(one, trade, true);
  twoPlusAudit = addItemToBag(twoPlusAudit, AUDIT_ITEM);
  assert.equal(twoPlusAudit.bundle.toolCount, 2);
  assert.equal(twoPlusAudit.bundle.auditCents, 4900);
  assert.equal(twoPlusAudit.bundle.auditCreditCents, 4900);
  assert.equal(twoPlusAudit.bundle.rawGrandTotalCents, 34800 + 4900);
  assert.equal(twoPlusAudit.subtotalCents, 34800);

  // Standalone Audit (0 tools) charges full $49.00 with zero discount
  const auditOnly = addItemToBag(createEmptyBag(), AUDIT_ITEM);
  assert.equal(auditOnly.bundle.auditCreditCents, 0);
  assert.equal(auditOnly.subtotalCents, 4900);
  assert.equal(auditOnly.bundle.bundleTier, 'audit-only');

  // Multiple audits with a tool cap automatic credit at 1 × $49.00 Audit
  const twoAuditsWithTool = addItemToBag(addItemToBag(one, AUDIT_ITEM), AUDIT_ITEM);
  assert.equal(twoAuditsWithTool.bundle.auditCents, 9800);
  assert.equal(twoAuditsWithTool.bundle.auditCreditCents, 4900);
  assert.equal(twoAuditsWithTool.subtotalCents, 19900 + 4900);

  // All 16 tools sum exactly to 5×$199 + 6×$149 + 5×$129 = $2,534.00
  let all16 = createEmptyBag();
  for (const tool of TOOL_CATALOG) {
    all16 = toggleToolInBag(all16, tool, true);
  }
  assert.equal(all16.subtotalCents, 5 * 19900 + 6 * 14900 + 5 * 12900);
  assert.equal(computeBuildBundleSummary(all16.items).bundleTier, 'founder-special');
});

test('all 16 catalog tools match exact demand-sorted menu with engines and unique previews', () => {
  assert.equal(TOOL_CATALOG.length, 16);
  const seenImages = new Set();
  TOOL_CATALOG.forEach((tool, idx) => {
    const [expRank, expName, expTier, expTierKey, expPrice] = EXPECTED_MENU[idx];
    assert.equal(tool.rank, expRank, `Unexpected rank for ${tool.id}`);
    assert.equal(tool.name, expName, `Unexpected name for rank ${expRank}`);
    assert.equal(tool.tier, expTier, `Unexpected tier for rank ${expRank}`);
    assert.equal(tool.tierKey, expTierKey, `Unexpected tierKey for rank ${expRank}`);
    assert.equal(tool.priceCents, expPrice, `Unexpected price for rank ${expRank}`);
    assert.equal(tool.isCoreEssential, expRank <= 3, `Unexpected isCoreEssential for rank ${expRank}`);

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

test('SSOT pricing counts, assets, forbidden legacy strings, and CSP invariants stay aligned', () => {
  assert.equal(TOOL_CATALOG.filter((t) => t.tierKey === 'flagship').length, 5);
  assert.equal(TOOL_CATALOG.filter((t) => t.tierKey === 'trade').length, 6);
  assert.equal(TOOL_CATALOG.filter((t) => t.tierKey === 'field').length, 5);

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
  const allHtml = htmlFiles.map((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  const allCode = [
    allHtml,
    ...srcFiles.map((u) => fs.readFileSync(u, 'utf8'))
  ].join('\n');

  const publicAssetsDir = new URL('../public/assets/', import.meta.url);
  for (const assetUrl of walk(publicAssetsDir)) {
    const rel = assetUrl.pathname.slice(assetUrl.pathname.indexOf('/assets/'));
    assert.ok(allCode.includes(rel), `Orphaned asset not referenced: ${rel}`);
  }

  const readmeText = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const metadataText = fs.readFileSync(new URL('../metadata.json', import.meta.url), 'utf8');
  const codeAndDocs = `${allCode}\n${readmeText}\n${metadataText}`;
  for (const forbidden of [
    'ADDITIONAL_TOOL_DISCOUNT_BPS',
    'foundingPriceCents',
    'regPriceCents',
    'hourlyRateDollars',
    'TOOL_SINGLE_PRICE_CENTS',
    'BUNDLE_PRICING',
    'PACK_ITEMS',
    'audit-sheet-quote-39',
    '$229',
    '$249',
    '$299',
    '$349',
    '$395',
    '$495',
    '$99',
    '$169',
    '5% Off',
    '10% Off',
    '20% Off',
    'Core 10',
    'Custom & LA',
    'Cut 11th',
    '72-Hour',
    '72h Sheet',
    '48-Hour',
    '48h Sheet',
    'Tailormaker',
    'Buildmaker'
  ]) {
    assert.equal(codeAndDocs.includes(forbidden), false, `Removed pricing/legacy remnant found: ${forbidden}`);
  }

  assert.equal(/deterministic/i.test(allHtml), false, 'Jargon "deterministic" found in HTML');
  assert.equal(/deterministic/i.test(readmeText), false, 'Jargon "deterministic" found in README.md');
  assert.equal(/deterministic/i.test(metadataText), false, 'Jargon "deterministic" found in metadata.json');

  for (const f of htmlFiles) {
    const html = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.equal(/\sstyle=/i.test(html), false, `Inline style attr in ${f}`);
    assert.equal(/\bon[a-z]+=/i.test(html), false, `Inline event attr in ${f}`);
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, `Inline script tag in ${f}`);
    assert.equal(/<style\b/i.test(html), false, `Inline style tag in ${f}`);
  }
});
