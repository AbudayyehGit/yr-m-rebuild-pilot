// TrueShopCalc v1.1.9 — Exact Integer-Cent Quote & Pricing Engine
// AI_ENABLED = false | Integer-cent ROUND_HALF_UP | Number.isSafeInteger guards

export const AI_ENABLED = false;
export const SCHEMA_VERSION = "trueshopcalc.quote.v1.1.9";
export const DEFAULT_TAX_BPS = 950; // 9.50% LA baseline
export const DEFAULT_AUDIT_PRICE_CENTS = 9900; // $99.00
export const FOUNDER_CREDIT_CENTS = 4900; // $49.00
const DEFAULT_CREDIT_EXPIRES_DAYS = 30;
export const ADDITIONAL_TOOL_DISCOUNT_BPS_STEP = 500; // +5% for each tool after the first
export const MAX_MULTI_TOOL_DISCOUNT_BPS = 2500; // 25% maximum (6+ tools)
export const PRICING_TIERS = Object.freeze({
  flagship: Object.freeze({ key: "flagship", label: "Flagship", priceCents: 19900, bestFor: "Best for full multi-trade dispatch, margin, & job-costing estimators" }),
  trade: Object.freeze({ key: "trade", label: "Trade & Compliance", priceCents: 14900, bestFor: "Best for Reg 1521 tax-split & permit/code calculators" }),
  field: Object.freeze({ key: "field", label: "Field & Calc", priceCents: 12900, bestFor: "Best for fast truck-side flat-rate & diagnostic quoting" })
});

function assertSafeInt(value, label) {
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

function validateQuoteInputs(state) {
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

// $49.00 Founder Credit (within 30 days, build/tool purchases only) is strictly tracked outside quote/tax math
export function applyAuditCreditOutsideQuote(totalCents, auditCreditCents = FOUNDER_CREDIT_CENTS, isWithin30Days = false) {
  assertSafeInt(totalCents, "totalCents");
  assertSafeInt(auditCreditCents, "auditCreditCents");
  const applied = isWithin30Days ? Math.min(totalCents, Math.max(0, auditCreditCents)) : 0;
  return {
    quoteTotalCents: totalCents,
    auditCreditAppliedCents: applied,
    netInvoiceCents: totalCents - applied
  };
}

export const CART_UI_STRINGS = Object.freeze({
  cartLabel: "Cart",
  addToCartCta: "Add to Cart",
  emptyCartText: "Your cart is empty"
});

export const AUDIT_ITEM = Object.freeze({
  id: "audit-sheet-quote-99",
  sku: "TSC-AUD-099",
  name: "Sheet & Quote Audit",
  priceCents: DEFAULT_AUDIT_PRICE_CENTS,
  amountCents: 9900,
  regularCents: 9900,
  billing: "one_time",
  depositCents: 9900,
  balanceCents: 0,
  creditWindowDays: DEFAULT_CREDIT_EXPIRES_DAYS,
  kind: "audit"
});

export const BUILD_OFFERS = Object.freeze([
  Object.freeze({
    id: "build-starter-tool",
    sku: "TSC-BLD-595",
    name: "Starter Tool",
    priceCents: 59500,
    amountCents: 59500,
    regularCents: 150000,
    billing: "split_50_50",
    depositCents: 29750,
    balanceCents: 29750,
    creditWindowDays: 0,
    kind: "build"
  }),
  Object.freeze({
    id: "build-shop-build",
    sku: "TSC-BLD-1195",
    name: "Shop Build",
    priceCents: 119500,
    amountCents: 119500,
    regularCents: 320000,
    billing: "split_50_50",
    depositCents: 59750,
    balanceCents: 59750,
    creditWindowDays: 0,
    kind: "build"
  }),
  Object.freeze({
    id: "build-full-system",
    sku: "TSC-BLD-1795",
    name: "Full System",
    priceCents: 179500,
    amountCents: 179500,
    regularCents: 480000,
    billing: "split_50_50",
    depositCents: 89750,
    balanceCents: 89750,
    creditWindowDays: 0,
    kind: "build"
  })
]);

export const CHECKOUT_STATES = Object.freeze({
  DRAFT: "draft",
  VALIDATING: "validating",
  REDIRECTING_TO_STRIPE: "REDIRECTING_TO_STRIPE",
  PENDING_PAYMENT: "pending_payment",
  PAID: "paid",
  AWAITING_SHEET: "AWAITING_SHEET",
  AUDIT_IN_PROGRESS: "AUDIT_IN_PROGRESS",
  IN_BUILD: "IN_BUILD",
  READY_FOR_HANDOFF: "READY_FOR_HANDOFF",
  HANDED_OFF: "HANDED_OFF",
  REFUNDED: "REFUNDED",
  RECONCILIATION_REVIEW: "RECONCILIATION_REVIEW",
  FAILED: "failed"
});

const ALLOWED_CHECKOUT_TRANSITIONS = Object.freeze({
  draft: Object.freeze(["validating", "draft"]),
  validating: Object.freeze(["REDIRECTING_TO_STRIPE", "pending_payment", "draft", "failed"]),
  REDIRECTING_TO_STRIPE: Object.freeze(["pending_payment", "paid", "failed", "draft"]),
  pending_payment: Object.freeze(["paid", "AWAITING_SHEET", "AUDIT_IN_PROGRESS", "IN_BUILD", "RECONCILIATION_REVIEW", "failed", "draft"]),
  AWAITING_SHEET: Object.freeze(["AUDIT_IN_PROGRESS", "IN_BUILD", "READY_FOR_HANDOFF", "paid", "draft"]),
  AUDIT_IN_PROGRESS: Object.freeze(["paid", "REFUNDED", "draft"]),
  IN_BUILD: Object.freeze(["READY_FOR_HANDOFF", "HANDED_OFF", "REFUNDED"]),
  READY_FOR_HANDOFF: Object.freeze(["HANDED_OFF", "REFUNDED"]),
  HANDED_OFF: Object.freeze(["REFUNDED"]),
  REFUNDED: Object.freeze([]),
  RECONCILIATION_REVIEW: Object.freeze(["paid", "failed", "REFUNDED"]),
  paid: Object.freeze(["draft", "REFUNDED"]),
  failed: Object.freeze(["validating", "draft"])
});

export function transitionCheckoutState(currentState, nextState) {
  const from = ALLOWED_CHECKOUT_TRANSITIONS[currentState] ? currentState : CHECKOUT_STATES.DRAFT;
  if (!ALLOWED_CHECKOUT_TRANSITIONS[from].includes(nextState)) {
    throw new Error(`Invalid checkout transition: ${from} -> ${nextState}`);
  }
  return nextState;
}

function isAuditCartItem(entry) {
  return Boolean(entry && (entry.id === AUDIT_ITEM.id || entry.sku === AUDIT_ITEM.sku || entry.kind === "audit"));
}

function isBuildCartItem(entry) {
  return Boolean(entry && (entry.kind === "build" || (typeof entry.sku === "string" && entry.sku.startsWith("TSC-BLD-"))));
}

export function computeBuildBundleSummary(items = [], { applyFounderCredit = true } = {}) {
  const safeItems = Array.isArray(items) ? items : [];
  const toolPrices = [];
  let auditCents = 0;
  let auditCount = 0;
  let buildCents = 0;
  let buildDepositCents = 0;
  let buildBalanceCents = 0;
  let buildCount = 0;

  for (const entry of safeItems) {
    if (!entry) continue;
    assertSafeInt(entry.quantity, "item.quantity");
    const unitCents = Number.isSafeInteger(entry.amountCents) ? entry.amountCents : entry.priceCents;
    assertSafeInt(unitCents, "item.priceCents");
    if (isAuditCartItem(entry)) {
      auditCount += entry.quantity;
      auditCents += unitCents * entry.quantity;
    } else if (isBuildCartItem(entry)) {
      const dep = Number.isSafeInteger(entry.depositCents) ? entry.depositCents : divRoundHalfUp(unitCents, 2);
      const bal = Number.isSafeInteger(entry.balanceCents) ? entry.balanceCents : unitCents - dep;
      buildCount += entry.quantity;
      buildCents += unitCents * entry.quantity;
      buildDepositCents += dep * entry.quantity;
      buildBalanceCents += bal * entry.quantity;
    } else {
      for (let i = 0; i < entry.quantity; i += 1) {
        toolPrices.push(unitCents);
      }
    }
  }

  const toolCount = toolPrices.length;
  const rawToolsCents = toolPrices.reduce((acc, p) => acc + p, 0);
  const rawGrandTotalCents = rawToolsCents + auditCents + buildCents;
  // +5% stacking discount off the entire purchase total for each tool after the first, capped at 25% (6+ tools)
  const discountBps = toolCount >= 2
    ? Math.min(MAX_MULTI_TOOL_DISCOUNT_BPS, (toolCount - 1) * ADDITIONAL_TOOL_DISCOUNT_BPS_STEP)
    : 0;
  const multiToolDiscountCents = discountBps > 0
    ? divRoundHalfUp(rawGrandTotalCents * discountBps, 10000)
    : 0;
  const toolsDiscountCents = discountBps > 0
    ? divRoundHalfUp(rawToolsCents * discountBps, 10000)
    : 0;
  const toolsFinalCents = rawToolsCents - toolsDiscountCents;
  const afterDiscountTotalCents = rawGrandTotalCents - multiToolDiscountCents;
  // Founder Special: $49.00 credit applies ONLY to orders containing tools/builds (not audit-only)
  const eligibleCreditCap = buildCount > 0
    ? Math.max(buildDepositCents, toolsFinalCents)
    : toolsFinalCents;
  const auditCreditCents = (toolCount > 0 || buildCount > 0) && applyFounderCredit
    ? Math.min(eligibleCreditCap, FOUNDER_CREDIT_CENTS)
    : 0;
  const savingsCents = multiToolDiscountCents + auditCreditCents;
  const grandTotalCents = afterDiscountTotalCents - auditCreditCents;
  const dueTodayCents = buildCount > 0
    ? Math.max(0, buildDepositCents + rawToolsCents + auditCents - multiToolDiscountCents - auditCreditCents)
    : grandTotalCents;
  const balanceDueCents = buildBalanceCents;

  let bundleTier = "none";
  let bundleLabel = "No items selected";
  if (toolCount === 0 && buildCount === 0 && auditCount > 0) {
    bundleTier = "audit-only";
    bundleLabel = "Audit only ($99.00) — $49.00 Founder Credit toward any tool within 30 days (limit 1)";
  } else if (toolCount > 0 || buildCount > 0) {
    bundleTier = "founder-special";
    if (discountBps > 0 && auditCreditCents > 0) {
      bundleLabel = `Founder Special · $49.00 credit + ${discountBps / 100}%${discountBps >= MAX_MULTI_TOOL_DISCOUNT_BPS ? ' max' : ''} off entire purchase`;
    } else if (discountBps > 0) {
      bundleLabel = `${discountBps / 100}%${discountBps >= MAX_MULTI_TOOL_DISCOUNT_BPS ? ' max' : ''} off entire purchase`;
    } else if (auditCreditCents > 0) {
      bundleLabel = "Founder Special · $49.00 credit applied";
    } else {
      const count = toolCount + buildCount;
      bundleLabel = `${count} item${count === 1 ? "" : "s"} selected`;
    }
  }

  return {
    toolCount,
    buildCount,
    auditCount,
    auditCents,
    buildCents,
    buildDepositCents,
    buildBalanceCents,
    discountBps,
    multiToolDiscountCents,
    auditCreditCents,
    rawToolsCents,
    toolsFinalCents,
    savingsCents,
    rawGrandTotalCents,
    afterDiscountTotalCents,
    grandTotalCents,
    dueTodayCents,
    balanceDueCents,
    bundleTier,
    bundleLabel
  };
}

export function computeCheckoutOrderTotals({ items = [], applyFounderCredit = true } = {}) {
  const bundle = computeBuildBundleSummary(items, { applyFounderCredit });
  return {
    subtotalCents: bundle.rawGrandTotalCents,
    multiToolDiscountCents: bundle.multiToolDiscountCents,
    creditAppliedCents: bundle.auditCreditCents,
    dueTodayCents: bundle.dueTodayCents,
    balanceDueCents: bundle.balanceDueCents,
    grandTotalCents: bundle.grandTotalCents,
    bundle
  };
}

export function canPlaceBuildOrder(existingOrders = [], sku = "") {
  if (!String(sku).startsWith("TSC-BLD-")) return true;
  return !existingOrders.some(
    (order) => order && typeof order.sku === "string" && order.sku.startsWith("TSC-BLD-")
      && (
        order.state === CHECKOUT_STATES.PENDING_PAYMENT
        || order.state === CHECKOUT_STATES.PAID
        || order.state === CHECKOUT_STATES.AWAITING_SHEET
        || order.state === CHECKOUT_STATES.IN_BUILD
        || order.state === CHECKOUT_STATES.READY_FOR_HANDOFF
        || order.state === CHECKOUT_STATES.RECONCILIATION_REVIEW
      )
  );
}

export function createOrderRecord({
  orderId,
  sku,
  tradeRoute,
  shopName,
  contactEmail,
  attachmentName = "",
  subtotalCents,
  creditAppliedCents,
  dueTodayCents,
  balanceDueCents,
  stripeSessionId = "",
  creditRedeemed = false,
  milestone2Invoiced = false,
  state = CHECKOUT_STATES.PENDING_PAYMENT,
  timestamp = new Date().toISOString()
}) {
  assertSafeInt(subtotalCents, "order.subtotalCents");
  assertSafeInt(creditAppliedCents, "order.creditAppliedCents");
  assertSafeInt(dueTodayCents, "order.dueTodayCents");
  assertSafeInt(balanceDueCents, "order.balanceDueCents");
  return {
    orderId: String(orderId || `TSC-${Date.now()}`),
    sku: String(sku || AUDIT_ITEM.sku),
    tradeRoute: String(tradeRoute || "/"),
    shopName: String(shopName || "").trim(),
    contactEmail: String(contactEmail || "").trim(),
    attachmentName: String(attachmentName || "").trim(),
    subtotalCents,
    creditAppliedCents,
    dueTodayCents,
    balanceDueCents,
    stripeSessionId: String(stripeSessionId || "").trim(),
    creditRedeemed: Boolean(creditRedeemed),
    milestone2Invoiced: Boolean(milestone2Invoiced),
    state,
    timestamp
  };
}

function summarizeCartItems(items) {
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

export function createEmptyCart() {
  return summarizeCartItems([]);
}

export function addItemToCart(cart, item) {
  const baseItems = cart && Array.isArray(cart.items) ? cart.items : [];
  if (!item || typeof item.id !== "string" || item.id.length === 0) {
    throw new Error("Cart item must include a valid id.");
  }
  if (typeof item.name !== "string" || item.name.length === 0) {
    throw new Error("Cart item must include a valid name.");
  }
  const unitCents = Number.isSafeInteger(item.amountCents) ? item.amountCents : item.priceCents;
  assertSafeInt(unitCents, "item.priceCents");
  if (unitCents < 0) {
    throw new Error("Cart item priceCents cannot be negative.");
  }
  const kind = item.kind === "audit" ? "audit" : item.kind === "build" ? "build" : "tool";
  const sku = typeof item.sku === "string" && item.sku.length > 0 ? item.sku : item.id;
  const depositCents = Number.isSafeInteger(item.depositCents) ? item.depositCents : unitCents;
  const balanceCents = Number.isSafeInteger(item.balanceCents) ? item.balanceCents : 0;
  const existing = baseItems.find((entry) => entry.id === item.id || (sku && entry.sku === sku));
  if (existing && isAuditCartItem(existing)) {
    // Sheet & Quote Audit may only be purchased once per cart
    return summarizeCartItems(baseItems);
  }
  const nextItems = existing
    ? baseItems.map((entry) => (
      entry.id === existing.id
        ? { ...entry, quantity: entry.quantity + 1 }
        : { ...entry }
    ))
    : [
      ...baseItems.map((entry) => ({ ...entry })),
      {
        id: item.id,
        sku,
        name: item.name,
        priceCents: unitCents,
        amountCents: unitCents,
        depositCents,
        balanceCents,
        billing: item.billing || (kind === "build" ? "split_50_50" : "one_time"),
        creditWindowDays: Number.isSafeInteger(item.creditWindowDays) ? item.creditWindowDays : 0,
        kind,
        quantity: 1
      }
    ];
  return summarizeCartItems(nextItems);
}

export function toggleToolInCart(cart, tool, shouldInclude) {
  const baseItems = cart && Array.isArray(cart.items) ? cart.items : [];
  if (!tool || typeof tool.id !== "string" || tool.id.length === 0) {
    throw new Error("Tool must include a valid id.");
  }
  if (!shouldInclude) {
    return removeItemFromCart(cart, tool.id);
  }
  const existing = baseItems.find((entry) => entry.id === tool.id || (tool.sku && entry.sku === tool.sku));
  if (existing) {
    const nextItems = baseItems.map((entry) => (
      entry.id === existing.id ? { ...entry, quantity: 1 } : { ...entry }
    ));
    return summarizeCartItems(nextItems);
  }
  const priceCents = assertSafeInt(Number.isSafeInteger(tool.amountCents) ? tool.amountCents : tool.priceCents, "tool.priceCents");
  const name = tool.name || tool.title;
  return addItemToCart(cart, {
    id: tool.id,
    sku: tool.sku,
    name,
    priceCents,
    amountCents: priceCents,
    depositCents: Number.isSafeInteger(tool.depositCents) ? tool.depositCents : priceCents,
    balanceCents: Number.isSafeInteger(tool.balanceCents) ? tool.balanceCents : 0,
    billing: tool.billing || "one_time",
    creditWindowDays: 0,
    kind: "tool"
  });
}

export function removeItemFromCart(cart, itemId) {
  const baseItems = cart && Array.isArray(cart.items) ? cart.items : [];
  const nextItems = baseItems
    .filter((entry) => entry.id !== itemId && entry.sku !== itemId)
    .map((entry) => ({ ...entry }));
  return summarizeCartItems(nextItems);
}
