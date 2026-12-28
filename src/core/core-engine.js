// YouRadius.com v1.1.9 — Deterministic Core Engine (Ported from ServiceQuote Lite)
// AI_ENABLED = false | Integer-cent ROUND_HALF_UP | Number.isSafeInteger guards

export const AI_ENABLED = false;
export const SCHEMA_VERSION = "youradius.quote.v1.1.9";
export const DEFAULT_TAX_BPS = 950; // 9.50% LA baseline
export const DEFAULT_AUDIT_PRICE_CENTS = 4900; // $49.00
export const DEFAULT_CREDIT_EXPIRES_DAYS = 30;
export const ADDITIONAL_TOOL_DISCOUNT_BPS = 500; // 5% off total per tool added after the first

export function assertSafeInt(value, label) {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer.`);
  }
  return value;
}

export function divRoundHalfUp(numerator, denominator) {
  assertSafeInt(numerator, "numerator");
  assertSafeInt(denominator, "denominator");
  if (denominator <= 0) {
    throw new Error("denominator must be a positive integer.");
  }
  if (numerator >= 0) {
    return Math.floor((numerator + Math.floor(denominator / 2)) / denominator);
  }
  return -Math.floor((-numerator + Math.floor(denominator / 2)) / denominator);
}

export function computeLaborCents(laborMinutes, laborRateCentsPerHour) {
  assertSafeInt(laborMinutes, "laborMinutes");
  assertSafeInt(laborRateCentsPerHour, "laborRateCentsPerHour");
  if (laborMinutes < 0 || laborRateCentsPerHour < 0) {
    throw new Error("Labor values cannot be negative.");
  }
  return divRoundHalfUp(laborMinutes * laborRateCentsPerHour, 60);
}

export function computeTaxCents(taxableCents, taxBps = DEFAULT_TAX_BPS) {
  assertSafeInt(taxableCents, "taxableCents");
  assertSafeInt(taxBps, "taxBps");
  if (taxableCents < 0 || taxBps < 0 || taxBps > 10000) {
    throw new Error("Tax inputs out of valid range.");
  }
  return divRoundHalfUp(taxableCents * taxBps, 10000);
}

export function validateQuoteInputs(state) {
  if (!state || typeof state !== "object") {
    return { valid: false, error: "Quote state must be an object." };
  }
  if (state.aiEnabled !== false) {
    return { valid: false, error: "Zero-AI invariant violated: aiEnabled must be false." };
  }
  const taxBps = state.taxBps ?? DEFAULT_TAX_BPS;
  if (!Number.isSafeInteger(taxBps) || taxBps < 0 || taxBps > 10000) {
    return { valid: false, error: "taxBps must be an integer between 0 and 10000." };
  }
  if (!Array.isArray(state.rateCards) || !Array.isArray(state.lineItems)) {
    return { valid: false, error: "rateCards and lineItems must be arrays." };
  }
  const cardMap = new Map();
  for (const card of state.rateCards) {
    if (!card || !card.id || !Number.isSafeInteger(card.laborRateCentsPerHour) || !Number.isSafeInteger(card.dispatchFeeCents)) {
      return { valid: false, error: "Invalid rateCard entry." };
    }
    cardMap.set(card.id, card);
  }
  for (const item of state.lineItems) {
    if (!item || !cardMap.has(item.rateCardId)) {
      return { valid: false, error: "Line item references unknown rateCardId." };
    }
    if (!Number.isSafeInteger(item.laborMinutes) || item.laborMinutes < 0) {
      return { valid: false, error: "laborMinutes must be a non-negative safe integer." };
    }
    if (!Number.isSafeInteger(item.materialsCents) || item.materialsCents < 0) {
      return { valid: false, error: "materialsCents must be a non-negative safe integer." };
    }
  }
  return { valid: true, cardMap, taxBps };
}

export function calculateQuote(state, lastValidState = null) {
  const check = validateQuoteInputs(state);
  if (!check.valid) {
    return {
      ok: false,
      error: check.error,
      state: lastValidState,
      totals: lastValidState ? lastValidState.lastValidTotals : null
    };
  }
  let laborCents = 0;
  let dispatchCents = 0;
  let materialsCents = 0;
  for (const item of state.lineItems) {
    const card = check.cardMap.get(item.rateCardId);
    laborCents += computeLaborCents(item.laborMinutes, card.laborRateCentsPerHour);
    dispatchCents += card.dispatchFeeCents;
    materialsCents += item.materialsCents;
  }
  // CDTFA Reg 1521 parts-only tax option (materialsCents taxable)
  const taxableCents = materialsCents;
  const subtotalCents = laborCents + dispatchCents + materialsCents;
  const taxCents = computeTaxCents(taxableCents, check.taxBps);
  const totalCents = subtotalCents + taxCents;

  const totals = { laborCents, dispatchCents, materialsCents, subtotalCents, taxCents, totalCents };
  const nextState = { ...state, lastValidTotals: totals };
  return { ok: true, error: null, state: nextState, totals };
}

// $49 Audit Credit is strictly tracked outside quote/tax math
export function applyAuditCreditOutsideQuote(totalCents, auditCreditCents = DEFAULT_AUDIT_PRICE_CENTS, isWithin30Days = false) {
  assertSafeInt(totalCents, "totalCents");
  assertSafeInt(auditCreditCents, "auditCreditCents");
  const applied = isWithin30Days ? Math.min(totalCents, Math.max(0, auditCreditCents)) : 0;
  return {
    quoteTotalCents: totalCents,
    auditCreditAppliedCents: applied,
    netInvoiceCents: totalCents - applied
  };
}

export const AUDIT_ITEM = Object.freeze({
  id: "audit-sheet-quote-49",
  name: "72-Hour Sheet & Quote Audit",
  priceCents: DEFAULT_AUDIT_PRICE_CENTS,
  creditWindowDays: DEFAULT_CREDIT_EXPIRES_DAYS,
  kind: "audit"
});

export function isAuditBagItem(entry) {
  return Boolean(entry && (entry.id === AUDIT_ITEM.id || entry.kind === "audit"));
}

export function computeBuildBundleSummary(items = []) {
  const safeItems = Array.isArray(items) ? items : [];
  const toolPrices = [];
  let auditCents = 0;
  let auditCount = 0;

  for (const entry of safeItems) {
    if (!entry) continue;
    assertSafeInt(entry.quantity, "item.quantity");
    assertSafeInt(entry.priceCents, "item.priceCents");
    if (isAuditBagItem(entry)) {
      auditCount += entry.quantity;
      auditCents += entry.priceCents * entry.quantity;
    } else {
      for (let i = 0; i < entry.quantity; i += 1) {
        toolPrices.push(entry.priceCents);
      }
    }
  }

  const toolCount = toolPrices.length;
  const rawToolsCents = toolPrices.reduce((acc, p) => acc + p, 0);
  const extraTools = Math.max(0, toolCount - 1);
  const discountBps = extraTools > 0
    ? Math.min(10000, extraTools * ADDITIONAL_TOOL_DISCOUNT_BPS)
    : 0;
  const discountPct = discountBps / 100;
  const savingsCents = discountBps > 0
    ? divRoundHalfUp(rawToolsCents * discountBps, 10000)
    : 0;
  const toolsFinalCents = rawToolsCents - savingsCents;
  const rawGrandTotalCents = toolsFinalCents + auditCents;
  const auditCreditCents = toolCount > 0 && auditCount > 0
    ? Math.min(auditCents, DEFAULT_AUDIT_PRICE_CENTS)
    : 0;
  const grandTotalCents = rawGrandTotalCents - auditCreditCents;

  let bundleTier = "none";
  let bundleLabel = "No tools selected";
  if (toolCount === 1) {
    bundleTier = "single";
    bundleLabel = "Full Price (1st tool)";
  } else if (toolCount > 1) {
    bundleTier = "multi-tool";
    bundleLabel = `${discountPct}% Off Total (+${extraTools} extra tool${extraTools === 1 ? "" : "s"})`;
  }

  let nextTier = null;
  if (toolCount >= 1 && toolCount < 16 && discountBps < 10000) {
    const nextPct = (discountBps + ADDITIONAL_TOOL_DISCOUNT_BPS) / 100;
    nextTier = {
      label: `${nextPct}% Off Total`,
      needed: 1,
      discountPct: nextPct
    };
  }

  return {
    toolCount,
    extraTools,
    discountBps,
    discountPct,
    auditCount,
    auditCents,
    auditCreditCents,
    rawToolsCents,
    toolsFinalCents,
    savingsCents,
    rawGrandTotalCents,
    grandTotalCents,
    bundleTier,
    bundleLabel,
    nextTier
  };
}

function summarizeBagItems(items) {
  let itemCount = 0;
  let rawSubtotalCents = 0;
  for (const entry of items) {
    assertSafeInt(entry.quantity, "item.quantity");
    assertSafeInt(entry.priceCents, "item.priceCents");
    itemCount += entry.quantity;
    rawSubtotalCents += entry.priceCents * entry.quantity;
  }
  const bundle = computeBuildBundleSummary(items);
  return {
    items,
    itemCount,
    rawSubtotalCents,
    subtotalCents: bundle.grandTotalCents,
    savingsCents: bundle.savingsCents,
    bundle
  };
}

export function createEmptyBag() {
  return summarizeBagItems([]);
}

export function addItemToBag(bag, item) {
  const baseItems = bag && Array.isArray(bag.items) ? bag.items : [];
  if (!item || typeof item.id !== "string" || item.id.length === 0) {
    throw new Error("Bag item must include a valid id.");
  }
  if (typeof item.name !== "string" || item.name.length === 0) {
    throw new Error("Bag item must include a valid name.");
  }
  assertSafeInt(item.priceCents, "item.priceCents");
  if (item.priceCents < 0) {
    throw new Error("Bag item priceCents cannot be negative.");
  }
  const existing = baseItems.find((entry) => entry.id === item.id);
  const nextItems = existing
    ? baseItems.map((entry) => (
      entry.id === item.id
        ? { ...entry, quantity: entry.quantity + 1 }
        : { ...entry }
    ))
    : [
      ...baseItems.map((entry) => ({ ...entry })),
      {
        id: item.id,
        name: item.name,
        priceCents: item.priceCents,
        creditWindowDays: Number.isSafeInteger(item.creditWindowDays) ? item.creditWindowDays : 0,
        kind: item.kind === "audit" ? "audit" : "tool",
        quantity: 1
      }
    ];
  return summarizeBagItems(nextItems);
}

export function toggleToolInBag(bag, tool, shouldInclude) {
  const baseItems = bag && Array.isArray(bag.items) ? bag.items : [];
  if (!tool || typeof tool.id !== "string" || tool.id.length === 0) {
    throw new Error("Tool must include a valid id.");
  }
  if (!shouldInclude) {
    return removeItemFromBag(bag, tool.id);
  }
  const existing = baseItems.find((entry) => entry.id === tool.id);
  if (existing) {
    const nextItems = baseItems.map((entry) => (
      entry.id === tool.id ? { ...entry, quantity: 1 } : { ...entry }
    ));
    return summarizeBagItems(nextItems);
  }
  const priceCents = Number.isSafeInteger(tool.foundingPriceCents)
    ? tool.foundingPriceCents
    : tool.priceCents;
  const name = tool.name || tool.title;
  return addItemToBag(bag, {
    id: tool.id,
    name,
    priceCents,
    creditWindowDays: 0,
    kind: "tool"
  });
}

export function removeItemFromBag(bag, itemId) {
  const baseItems = bag && Array.isArray(bag.items) ? bag.items : [];
  const nextItems = baseItems
    .filter((entry) => entry.id !== itemId)
    .map((entry) => ({ ...entry }));
  return summarizeBagItems(nextItems);
}
