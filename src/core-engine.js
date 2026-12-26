export const AI_ENABLED = false;
export const TAX_BPS = 950;
export const AUDIT_PRICE_CENTS = 3900;
export const AUDIT_CREDIT_WINDOW_DAYS = 30;

export function toCentsRoundHalfUp(amount) {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    throw new Error("Invalid dollar amount");
  }
  const scaled = amount * 100;
  const q = Math.trunc(scaled);
  const r = scaled - q;
  if (r >= 0.5) return q + 1;
  if (r <= -0.5) return q - 1;
  return q;
}

export function divRoundHalfUp(numerator, denominator) {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator === 0) {
    throw new Error("Invalid integer division operands");
  }
  const q = Math.trunc(numerator / denominator);
  const r = numerator % denominator;
  if (r !== 0 && Math.abs(r) * 2 >= Math.abs(denominator)) {
    return q + (numerator >= 0 ? 1 : -1);
  }
  return q;
}

export function computeMultiLineQuote(quoteDoc) {
  if (!quoteDoc || typeof quoteDoc !== "object") {
    throw new Error("Quote payload must be an object");
  }
  if (quoteDoc.aiEnabled !== undefined && quoteDoc.aiEnabled !== false) {
    throw new Error("AI stays off by default; aiEnabled must remain false");
  }
  if (!Number.isSafeInteger(quoteDoc.taxBps) || quoteDoc.taxBps < 0) {
    throw new Error("Invalid taxBps");
  }
  if (!Array.isArray(quoteDoc.rateCards) || !Array.isArray(quoteDoc.lineItems)) {
    throw new Error("rateCards and lineItems must be arrays");
  }
  const rateCardMap = new Map();
  for (const card of quoteDoc.rateCards) {
    if (!card || typeof card.id !== "string" || card.id.length === 0) {
      throw new Error("Rate card missing id");
    }
    if (
      !Number.isSafeInteger(card.laborRateCentsPerHour) ||
      card.laborRateCentsPerHour < 0 ||
      !Number.isSafeInteger(card.dispatchFeeCents) ||
      card.dispatchFeeCents < 0
    ) {
      throw new Error(`Invalid rate card integers for ${card.id}`);
    }
    rateCardMap.set(card.id, card);
  }
  let laborCents = 0;
  let dispatchCents = 0;
  let materialsCents = 0;
  const usedCards = new Set();
  for (const item of quoteDoc.lineItems) {
    if (!item || typeof item !== "object") {
      throw new Error("Line item must be an object");
    }
    if (
      !Number.isSafeInteger(item.laborMinutes) ||
      item.laborMinutes < 0 ||
      !Number.isSafeInteger(item.materialsCents) ||
      item.materialsCents < 0
    ) {
      throw new Error(`Invalid integer quantities for line item ${item.id || "unknown"}`);
    }
    const card = rateCardMap.get(item.rateCardId);
    if (!card) throw new Error(`Unknown rateCardId: ${item.rateCardId}`);
    const rowLaborCents = divRoundHalfUp(item.laborMinutes * card.laborRateCentsPerHour, 60);
    laborCents += rowLaborCents;
    materialsCents += item.materialsCents;
    if (!usedCards.has(card.id)) {
      usedCards.add(card.id);
      dispatchCents += card.dispatchFeeCents;
    }
  }
  const subtotalCents = laborCents + dispatchCents + materialsCents;
  const taxableBaseCents = quoteDoc.partsOnlyTax === true ? materialsCents : subtotalCents;
  const taxCents = divRoundHalfUp(taxableBaseCents * quoteDoc.taxBps, 10000);
  return {
    laborCents,
    dispatchCents,
    materialsCents,
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents
  };
}

export function evaluateAuditCredit(creditRecord, invoiceTotalCents, nowIso) {
  if (!Number.isSafeInteger(invoiceTotalCents) || invoiceTotalCents < 0) {
    throw new Error("Invalid invoiceTotalCents");
  }
  if (!creditRecord) {
    return { eligible: false, creditAppliedCents: 0, balanceDueCents: invoiceTotalCents };
  }
  const issuedMs = Date.parse(creditRecord.auditIssuedAt);
  const nowMs = Date.parse(nowIso);
  const windowDays = Number.isSafeInteger(creditRecord.creditExpiresDays)
    ? creditRecord.creditExpiresDays
    : AUDIT_CREDIT_WINDOW_DAYS;
  const maxCents = Number.isSafeInteger(creditRecord.auditCreditCents)
    ? creditRecord.auditCreditCents
    : AUDIT_PRICE_CENTS;
  if (
    Number.isNaN(issuedMs) ||
    Number.isNaN(nowMs) ||
    nowMs < issuedMs ||
    nowMs > issuedMs + windowDays * 86400000 ||
    creditRecord.redeemed
  ) {
    return { eligible: false, creditAppliedCents: 0, balanceDueCents: invoiceTotalCents };
  }
  const creditAppliedCents = Math.min(maxCents, invoiceTotalCents);
  return {
    eligible: true,
    creditAppliedCents,
    balanceDueCents: invoiceTotalCents - creditAppliedCents
  };
}
