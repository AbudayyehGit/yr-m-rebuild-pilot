import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  AUDIT_ITEM,
  divRoundHalfUp,
  computeLaborCents,
  computeTaxCents,
  calculateQuote,
  applyAuditCreditOutsideQuote,
  createEmptyBag,
  addItemToBag,
  removeItemFromBag
} from '../src/core/core-engine.js';
import { TOOL_CATALOG } from '../src/data/catalog-data.js';
import { TOOL_ENGINES } from '../src/engines/tool-engines.js';

test('core invariants match schema contract', () => {
  const schema = JSON.parse(fs.readFileSync(new URL('../schemas/quote.schema.json', import.meta.url), 'utf8'));
  assert.equal(AI_ENABLED, false);
  assert.equal(SCHEMA_VERSION, schema.properties.schema.const);
  assert.equal(DEFAULT_TAX_BPS, schema.properties.taxBps.default);
  assert.equal(DEFAULT_AUDIT_PRICE_CENTS, schema.properties.auditTracking.properties.auditCreditCents.const);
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

test('applyAuditCreditOutsideQuote keeps quote total unchanged', () => {
  const active = applyAuditCreditOutsideQuote(59500, DEFAULT_AUDIT_PRICE_CENTS, true);
  assert.deepEqual(active, {
    quoteTotalCents: 59500,
    auditCreditAppliedCents: 3900,
    netInvoiceCents: 55600
  });
  const expired = applyAuditCreditOutsideQuote(59500, DEFAULT_AUDIT_PRICE_CENTS, false);
  assert.equal(expired.auditCreditAppliedCents, 0);
  assert.equal(expired.netInvoiceCents, 59500);
});

test('bag operations accumulate and remove items deterministically', () => {
  let bag = createEmptyBag();
  bag = addItemToBag(bag, AUDIT_ITEM);
  bag = addItemToBag(bag, AUDIT_ITEM);
  assert.equal(bag.itemCount, 2);
  assert.equal(bag.subtotalCents, 7800);
  bag = removeItemFromBag(bag, AUDIT_ITEM.id);
  assert.equal(bag.itemCount, 0);
  assert.equal(bag.subtotalCents, 0);
});

test('all 10 catalog tools have working engines and existing representative images', () => {
  assert.equal(TOOL_CATALOG.length, 10);
  const seenImages = new Set();
  for (const tool of TOOL_CATALOG) {
    const engine = TOOL_ENGINES[tool.id];
    assert.ok(engine, `Missing engine for ${tool.id}`);
    const defaults = Object.fromEntries(engine.fields.map((f) => [f.key, f.value]));
    const out = engine.compute(defaults);
    assert.ok(Array.isArray(out.rows) && out.rows.length > 0);
    assert.ok(typeof out.totalValue === 'string' && out.totalValue.length > 0);
    assert.ok(typeof out.badgeText === 'string' && out.badgeText.length > 0);

    assert.ok(typeof tool.image === 'string' && tool.image.length > 0, `Missing image for ${tool.id}`);
    assert.ok(typeof tool.imageAlt === 'string' && tool.imageAlt.length > 0, `Missing imageAlt for ${tool.id}`);
    assert.equal(seenImages.has(tool.image), false, `Duplicate image for ${tool.id}: ${tool.image}`);
    seenImages.add(tool.image);
    const diskRel = tool.image.startsWith('/assets/')
      ? `../public${tool.image}`
      : `..${tool.image}`;
    assert.ok(fs.existsSync(new URL(diskRel, import.meta.url)), `Image file missing: ${tool.image}`);
  }
});
