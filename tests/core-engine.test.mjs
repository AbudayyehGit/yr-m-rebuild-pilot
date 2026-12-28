import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  FOUNDER_CREDIT_CENTS,
  ADDITIONAL_TOOL_DISCOUNT_BPS_STEP,
  PRICING_TIERS,
  CART_UI_STRINGS,
  AUDIT_ITEM,
  BUILD_OFFERS,
  CHECKOUT_STATES,
  transitionCheckoutState,
  divRoundHalfUp,
  computeLaborCents,
  computeTaxCents,
  calculateQuote,
  applyAuditCreditOutsideQuote,
  createEmptyCart,
  addItemToCart,
  removeItemFromCart,
  toggleToolInCart,
  computeBuildBundleSummary,
  computeCheckoutOrderTotals,
  canPlaceBuildOrder,
  createOrderRecord
} from '../src/core/core-engine.js';
import {
  TOOL_CATALOG,
  CATALOG_TRADE_FILTERS,
  CATALOG_SORT_OPTIONS,
  queryCatalogTools,
  getAllCatalogItems,
  getCatalogItemBySku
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
  assert.equal(DEFAULT_AUDIT_PRICE_CENTS, 9900);
  assert.equal(FOUNDER_CREDIT_CENTS, 4900);
  assert.equal(PRICING_TIERS.flagship.priceCents, 19900);
  assert.equal(PRICING_TIERS.trade.priceCents, 14900);
  assert.equal(PRICING_TIERS.field.priceCents, 12900);
  assert.deepEqual(CART_UI_STRINGS, {
    cartLabel: 'Cart',
    addToCartCta: 'Add to Cart',
    emptyCartText: 'Your cart is empty'
  });
});

test('SSOT SKUs and billing specs are unique and resolve cleanly', () => {
  assert.equal(AUDIT_ITEM.sku, 'YR-AUD-049');
  assert.equal(AUDIT_ITEM.amountCents, 9900);
  assert.equal(AUDIT_ITEM.regularCents, 9900);
  assert.equal(AUDIT_ITEM.billing, 'one_time');
  assert.equal(AUDIT_ITEM.depositCents, 9900);
  assert.equal(AUDIT_ITEM.balanceCents, 0);

  assert.deepEqual(
    BUILD_OFFERS.map((o) => [o.sku, o.amountCents, o.regularCents, o.billing, o.depositCents, o.balanceCents]),
    [
      ['YR-BLD-595', 59500, 150000, 'split_50_50', 29750, 29750],
      ['YR-BLD-1195', 119500, 320000, 'split_50_50', 59750, 59750],
      ['YR-BLD-1795', 179500, 480000, 'split_50_50', 89750, 89750]
    ]
  );

  const allItems = getAllCatalogItems();
  const seenSkus = new Set();
  for (const item of allItems) {
    assert.ok(typeof item.sku === 'string' && item.sku.startsWith('YR-'), `Invalid SKU: ${item.id}`);
    assert.equal(seenSkus.has(item.sku), false, `Duplicate SKU: ${item.sku}`);
    seenSkus.add(item.sku);
    assert.equal(getCatalogItemBySku(item.sku)?.id, item.id, `SKU resolver failed for ${item.sku}`);
  }
  assert.equal(allItems.length, 20);
});

test('checkout state machine, split 50/50 credit math, and build slot lock enforce invariants', () => {
  assert.equal(transitionCheckoutState(CHECKOUT_STATES.DRAFT, CHECKOUT_STATES.VALIDATING), CHECKOUT_STATES.VALIDATING);
  assert.equal(transitionCheckoutState(CHECKOUT_STATES.VALIDATING, CHECKOUT_STATES.PENDING_PAYMENT), CHECKOUT_STATES.PENDING_PAYMENT);
  assert.equal(transitionCheckoutState(CHECKOUT_STATES.PENDING_PAYMENT, CHECKOUT_STATES.PAID), CHECKOUT_STATES.PAID);
  assert.throws(() => transitionCheckoutState(CHECKOUT_STATES.DRAFT, CHECKOUT_STATES.PAID));

  const starter = getCatalogItemBySku('YR-BLD-595');
  const totals = computeCheckoutOrderTotals({
    items: [{ ...starter, quantity: 1 }],
    applyFounderCredit: true
  });
  assert.equal(totals.subtotalCents, 59500);
  assert.equal(totals.creditAppliedCents, 4900);
  assert.equal(totals.dueTodayCents, 24850);
  assert.equal(totals.balanceDueCents, 29750);

  const order = createOrderRecord({
    orderId: 'YR-TEST-1',
    sku: starter.sku,
    tradeRoute: '/hvac',
    shopName: 'Valley Air',
    contactEmail: 'owner@valleyair.example',
    subtotalCents: totals.subtotalCents,
    creditAppliedCents: totals.creditAppliedCents,
    dueTodayCents: totals.dueTodayCents,
    balanceDueCents: totals.balanceDueCents,
    state: CHECKOUT_STATES.PENDING_PAYMENT
  });
  assert.equal(order.sku, 'YR-BLD-595');
  assert.equal(canPlaceBuildOrder([order], 'YR-BLD-1195'), false);
  assert.equal(canPlaceBuildOrder([order], 'YR-AUD-049'), true);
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

test('applyAuditCreditOutsideQuote keeps quote total unchanged ($99.00 audit credit)', () => {
  const active = applyAuditCreditOutsideQuote(19900, DEFAULT_AUDIT_PRICE_CENTS, true);
  assert.deepEqual(active, {
    quoteTotalCents: 19900,
    auditCreditAppliedCents: 9900,
    netInvoiceCents: 10000
  });
  const expired = applyAuditCreditOutsideQuote(19900, DEFAULT_AUDIT_PRICE_CENTS, false);
  assert.equal(expired.auditCreditAppliedCents, 0);
  assert.equal(expired.netInvoiceCents, 19900);
});

test('cart operations accumulate and remove items accurately', () => {
  let cart = createEmptyCart();
  assert.equal(cart.bundle.bundleTier, 'none');
  assert.equal(cart.bundle.auditCreditCents, 0);

  cart = addItemToCart(cart, AUDIT_ITEM);
  assert.equal(cart.itemCount, 1);
  assert.equal(cart.rawSubtotalCents, 9900);
  assert.equal(cart.bundle.auditCreditCents, 0);
  assert.equal(cart.subtotalCents, 9900);
  assert.equal(cart.bundle.bundleTier, 'audit-only');

  // Audit may only be purchased once per cart
  cart = addItemToCart(cart, AUDIT_ITEM);
  assert.equal(cart.itemCount, 1);
  assert.equal(cart.rawSubtotalCents, 9900);
  assert.equal(cart.bundle.auditCreditCents, 0);
  assert.equal(cart.subtotalCents, 9900);
  assert.equal(cart.bundle.bundleTier, 'audit-only');

  cart = removeItemFromCart(cart, AUDIT_ITEM.id);
  assert.equal(cart.itemCount, 0);
  assert.equal(cart.subtotalCents, 0);
  assert.equal(cart.bundle.auditCreditCents, 0);
  assert.equal(cart.bundle.bundleTier, 'none');
});

test('Founder Credit applies $49.00 to orders containing tools only (not audit-only) and +5% off entire purchase per extra tool', () => {
  assert.equal(ADDITIONAL_TOOL_DISCOUNT_BPS_STEP, 500);
  const flagship = TOOL_CATALOG.find((t) => t.rank === 1); // $199.00
  const flagship2 = TOOL_CATALOG.find((t) => t.rank === 2); // $199.00
  const trade = TOOL_CATALOG.find((t) => t.rank === 4); // $149.00
  const field = TOOL_CATALOG.find((t) => t.rank === 7); // $129.00

  const emptyOn = computeBuildBundleSummary([], { applyFounderCredit: true });
  const emptyOff = computeBuildBundleSummary([], { applyFounderCredit: false });
  assert.equal(emptyOn.auditCreditCents, 0);
  assert.equal(emptyOn.grandTotalCents, 0);
  assert.equal(emptyOn.bundleTier, 'none');
  assert.equal(emptyOff.auditCreditCents, 0);
  assert.equal(emptyOff.grandTotalCents, 0);

  const auditOnly = addItemToCart(createEmptyCart(), AUDIT_ITEM);
  assert.equal(auditOnly.bundle.rawGrandTotalCents, 9900);
  assert.equal(auditOnly.bundle.auditCreditCents, 0);
  assert.equal(auditOnly.subtotalCents, 9900);
  assert.equal(auditOnly.bundle.bundleTier, 'audit-only');

  const auditOnlyNoCredit = computeBuildBundleSummary(auditOnly.items, { applyFounderCredit: false });
  assert.equal(auditOnlyNoCredit.auditCreditCents, 0);
  assert.equal(auditOnlyNoCredit.grandTotalCents, 9900);

  let one = createEmptyCart();
  one = toggleToolInCart(one, flagship, true);
  assert.equal(one.bundle.rawToolsCents, 19900);
  assert.equal(one.bundle.auditCreditCents, 4900);
  assert.equal(one.subtotalCents, 15000);

  const oneNoCredit = computeBuildBundleSummary(one.items, { applyFounderCredit: false });
  assert.equal(oneNoCredit.auditCreditCents, 0);
  assert.equal(oneNoCredit.grandTotalCents, 19900);

  const two = toggleToolInCart(one, field, true);
  assert.equal(two.bundle.discountBps, 500);
  assert.equal(two.bundle.multiToolDiscountCents, 1640);
  assert.equal(two.subtotalCents, 26260);

  let twoPlusAudit = toggleToolInCart(one, trade, true);
  twoPlusAudit = addItemToCart(twoPlusAudit, AUDIT_ITEM);
  assert.equal(twoPlusAudit.bundle.rawGrandTotalCents, 44700);
  assert.equal(twoPlusAudit.bundle.multiToolDiscountCents, 2235);
  assert.equal(twoPlusAudit.bundle.auditCreditCents, 4900);
  assert.equal(twoPlusAudit.subtotalCents, 37565);

  const twoPlusAuditNoCredit = computeBuildBundleSummary(twoPlusAudit.items, { applyFounderCredit: false });
  assert.equal(twoPlusAuditNoCredit.auditCreditCents, 0);
  assert.equal(twoPlusAuditNoCredit.grandTotalCents, 42465);

  const three = toggleToolInCart(toggleToolInCart(one, trade, true), field, true);
  assert.equal(three.bundle.discountBps, 1000);
  assert.equal(three.subtotalCents, 38030);

  const threePlusAudit = addItemToCart(three, AUDIT_ITEM);
  assert.equal(threePlusAudit.bundle.rawGrandTotalCents, 57600);
  assert.equal(threePlusAudit.bundle.auditCreditCents, 4900);
  assert.equal(threePlusAudit.subtotalCents, 46940);

  const four = toggleToolInCart(three, flagship2, true);
  assert.equal(four.bundle.discountBps, 1500);
  assert.equal(four.subtotalCents, 52560);

  let all16 = createEmptyCart();
  for (const tool of TOOL_CATALOG) {
    all16 = toggleToolInCart(all16, tool, true);
  }
  const all16Raw = 5 * 19900 + 6 * 14900 + 5 * 12900;
  assert.equal(all16.bundle.discountBps, 7500);
  assert.equal(all16.bundle.multiToolDiscountCents, divRoundHalfUp(all16Raw * 7500, 10000));
  assert.equal(all16.subtotalCents, all16Raw - 190050 - 4900);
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
    const diskRel = tool.image.startsWith('/assets/') ? `../public${tool.image}` : `..${tool.image}`;
    assert.ok(fs.existsSync(new URL(diskRel, import.meta.url)), `Image file missing: ${tool.image}`);
  });
});

test('SSOT pricing counts, assets, forbidden legacy strings, and CSP/cart invariants stay aligned', () => {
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
  const allCode = [allHtml, ...srcFiles.map((u) => fs.readFileSync(u, 'utf8'))].join('\n');

  for (const assetUrl of walk(new URL('../public/assets/', import.meta.url))) {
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
    '$229',
    '$249',
    '$299',
    '$349',
    '$395',
    '$495',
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
    assert.equal(/#(?:EA580C|F97316)/i.test(html), false, `Banned orange hex in ${f}`);
    if (html.includes('id="pdfModal"')) {
      assert.ok(html.includes('id="pdfSubtotal"'), `Missing pdfSubtotal in ${f}`);
      assert.ok(html.includes('aria-label="Close invoice preview"'), `Missing close aria-label in ${f}`);
      assert.equal(html.includes('VERIFIED · REG 1521'), false, `Stale verified stamp in ${f}`);
    }
    const cartHeaderStart = html.indexOf('class="yr-cart-header"');
    const cartItemsStart = html.indexOf('id="yrCartItems"');
    const cartFooterStart = html.indexOf('class="yr-cart-footer"');
    assert.ok(cartHeaderStart !== -1 && cartFooterStart !== -1, `Missing Cart header/footer in ${f}`);
    const cartHeader = html.slice(cartHeaderStart, cartItemsStart);
    const cartFooter = html.slice(cartFooterStart);
    const resetIdx = cartHeader.indexOf('id="cartResetBtn"');
    const closeIdx = cartHeader.indexOf('id="cartCloseBtn"');
    assert.ok(resetIdx !== -1 && closeIdx !== -1 && resetIdx < closeIdx, `cartResetBtn must appear before cartCloseBtn inside .yr-cart-header in ${f}`);
    assert.ok(cartFooter.includes('id="cartApplyCredit"'), `Missing cartApplyCredit inside .yr-cart-footer in ${f}`);
    assert.ok(cartFooter.includes('id="cartContinueBtn"') && cartFooter.includes('Continue Shopping'), `Missing Continue Shopping button inside .yr-cart-footer in ${f}`);
    for (const match of html.matchAll(/data-sku="([^"]+)"/g)) {
      assert.ok(getCatalogItemBySku(match[1]), `Invalid data-sku="${match[1]}" in ${f}`);
    }
  }
  assert.equal(allCode.includes('Verified Reg 1521'), false, 'Stale Verified Reg 1521 label found');
  assert.equal(codeAndDocs.includes('toward any purchase'), false, 'Stale "toward any purchase" copy found');
  assert.equal(codeAndDocs.includes('$49.00 Audit'), false, 'Stale "$49.00 Audit" copy found');
  assert.equal(codeAndDocs.includes('$49 Audit'), false, 'Stale "$49 Audit" copy found');
  assert.equal(codeAndDocs.includes('Back to Home'), false, 'Stale "Back to Home" button label found');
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

  const hvacTools = queryCatalogTools({ trade: 'HVAC' });
  assert.ok(hvacTools.every((t) => t.tradeTags.includes('HVAC')));
  assert.ok(hvacTools.some((t) => t.id === 'tool-05-manual-j-load'));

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
