import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  ADDITIONAL_TOOL_DISCOUNT_BPS_STEP,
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
import {
  TOOL_CATALOG,
  CATALOG_TRADE_FILTERS,
  CATALOG_SORT_OPTIONS,
  queryCatalogTools
} from '../src/data/catalog-data.js';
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
  assert.equal(bag.bundle.bundleTier, 'none');
  assert.equal(bag.bundle.auditCreditCents, 0);

  bag = addItemToBag(bag, AUDIT_ITEM);
  assert.equal(bag.itemCount, 1);
  assert.equal(bag.rawSubtotalCents, 4900);
  assert.equal(bag.bundle.auditCreditCents, 0);
  assert.equal(bag.subtotalCents, 4900);
  assert.equal(bag.bundle.bundleTier, 'audit-only');

  bag = addItemToBag(bag, AUDIT_ITEM);
  assert.equal(bag.itemCount, 2);
  assert.equal(bag.rawSubtotalCents, 9800);
  assert.equal(bag.bundle.auditCreditCents, 0);
  assert.equal(bag.subtotalCents, 9800);
  assert.equal(bag.bundle.bundleTier, 'audit-only');

  bag = removeItemFromBag(bag, AUDIT_ITEM.id);
  assert.equal(bag.itemCount, 0);
  assert.equal(bag.subtotalCents, 0);
  assert.equal(bag.bundle.auditCreditCents, 0);
  assert.equal(bag.bundle.bundleTier, 'none');
});

test('Founder Credit applies $49.00 to tool purchases only (not audit) and +5% off entire purchase per extra tool', () => {
  assert.equal(ADDITIONAL_TOOL_DISCOUNT_BPS_STEP, 500);
  const flagship = TOOL_CATALOG.find((t) => t.rank === 1); // $199.00
  const flagship2 = TOOL_CATALOG.find((t) => t.rank === 2); // $199.00
  const trade = TOOL_CATALOG.find((t) => t.rank === 4); // $149.00
  const field = TOOL_CATALOG.find((t) => t.rank === 7); // $129.00

  // Empty bag (checkbox ON or OFF): $0.00, zero credit
  const emptyOn = computeBuildBundleSummary([], { applyFounderCredit: true });
  const emptyOff = computeBuildBundleSummary([], { applyFounderCredit: false });
  assert.equal(emptyOn.auditCreditCents, 0);
  assert.equal(emptyOn.grandTotalCents, 0);
  assert.equal(emptyOn.bundleTier, 'none');
  assert.equal(emptyOff.auditCreditCents, 0);
  assert.equal(emptyOff.grandTotalCents, 0);

  // Standalone Audit (0 tools): NOT eligible for $49.00 credit -> $49.00 due
  const auditOnly = addItemToBag(createEmptyBag(), AUDIT_ITEM);
  assert.equal(auditOnly.bundle.rawGrandTotalCents, 4900);
  assert.equal(auditOnly.bundle.discountBps, 0);
  assert.equal(auditOnly.bundle.multiToolDiscountCents, 0);
  assert.equal(auditOnly.bundle.auditCreditCents, 0);
  assert.equal(auditOnly.subtotalCents, 4900);
  assert.equal(auditOnly.bundle.bundleTier, 'audit-only');

  // 1 Flagship tool ($199.00): credit ON -> $150.00, credit OFF -> $199.00
  let one = createEmptyBag();
  one = toggleToolInBag(one, flagship, true);
  assert.equal(one.bundle.rawToolsCents, 19900);
  assert.equal(one.bundle.discountBps, 0);
  assert.equal(one.bundle.multiToolDiscountCents, 0);
  assert.equal(one.bundle.auditCreditCents, 4900);
  assert.equal(one.savingsCents, 4900);
  assert.equal(one.subtotalCents, 15000);
  assert.equal(one.bundle.bundleTier, 'founder-special');

  const oneNoCredit = computeBuildBundleSummary(one.items, { applyFounderCredit: false });
  assert.equal(oneNoCredit.auditCreditCents, 0);
  assert.equal(oneNoCredit.grandTotalCents, 19900);

  // 2 tools ($199.00 + $129.00 = $328.00): 5% off entire purchase ($16.40) + $49.00 credit -> $262.60
  const two = toggleToolInBag(one, field, true);
  assert.equal(two.bundle.rawToolsCents, 32800);
  assert.equal(two.bundle.discountBps, 500);
  assert.equal(two.bundle.multiToolDiscountCents, 1640);
  assert.equal(two.bundle.toolsFinalCents, 31160);
  assert.equal(two.bundle.auditCreditCents, 4900);
  assert.equal(two.savingsCents, 6540);
  assert.equal(two.subtotalCents, 26260);

  // 2 tools ($199.00 + $149.00 = $348.00) + 1 Audit ($49.00) = $397.00 total:
  // 5% off entire purchase ($19.85) + $49.00 credit (tools only) -> $328.15; without credit -> $377.15
  let twoPlusAudit = toggleToolInBag(one, trade, true);
  twoPlusAudit = addItemToBag(twoPlusAudit, AUDIT_ITEM);
  assert.equal(twoPlusAudit.bundle.toolCount, 2);
  assert.equal(twoPlusAudit.bundle.auditCents, 4900);
  assert.equal(twoPlusAudit.bundle.rawGrandTotalCents, 39700);
  assert.equal(twoPlusAudit.bundle.discountBps, 500);
  assert.equal(twoPlusAudit.bundle.multiToolDiscountCents, 1985);
  assert.equal(twoPlusAudit.bundle.afterDiscountTotalCents, 37715);
  assert.equal(twoPlusAudit.bundle.auditCreditCents, 4900);
  assert.equal(twoPlusAudit.subtotalCents, 32815);

  const twoPlusAuditNoCredit = computeBuildBundleSummary(twoPlusAudit.items, { applyFounderCredit: false });
  assert.equal(twoPlusAuditNoCredit.auditCreditCents, 0);
  assert.equal(twoPlusAuditNoCredit.grandTotalCents, 37715);

  // 3 tools ($199.00 + $149.00 + $129.00 = $477.00): 10% off entire purchase ($47.70) + $49.00 credit -> $380.30
  const three = toggleToolInBag(toggleToolInBag(one, trade, true), field, true);
  assert.equal(three.bundle.discountBps, 1000);
  assert.equal(three.bundle.multiToolDiscountCents, 4770);
  assert.equal(three.bundle.toolsFinalCents, 42930);
  assert.equal(three.bundle.auditCreditCents, 4900);
  assert.equal(three.subtotalCents, 38030);

  // 3 tools ($477.00) + 1 Audit ($49.00) = $526.00 total: 10% off entire purchase ($52.60) + $49.00 credit -> $424.40
  const threePlusAudit = addItemToBag(three, AUDIT_ITEM);
  assert.equal(threePlusAudit.bundle.rawGrandTotalCents, 52600);
  assert.equal(threePlusAudit.bundle.discountBps, 1000);
  assert.equal(threePlusAudit.bundle.multiToolDiscountCents, 5260);
  assert.equal(threePlusAudit.bundle.afterDiscountTotalCents, 47340);
  assert.equal(threePlusAudit.bundle.auditCreditCents, 4900);
  assert.equal(threePlusAudit.subtotalCents, 42440);

  // 4 tools ($199 + $199 + $149 + $129 = $676.00): 15% off entire purchase ($101.40) + $49.00 credit -> $525.60
  const four = toggleToolInBag(three, flagship2, true);
  assert.equal(four.bundle.discountBps, 1500);
  assert.equal(four.bundle.multiToolDiscountCents, 10140);
  assert.equal(four.bundle.toolsFinalCents, 57460);
  assert.equal(four.bundle.auditCreditCents, 4900);
  assert.equal(four.subtotalCents, 52560);

  // All 16 tools ($2,534.00): 75% off entire purchase ($1,900.50) + $49.00 credit -> $584.50
  let all16 = createEmptyBag();
  for (const tool of TOOL_CATALOG) {
    all16 = toggleToolInBag(all16, tool, true);
  }
  const all16Raw = 5 * 19900 + 6 * 14900 + 5 * 12900;
  assert.equal(all16.bundle.rawToolsCents, all16Raw);
  assert.equal(all16.bundle.discountBps, 7500);
  assert.equal(all16.bundle.multiToolDiscountCents, divRoundHalfUp(all16Raw * 7500, 10000));
  assert.equal(all16.bundle.auditCreditCents, 4900);
  assert.equal(all16.subtotalCents, all16Raw - 190050 - 4900);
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
    if (html.includes('id="pdfModal"')) {
      assert.ok(html.includes('id="pdfSubtotal"'), `Missing pdfSubtotal in ${f}`);
      assert.ok(html.includes('aria-label="Close invoice preview"'), `Missing close aria-label in ${f}`);
      assert.equal(html.includes('VERIFIED · REG 1521'), false, `Stale verified stamp in ${f}`);
    }
    const bagHeaderStart = html.indexOf('class="yr-bag-header"');
    const bagBodyStart = html.indexOf('class="yr-bag-body"');
    const bagFooterStart = html.indexOf('class="yr-bag-footer"');
    assert.ok(bagHeaderStart !== -1 && bagFooterStart !== -1, `Missing Build Bag header/footer in ${f}`);
    const bagHeader = html.slice(bagHeaderStart, bagBodyStart);
    const bagFooter = html.slice(bagFooterStart);
    const resetIdx = bagHeader.indexOf('id="bagResetBtn"');
    const closeIdx = bagHeader.indexOf('id="bagCloseBtn"');
    assert.ok(resetIdx !== -1 && closeIdx !== -1 && resetIdx < closeIdx, `bagResetBtn must appear before bagCloseBtn inside .yr-bag-header in ${f}`);
    assert.ok(bagFooter.includes('id="bagApplyCredit"'), `Missing bagApplyCredit inside .yr-bag-footer in ${f}`);
    assert.ok(bagFooter.includes('id="bagContinueBtn"') && bagFooter.includes('Continue Shopping'), `Missing Continue Shopping button inside .yr-bag-footer in ${f}`);
  }
  assert.equal(allCode.includes('Verified Reg 1521'), false, 'Stale Verified Reg 1521 label found');
  assert.equal(codeAndDocs.includes('toward any purchase'), false, 'Stale "toward any purchase" copy found');

  // Verify Q-882, Q-889, Q-893 sample quote totals & subtotals
  const sampleChecks = [
    ['Q-882', 148000, 108621, 256621, 14060, 270681],
    ['Q-889', 192000, 169000, 361000, 18240, 379240],
    ['Q-893', 164000, 210151, 374151, 15580, 389731]
  ];
  for (const [id, parts, labor, sub, tax, total] of sampleChecks) {
    const res = calculateQuote({
      schema: SCHEMA_VERSION,
      aiEnabled: false,
      currency: 'USD',
      taxBps: DEFAULT_TAX_BPS,
      rateCards: [{ id: `rc-${id}`, trade: 'hvac', label: id, laborRateCentsPerHour: labor, dispatchFeeCents: 0 }],
      lineItems: [{ id: `li-${id}`, rateCardId: `rc-${id}`, laborMinutes: 60, materialsCents: parts }]
    });
    assert.equal(res.ok, true, `${id} should calculate`);
    assert.equal(res.totals.subtotalCents, sub, `${id} subtotal mismatch`);
    assert.equal(res.totals.taxCents, tax, `${id} tax mismatch`);
    assert.equal(res.totals.totalCents, total, `${id} total mismatch`);
  }
});

test('catalog filters and sorts accurately by trade and price without tier pills or purpose sort', () => {
  assert.deepEqual(
    CATALOG_TRADE_FILTERS.map((f) => f.label),
    ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing', 'All Tools']
  );
  assert.deepEqual(
    CATALOG_SORT_OPTIONS.map((o) => o.key),
    ['rank', 'price-asc', 'price-desc']
  );
  assert.equal(CATALOG_SORT_OPTIONS[0].label, 'Default');

  // Trade filtering matches tradeTags (including multi-trade tools applicable to each trade)
  const hvacTools = queryCatalogTools({ trade: 'HVAC' });
  assert.ok(hvacTools.every((t) => t.tradeTags.includes('HVAC')));
  assert.ok(hvacTools.some((t) => t.id === 'tool-05-manual-j-load'));
  assert.ok(hvacTools.some((t) => t.id === 'tool-01-pricebook-quoter'));

  const elecTools = queryCatalogTools({ trade: 'Electrical' });
  assert.ok(elecTools.every((t) => t.tradeTags.includes('Electrical')));
  assert.ok(elecTools.some((t) => t.id === 'tool-06-panel-load-upgrade'));

  const plumbTools = queryCatalogTools({ trade: 'Plumbing' });
  assert.ok(plumbTools.every((t) => t.tradeTags.includes('Plumbing')));
  assert.ok(plumbTools.some((t) => t.id === 'tool-09-water-heater-gas-btu'));

  // Optional URL tier parameter still filters accurately
  assert.equal(queryCatalogTools({ tier: 'trade' }).length, 6);
  assert.equal(queryCatalogTools({ tier: 'field', trade: 'Multi-Trade' }).length, 3);

  // Sort by price ascending & descending
  const priceAsc = queryCatalogTools({ sortBy: 'price-asc' });
  assert.equal(priceAsc[0].priceCents, 12900);
  assert.equal(priceAsc[priceAsc.length - 1].priceCents, 19900);

  const priceDesc = queryCatalogTools({ sortBy: 'price-desc' });
  assert.equal(priceDesc[0].priceCents, 19900);
  assert.equal(priceDesc[priceDesc.length - 1].priceCents, 12900);

  const catalogHtml = fs.readFileSync(new URL('../catalog/index.html', import.meta.url), 'utf8');
  assert.ok(catalogHtml.includes('id="catalogTradeBar"'));
  assert.ok(catalogHtml.includes('id="catalogSortSelect"'));
  assert.ok(catalogHtml.includes('id="catalogTierChip"'));
  assert.ok(catalogHtml.includes('id="catalogResetFiltersBtn"'));
  assert.equal(catalogHtml.includes('id="catalogFilterBar"'), false);
  assert.equal(catalogHtml.includes('id="catalogPurposeSelect"'), false);
});
