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
import {
  createInitialQuoteState,
  createInitialDispatchState,
  createInitialCostingState,
  computeQuoteWorkbench,
  computeDispatchWorkbench,
  computeJobCostingWorkbench
} from '../src/engines/workbench-engines.js';
import JSZip from 'jszip';
import sessionHandler from '../api/session.js';
import createCheckoutHandler from '../api/create-checkout-session.js';
import ordersHandler from '../api/orders.js';
import checkoutStatusHandler from '../api/checkout-status.js';
import chargeMilestone2Handler from '../api/charge-milestone-2.js';
import handoffZipHandler from '../api/handoff-zip.js';
import sandboxDemoHandler from '../api/sandbox-demo.js';
import { resetServerStoreForTests, saveServerOrder } from '../api/_lib/store.js';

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
  assert.equal(FOUNDER_CREDIT_CENTS, schema.properties.auditTracking.properties.auditCreditCents.const);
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
  assert.equal(AUDIT_ITEM.sku, 'TSC-AUD-099');
  assert.equal(AUDIT_ITEM.amountCents, 9900);
  assert.equal(AUDIT_ITEM.regularCents, 9900);
  assert.equal(AUDIT_ITEM.billing, 'one_time');
  assert.equal(AUDIT_ITEM.depositCents, 9900);
  assert.equal(AUDIT_ITEM.balanceCents, 0);

  assert.deepEqual(
    BUILD_OFFERS.map((o) => [o.sku, o.amountCents, o.regularCents, o.billing, o.depositCents, o.balanceCents]),
    [
      ['TSC-BLD-595', 59500, 150000, 'split_50_50', 29750, 29750],
      ['TSC-BLD-1195', 119500, 320000, 'split_50_50', 59750, 59750],
      ['TSC-BLD-1795', 179500, 480000, 'split_50_50', 89750, 89750]
    ]
  );

  const allItems = getAllCatalogItems();
  const seenSkus = new Set();
  for (const item of allItems) {
    assert.ok(typeof item.sku === 'string' && item.sku.startsWith('TSC-'), `Invalid SKU: ${item.id}`);
    assert.equal(seenSkus.has(item.sku), false, `Duplicate SKU: ${item.sku}`);
    seenSkus.add(item.sku);
    assert.equal(getCatalogItemBySku(item.sku)?.id, item.id, `SKU resolver failed for ${item.sku}`);
  }
  assert.equal(allItems.length, 20);
});

test('checkout state machine, split 50/50 credit math, and build slot lock enforce invariants', () => {
  assert.equal(transitionCheckoutState(CHECKOUT_STATES.DRAFT, CHECKOUT_STATES.VALIDATING), CHECKOUT_STATES.VALIDATING);
  assert.equal(transitionCheckoutState(CHECKOUT_STATES.VALIDATING, CHECKOUT_STATES.REDIRECTING_TO_STRIPE), CHECKOUT_STATES.REDIRECTING_TO_STRIPE);
  assert.equal(transitionCheckoutState(CHECKOUT_STATES.REDIRECTING_TO_STRIPE, CHECKOUT_STATES.PENDING_PAYMENT), CHECKOUT_STATES.PENDING_PAYMENT);
  assert.equal(transitionCheckoutState(CHECKOUT_STATES.PENDING_PAYMENT, CHECKOUT_STATES.IN_BUILD), CHECKOUT_STATES.IN_BUILD);
  assert.equal(transitionCheckoutState(CHECKOUT_STATES.IN_BUILD, CHECKOUT_STATES.READY_FOR_HANDOFF), CHECKOUT_STATES.READY_FOR_HANDOFF);
  assert.equal(transitionCheckoutState(CHECKOUT_STATES.READY_FOR_HANDOFF, CHECKOUT_STATES.HANDED_OFF), CHECKOUT_STATES.HANDED_OFF);
  assert.throws(() => transitionCheckoutState(CHECKOUT_STATES.DRAFT, CHECKOUT_STATES.PAID));

  const starter = getCatalogItemBySku('TSC-BLD-595');
  const totals = computeCheckoutOrderTotals({
    items: [{ ...starter, quantity: 1 }],
    applyFounderCredit: true
  });
  assert.equal(totals.subtotalCents, 59500);
  assert.equal(totals.creditAppliedCents, 4900);
  assert.equal(totals.dueTodayCents, 24850);
  assert.equal(totals.balanceDueCents, 29750);

  const order = createOrderRecord({
    orderId: 'TSC-TEST-1',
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
  assert.equal(order.sku, 'TSC-BLD-595');
  assert.equal(canPlaceBuildOrder([order], 'TSC-BLD-1195'), false);
  assert.equal(canPlaceBuildOrder([order], 'TSC-AUD-099'), true);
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

test('applyAuditCreditOutsideQuote keeps quote total unchanged ($49.00 Founder Credit)', () => {
  const active = applyAuditCreditOutsideQuote(19900, FOUNDER_CREDIT_CENTS, true);
  assert.deepEqual(active, {
    quoteTotalCents: 19900,
    auditCreditAppliedCents: 4900,
    netInvoiceCents: 15000
  });
  const expired = applyAuditCreditOutsideQuote(19900, FOUNDER_CREDIT_CENTS, false);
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

  const six = toggleToolInCart(toggleToolInCart(four, TOOL_CATALOG.find((t) => t.rank === 3), true), TOOL_CATALOG.find((t) => t.rank === 5), true);
  assert.equal(six.bundle.discountBps, 2500);

  const seven = toggleToolInCart(six, TOOL_CATALOG.find((t) => t.rank === 6), true);
  assert.equal(seven.bundle.discountBps, 2500);

  let all16 = createEmptyCart();
  for (const tool of TOOL_CATALOG) {
    all16 = toggleToolInCart(all16, tool, true);
  }
  const all16Raw = 5 * 19900 + 6 * 14900 + 5 * 12900;
  const expectedCapDiscount = divRoundHalfUp(all16Raw * 2500, 10000);
  assert.equal(all16.bundle.discountBps, 2500);
  assert.equal(all16.bundle.multiToolDiscountCents, expectedCapDiscount);
  assert.equal(all16.subtotalCents, all16Raw - expectedCapDiscount - 4900);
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
  const htmlFiles = ['../index.html', '../la/index.html', '../hvac/index.html', '../electrical/index.html', '../plumbing/index.html', '../examples/index.html', '../catalog/index.html', '../portal/index.html'];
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
    const cartHeaderStart = html.indexOf('class="tsc-cart-header"');
    const cartItemsStart = html.indexOf('id="tscCartItems"');
    const cartFooterStart = html.indexOf('class="tsc-cart-footer"');
    assert.ok(cartHeaderStart !== -1 && cartFooterStart !== -1, `Missing Cart header/footer in ${f}`);
    const cartHeader = html.slice(cartHeaderStart, cartItemsStart);
    const cartFooter = html.slice(cartFooterStart);
    const resetIdx = cartHeader.indexOf('id="cartResetBtn"');
    const closeIdx = cartHeader.indexOf('id="cartCloseBtn"');
    assert.ok(resetIdx !== -1 && closeIdx !== -1 && resetIdx < closeIdx, `cartResetBtn must appear before cartCloseBtn inside .tsc-cart-header in ${f}`);
    assert.ok(cartFooter.includes('id="cartApplyCredit"'), `Missing cartApplyCredit inside .tsc-cart-footer in ${f}`);
    assert.ok(cartFooter.includes('id="cartContinueBtn"') && cartFooter.includes('Continue Shopping'), `Missing Continue Shopping button inside .tsc-cart-footer in ${f}`);
    for (const match of html.matchAll(/data-sku="([^"]+)"/g)) {
      assert.ok(getCatalogItemBySku(match[1]), `Invalid data-sku="${match[1]}" in ${f}`);
    }
  }
  assert.equal(allCode.includes('Verified Reg 1521'), false, 'Stale Verified Reg 1521 label found');
  assert.equal(codeAndDocs.includes('toward any purchase'), false, 'Stale "toward any purchase" copy found');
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

function createMockReqRes({ method = 'GET', url = '/', headers = {}, body = undefined } = {}) {
  const normalizedHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }
  const req = {
    method,
    url,
    headers: normalizedHeaders,
    body
  };
  const resHeaders = new Map();
  let rawBody = null;
  const res = {
    statusCode: 200,
    setHeader(name, value) {
      resHeaders.set(String(name).toLowerCase(), value);
    },
    getHeader(name) {
      return resHeaders.get(String(name).toLowerCase());
    },
    end(payload) {
      rawBody = payload;
    }
  };
  return {
    req,
    res,
    getJson() {
      return rawBody ? JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody)) : null;
    },
    getBuffer() {
      return Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody || '');
    },
    getCookies() {
      const sc = res.getHeader('set-cookie');
      const list = Array.isArray(sc) ? sc : sc ? [sc] : [];
      return list.map((c) => String(c).split(';')[0]).join('; ');
    }
  };
}

test('integrated API lifecycle: checkout, session auth, portal orders, admin queue, and single-tenant handoff zip', async () => {
  resetServerStoreForTests();
  const prevStripeKey = process.env.STRIPE_SECRET_KEY;
  const prevAdminSecret = process.env.ADMIN_SECRET;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.ADMIN_SECRET;

  try {
    // 1. Reject unknown SKU
    const badSku = createMockReqRes({
      method: 'POST',
      url: '/api/create-checkout-session',
      body: { sku: 'TSC-FAKE-999', contactEmail: 'owner@valleyair.example', shopName: 'Valley Air' }
    });
    await createCheckoutHandler(badSku.req, badSku.res);
    assert.equal(badSku.res.statusCode, 400);
    assert.equal(badSku.getJson().error.code, 'UNKNOWN_SKU');

    // 2. Preview checkout registers password, persists server order + issues portalToken & HttpOnly cookie
    const checkout = createMockReqRes({
      method: 'POST',
      url: '/api/create-checkout-session',
      headers: { host: 'localhost:3000' },
      body: {
        sku: 'TSC-BLD-595',
        tradeRoute: '/hvac',
        shopName: 'Valley Air',
        contactEmail: 'owner@valleyair.example',
        password: 'ValleyAirPassword1!',
        attachmentName: 'pricebook.csv'
      }
    });
    await createCheckoutHandler(checkout.req, checkout.res);
    assert.equal(checkout.res.statusCode, 503);
    const checkoutJson = checkout.getJson();
    assert.equal(checkoutJson.error.code, 'STRIPE_NOT_CONFIGURED');
    const orderId = checkoutJson.data.orderId;
    const portalToken = checkoutJson.data.portalToken;
    const portalCookie = checkout.getCookies();
    assert.ok(orderId && orderId.startsWith('TSC-'));
    assert.ok(portalToken);
    assert.ok(portalCookie.includes('tsc_portal_session='));

    // Unauthenticated repeat checkout for registered buyer without matching password must reject (401)
    const unauthRepeat = createMockReqRes({
      method: 'POST',
      url: '/api/create-checkout-session',
      headers: { host: 'localhost:3000' },
      body: {
        sku: 'TSC-AUD-099',
        shopName: 'Valley Air',
        contactEmail: 'owner@valleyair.example'
      }
    });
    await createCheckoutHandler(unauthRepeat.req, unauthRepeat.res);
    assert.equal(unauthRepeat.res.statusCode, 401);

    // Owner can log into /api/session with password registered during checkout; wrong password fails (401)
    const wrongLogin = createMockReqRes({
      method: 'POST',
      url: '/api/session',
      body: { action: 'portal_login', email: 'owner@valleyair.example', password: 'WrongPassword!' }
    });
    await sessionHandler(wrongLogin.req, wrongLogin.res);
    assert.equal(wrongLogin.res.statusCode, 401);

    const ownerLogin = createMockReqRes({
      method: 'POST',
      url: '/api/session',
      body: { action: 'portal_login', email: 'owner@valleyair.example', password: 'ValleyAirPassword1!' }
    });
    await sessionHandler(ownerLogin.req, ownerLogin.res);
    assert.equal(ownerLogin.res.statusCode, 200);
    assert.equal(ownerLogin.getJson().data.buyerRegistered, true);

    // 3. Unauthenticated checkout-status redacts buyerEmail; authenticated owner sees it
    const orderSessionId = `cs_preview_${orderId}`;
    saveServerOrder({
      orderId,
      sku: 'TSC-BLD-595',
      tradeRoute: '/hvac',
      shop_name: 'Valley Air',
      buyer_email: 'owner@valleyair.example',
      stripe_session_id: orderSessionId,
      stripe_customer_id: 'cus_test_123',
      subtotal_cents: 59500,
      due_today_cents: 29750,
      amount_paid_cents: 29750,
      balance_due_cents: 29750,
      milestone_1_status: 'PAID',
      status: 'AWAITING_SHEET',
      state: 'AWAITING_SHEET'
    });
    const anonStatus = createMockReqRes({
      method: 'GET',
      url: `/api/checkout-status?session_id=${encodeURIComponent(orderSessionId)}`
    });
    await checkoutStatusHandler(anonStatus.req, anonStatus.res);
    assert.equal(anonStatus.res.statusCode, 200);
    assert.equal(anonStatus.getJson().data.order.buyerEmail, undefined);
    assert.equal(anonStatus.getJson().data.order.stripeCustomerId, undefined);

    const ownerStatus = createMockReqRes({
      method: 'GET',
      url: `/api/checkout-status?session_id=${encodeURIComponent(orderSessionId)}`,
      headers: { authorization: `Bearer ${portalToken}` }
    });
    await checkoutStatusHandler(ownerStatus.req, ownerStatus.res);
    assert.equal(ownerStatus.res.statusCode, 200);
    assert.equal(ownerStatus.getJson().data.order.buyerEmail, 'owner@valleyair.example');

    // 4. Owner fetches orders via cookie & updates intake + sheet upload -> transitions to IN_BUILD
    const ownerOrders = createMockReqRes({
      method: 'GET',
      url: '/api/orders',
      headers: { cookie: portalCookie }
    });
    await ordersHandler(ownerOrders.req, ownerOrders.res);
    assert.equal(ownerOrders.res.statusCode, 200);
    assert.equal(ownerOrders.getJson().data.orders.length, 1);
    assert.equal(ownerOrders.getJson().data.orders[0].orderId, orderId);

    const intakeUpdate = createMockReqRes({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${portalToken}` },
      body: {
        action: 'save_intake',
        orderId,
        attachmentName: '=malicious.csv',
        intake: { trade: 'HVAC', trucks: '6 trucks', notes: 'Add flat-rate tiers' }
      }
    });
    await ordersHandler(intakeUpdate.req, intakeUpdate.res);
    assert.equal(intakeUpdate.res.statusCode, 200);
    assert.equal(intakeUpdate.getJson().data.order.status, 'IN_BUILD');
    assert.equal(intakeUpdate.getJson().data.order.attachmentName.startsWith('='), false);

    // 5. Different portal buyer registers & logs in, cannot access owner's order or admin queue
    const otherRegister = createMockReqRes({
      method: 'POST',
      url: '/api/session',
      body: {
        action: 'portal_register',
        email: 'other@shop.example',
        shopName: 'Other Shop',
        password: 'OtherShopPassword1!'
      }
    });
    await sessionHandler(otherRegister.req, otherRegister.res);
    assert.equal(otherRegister.res.statusCode, 200);
    const otherToken = otherRegister.getJson().data.portalToken;
    assert.ok(otherToken);

    const dupRegister = createMockReqRes({
      method: 'POST',
      url: '/api/session',
      body: {
        action: 'portal_register',
        email: 'other@shop.example',
        shopName: 'Other Shop',
        password: 'AnotherPassword1!'
      }
    });
    await sessionHandler(dupRegister.req, dupRegister.res);
    assert.equal(dupRegister.res.statusCode, 409);

    const forbiddenIntake = createMockReqRes({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${otherToken}` },
      body: { action: 'save_intake', orderId, attachmentName: 'hack.csv' }
    });
    await ordersHandler(forbiddenIntake.req, forbiddenIntake.res);
    assert.equal(forbiddenIntake.res.statusCode, 403);

    const forbiddenAdminQueue = createMockReqRes({
      method: 'GET',
      url: '/api/orders?scope=all',
      headers: { authorization: `Bearer ${otherToken}` }
    });
    await ordersHandler(forbiddenAdminQueue.req, forbiddenAdminQueue.res);
    assert.equal(forbiddenAdminQueue.res.statusCode, 403);

    // 6. First-run admin password claim & login via /api/session
    const claimAdmin = createMockReqRes({
      method: 'POST',
      url: '/api/session',
      body: { action: 'admin_claim', password: 'StrongAdminPassword123!' }
    });
    await sessionHandler(claimAdmin.req, claimAdmin.res);
    assert.equal(claimAdmin.res.statusCode, 200);
    const adminToken = claimAdmin.getJson().data.adminToken;
    assert.ok(adminToken);

    // Second claim must fail with 409
    const duplicateClaim = createMockReqRes({
      method: 'POST',
      url: '/api/session',
      body: { action: 'admin_claim', password: 'AnotherPassword123!' }
    });
    await sessionHandler(duplicateClaim.req, duplicateClaim.res);
    assert.equal(duplicateClaim.res.statusCode, 409);

    // Admin fetches full build queue & marks build READY_FOR_HANDOFF using proxy-safe X-Admin-Token
    const adminQueue = createMockReqRes({
      method: 'GET',
      url: '/api/orders?scope=all',
      headers: { 'x-admin-token': adminToken }
    });
    await ordersHandler(adminQueue.req, adminQueue.res);
    assert.equal(adminQueue.res.statusCode, 200);
    assert.equal(adminQueue.getJson().data.orders.length, 1);

    const markReady = createMockReqRes({
      method: 'POST',
      url: '/api/orders',
      headers: { 'x-admin-token': adminToken },
      body: { action: 'mark_ready', orderId }
    });
    await ordersHandler(markReady.req, markReady.res);
    assert.equal(markReady.res.statusCode, 200);
    assert.equal(markReady.getJson().data.order.status, 'READY_FOR_HANDOFF');

    // 7. Milestone 2 charge rejects unauthenticated callers (401)
    const unauthM2 = createMockReqRes({
      method: 'POST',
      url: '/api/charge-milestone-2',
      body: { orderId }
    });
    await chargeMilestone2Handler(unauthM2.req, unauthM2.res);
    assert.equal(unauthM2.res.statusCode, 401);

    // 8. Handoff zip gates: 401 unauth, 403 wrong user, 402 unpaid balance, 409 not HANDED_OFF, 200 clean zip
    const zipUnauth = createMockReqRes({ method: 'GET', url: `/api/handoff-zip?orderId=${encodeURIComponent(orderId)}` });
    await handoffZipHandler(zipUnauth.req, zipUnauth.res);
    assert.equal(zipUnauth.res.statusCode, 401);

    const zipForbidden = createMockReqRes({
      method: 'GET',
      url: `/api/handoff-zip?orderId=${encodeURIComponent(orderId)}`,
      headers: { authorization: `Bearer ${otherToken}` }
    });
    await handoffZipHandler(zipForbidden.req, zipForbidden.res);
    assert.equal(zipForbidden.res.statusCode, 403);

    const zipUnpaid = createMockReqRes({
      method: 'GET',
      url: `/api/handoff-zip?orderId=${encodeURIComponent(orderId)}`,
      headers: { authorization: `Bearer ${portalToken}` }
    });
    await handoffZipHandler(zipUnpaid.req, zipUnpaid.res);
    assert.equal(zipUnpaid.res.statusCode, 402);

    // Mark balance settled + HANDED_OFF and verify clean single-tenant zip
    saveServerOrder({
      orderId,
      balance_due_cents: 0,
      balanceDueCents: 0,
      milestone_2_status: 'PAID',
      status: 'HANDED_OFF',
      state: 'HANDED_OFF'
    });
    const zipOk = createMockReqRes({
      method: 'GET',
      url: `/api/handoff-zip?orderId=${encodeURIComponent(orderId)}`,
      headers: { authorization: `Bearer ${portalToken}` }
    });
    await handoffZipHandler(zipOk.req, zipOk.res);
    assert.equal(zipOk.res.statusCode, 200);
    assert.equal(zipOk.res.getHeader('content-type'), 'application/zip');

    const loadedZip = await JSZip.loadAsync(zipOk.getBuffer());
    const zipPaths = Object.keys(loadedZip.files);
    assert.ok(zipPaths.includes('index.html'));
    assert.ok(zipPaths.includes('HANDOFF.md'));
    assert.ok(zipPaths.includes('RULEBOOK.md'));
    assert.ok(zipPaths.includes('OWNER-KEYS.md'));
    assert.equal(zipPaths.some((p) => p.includes('admin') || p.includes('stripe-webhook') || p.includes('.env')), false);

    // 9. Sandbox demo rejects unauthenticated callers (401) and live keys (403)
    const demoUnauth = createMockReqRes({ method: 'POST', url: '/api/sandbox-demo', body: {} });
    await sandboxDemoHandler(demoUnauth.req, demoUnauth.res);
    assert.equal(demoUnauth.res.statusCode, 401);

    process.env.ADMIN_SECRET = 'test-live-check-secret';
    process.env.STRIPE_SECRET_KEY = 'sk_live_blocked_check_12345';
    const demoLiveBlocked = createMockReqRes({
      method: 'POST',
      url: '/api/sandbox-demo',
      headers: { 'x-admin-token': 'test-live-check-secret' },
      body: {}
    });
    await sandboxDemoHandler(demoLiveBlocked.req, demoLiveBlocked.res);
    assert.equal(demoLiveBlocked.res.statusCode, 403);
    assert.equal(demoLiveBlocked.getJson().error.code, 'SANDBOX_ONLY');
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.ADMIN_SECRET;
  } finally {
    resetServerStoreForTests();
    if (prevStripeKey !== undefined) process.env.STRIPE_SECRET_KEY = prevStripeKey;
    if (prevAdminSecret !== undefined) process.env.ADMIN_SECRET = prevAdminSecret;
  }
});

test('admin login token, adaptive cookies, and sample queue seed/clear enforce security and cleanup', async () => {
  resetServerStoreForTests();
  const prevAdminSecret = process.env.ADMIN_SECRET;
  const { default: sessionHandler } = await import('../api/session.js');
  const { default: ordersHandler } = await import('../api/orders.js');
  const { default: handoffZipHandler } = await import('../api/handoff-zip.js');
  const { saveServerOrder } = await import('../api/_lib/store.js');

  function createMockReqRes({ method = 'GET', url = '/', headers = {}, body = null } = {}) {
    const req = { method, url, headers: { ...headers }, body };
    const resHeaders = new Map();
    const chunks = [];
    const res = {
      statusCode: 200,
      headersSent: false,
      setHeader(name, value) { resHeaders.set(String(name).toLowerCase(), value); },
      getHeader(name) { return resHeaders.get(String(name).toLowerCase()); },
      end(data) {
        this.headersSent = true;
        if (data !== undefined && data !== null) chunks.push(Buffer.isBuffer(data) ? data : Buffer.from(String(data)));
      }
    };
    return {
      req,
      res,
      getJson() { return JSON.parse(Buffer.concat(chunks).toString('utf8')); },
      getHeader(name) { return resHeaders.get(String(name).toLowerCase()); }
    };
  }

  try {
    process.env.ADMIN_SECRET = 'admin-verify-pass-77';

    // Real order should survive sample clear
    saveServerOrder({
      orderId: 'REAL-ORD-100',
      sku: AUDIT_ITEM.sku,
      buyer_email: 'real@contractor.example',
      status: 'AWAITING_SHEET',
      state: 'AWAITING_SHEET'
    });

    // Local HTTP login emits SameSite=Lax cookie + X-Admin-Token usable immediately
    const localLogin = createMockReqRes({
      method: 'POST',
      url: '/api/session',
      headers: { host: '127.0.0.1:3000', 'x-requested-with': 'XMLHttpRequest' },
      body: { action: 'admin_login', secret: 'admin-verify-pass-77' }
    });
    await sessionHandler(localLogin.req, localLogin.res);
    assert.equal(localLogin.res.statusCode, 200);
    const adminToken = localLogin.getJson().data.adminToken;
    assert.ok(adminToken);
    const localCookies = localLogin.getHeader('set-cookie');
    assert.ok(Array.isArray(localCookies) && localCookies[0].includes('SameSite=Lax'));
    assert.equal(localCookies[0].includes('Secure;'), false);

    // HTTPS proxy login emits Secure; SameSite=None; Partitioned
    const httpsLogin = createMockReqRes({
      method: 'POST',
      url: '/api/session',
      headers: { host: 'localhost:3000', 'x-forwarded-proto': 'https', 'x-requested-with': 'XMLHttpRequest' },
      body: { action: 'admin_login', secret: 'admin-verify-pass-77' }
    });
    await sessionHandler(httpsLogin.req, httpsLogin.res);
    const httpsCookies = httpsLogin.getHeader('set-cookie');
    assert.ok(Array.isArray(httpsCookies) && httpsCookies[0].includes('Secure; SameSite=None; Partitioned'));

    // Non-admin blocked from seed_demo_orders
    const seedUnauth = createMockReqRes({
      method: 'POST',
      url: '/api/orders',
      headers: { 'x-requested-with': 'XMLHttpRequest' },
      body: { action: 'seed_demo_orders' }
    });
    await ordersHandler(seedUnauth.req, seedUnauth.res);
    assert.equal(seedUnauth.res.statusCode, 401);

    // Admin seeds sample queue orders via X-Admin-Token
    const seedOk = createMockReqRes({
      method: 'POST',
      url: '/api/orders',
      headers: { 'x-admin-token': adminToken, 'x-requested-with': 'XMLHttpRequest' },
      body: { action: 'seed_demo_orders' }
    });
    await ordersHandler(seedOk.req, seedOk.res);
    assert.equal(seedOk.res.statusCode, 200);
    assert.equal(seedOk.getJson().data.seeded.length, 3);

    // Handed-off sample order produces downloadable .zip
    const demoZip = createMockReqRes({
      method: 'GET',
      url: '/api/handoff-zip?orderId=DEMO-BLD-002',
      headers: { 'x-admin-token': adminToken }
    });
    await handoffZipHandler(demoZip.req, demoZip.res);
    assert.equal(demoZip.res.statusCode, 200);
    assert.equal(demoZip.getHeader('content-type'), 'application/zip');

    // Clear removes sample orders while preserving real orders
    const clearOk = createMockReqRes({
      method: 'POST',
      url: '/api/orders',
      headers: { 'x-admin-token': adminToken, 'x-requested-with': 'XMLHttpRequest' },
      body: { action: 'clear_demo_orders' }
    });
    await ordersHandler(clearOk.req, clearOk.res);
    assert.equal(clearOk.res.statusCode, 200);
    assert.equal(clearOk.getJson().data.removed, 3);

    const queueAfter = createMockReqRes({
      method: 'GET',
      url: '/api/orders?scope=all',
      headers: { 'x-admin-token': adminToken }
    });
    await ordersHandler(queueAfter.req, queueAfter.res);
    assert.equal(queueAfter.res.statusCode, 200);
    assert.deepEqual(queueAfter.getJson().data.orders.map((o) => o.orderId), ['REAL-ORD-100']);

    // Simulate Vercel serverless container missing env secrets
    resetServerStoreForTests();
    delete process.env.ADMIN_SECRET;
    process.env.VERCEL = '1';
    const vercelGet = createMockReqRes({ method: 'GET', url: '/api/session' });
    await sessionHandler(vercelGet.req, vercelGet.res);
    assert.equal(vercelGet.res.statusCode, 200);
    assert.equal(vercelGet.getJson().data.stableSigningSecret, false);
    assert.ok(vercelGet.getJson().data.setupNotice.includes('Vercel'));

    const vercelClaim = createMockReqRes({
      method: 'POST',
      url: '/api/session',
      headers: { 'x-requested-with': 'XMLHttpRequest' },
      body: { action: 'admin_claim', password: 'claim-password-123' }
    });
    await sessionHandler(vercelClaim.req, vercelClaim.res);
    assert.equal(vercelClaim.res.statusCode, 503);
    assert.equal(vercelClaim.getJson().error.code, 'ENV_SECRETS_MISSING');
  } finally {
    resetServerStoreForTests();
    delete process.env.VERCEL;
    if (prevAdminSecret !== undefined) process.env.ADMIN_SECRET = prevAdminSecret;
    else delete process.env.ADMIN_SECRET;
  }
});

test('shop workbench engines preserve integer-cent Reg 1521, dispatch capacity, and job-costing math', () => {
  const hvacQuote = computeQuoteWorkbench({
    ...createInitialQuoteState('HVAC'),
    scope: 'Replace',
    tonnage: '4T',
    refrigerant: 'R-454B',
    laborHours: 6,
    materialDollars: 1800,
    afterHours: true,
    permitFee: true,
    waiveDiagnostic: true
  });
  assert.ok(Number.isSafeInteger(hvacQuote.totalCents) && hvacQuote.totalCents > 0);
  assert.equal(hvacQuote.specSummary, '4T · R-454B');
  assert.equal(hvacQuote.toggleBadges.waiveDiagnostic.text, '-$99.00');

  const exemptQuote = computeQuoteWorkbench({
    ...createInitialQuoteState('Plumbing'),
    pipeId: '1"',
    waterHeater: 'Tankless',
    taxMode: 'exempt'
  });
  assert.equal(exemptQuote.specSummary, '1" Pipe · Tankless');
  assert.ok(exemptQuote.rows.some((r) => r.label.includes('0%') && r.value === '$0.00'));

  const elecQuote = computeQuoteWorkbench({
    ...createInitialQuoteState('Electrical'),
    scope: 'Replace',
    serviceAmps: '200A',
    circuit: '240V EV'
  });
  assert.equal(elecQuote.specSummary, '200A · 240V EV');

  const dispatchNeedPull = computeDispatchWorkbench({
    ...createInitialDispatchState('HVAC'),
    durationHours: 4,
    partsConfirmed: false,
    twoTechAssist: true
  });
  assert.ok(dispatchNeedPull.rows.some((r) => r.label === 'Wrench + Drive + Pull' && r.value.includes('+ 20m')));
  assert.equal(dispatchNeedPull.toggleBadges.partsConfirmed.text, '+20m Parts Run');

  const costing = computeJobCostingWorkbench({
    ...createInitialCostingState(),
    targetMarginPct: 55,
    actualHours: 4,
    materialDollars: 1000,
    burdenedLabor: true,
    salesCommission: true,
    warrantyReserve: true
  });
  assert.ok(Number.isSafeInteger(costing.recommendedSellCents));
  assert.ok(Number.isSafeInteger(costing.netProfitCents));
  assert.ok(costing.recommendedSellCents > 250000);
});

test('all 16 tool engines pass T2 ROUND_HALF_UP (.005), T3 zero/neg/empty/null/NaN, T4 max/100%, and T5 determinism', () => {
  assert.equal(AI_ENABLED, false);

  // Verify notorious IEEE-754 half-cent edge case 35.855 -> $35.86 (3586 cents, not 3585)
  const permitTool = TOOL_ENGINES['tool-11-permit-title24-hers'];
  const permitHalfUp = permitTool.compute({
    jurisdiction: 'ladbs',
    stage: 'hers',
    permitFee: '35.855',
    hersFee: '0'
  });
  assert.equal(permitHalfUp.totalValue, '$35.86');

  const wbHalfUp = computeQuoteWorkbench({
    ...createInitialQuoteState('HVAC'),
    scope: 'Repair',
    materialDollars: '35.855',
    laborHours: 1,
    taxMode: 'exempt',
    partsMarkupPct: 0,
    waiveDiagnostic: true
  });
  assert.ok(wbHalfUp.rows.some((r) => r.isInternal));
  assert.ok(typeof wbHalfUp.marginBadgeText === 'string' && wbHalfUp.marginBadgeText.includes('%'));

  for (const [id, eng] of Object.entries(TOOL_ENGINES)) {
    const def = Object.fromEntries(eng.fields.map((f) => [f.key, f.value]));
    const r1 = eng.compute(def);
    const r2 = eng.compute(def);
    assert.deepEqual(r1, r2, `${id} must be deterministic across repeated runs`);

    for (const badInput of ['0', '-1', '', null, NaN, '1e12', 1e12]) {
      const payload = Object.fromEntries(eng.fields.map((f) => [f.key, badInput]));
      const out = eng.compute(payload);
      assert.ok(out && typeof out.totalValue === 'string', `${id} failed on input=${String(badInput)}`);
      assert.equal(/NaN|Infinity|undefined/.test(JSON.stringify(out)), false, `${id} emitted invalid number on ${String(badInput)}`);
    }

    const maxMargin = eng.compute({
      ...def,
      targetMargin: '100',
      markupPct: '100',
      overheadPct: '100',
      gcMarkup: '100',
      wastePct: '100',
      markup: '100'
    });
    assert.equal(/NaN|Infinity|undefined/.test(JSON.stringify(maxMargin)), false, `${id} failed on 100% margin/markup`);
  }
});

