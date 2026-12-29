import test from "node:test";
import assert from "node:assert/strict";

/**
 * Reference integer-cent ROUND_HALF_UP helper (rounds away from zero on exact half-steps).
 * Replace with an import from your quote engine once the module path is finalized.
 */
function roundHalfUpInt(numerator, denominator) {
  assert.ok(Number.isInteger(numerator) && Number.isInteger(denominator), "Inputs must be integers");
  assert.notEqual(denominator, 0, "Denominator must be non-zero");

  const negative = (numerator < 0) !== (denominator < 0);
  const absNum = Math.abs(numerator);
  const absDen = Math.abs(denominator);
  const quotient = Math.floor(absNum / absDen);
  const remainder = absNum % absDen;
  const roundedAbs = remainder * 2 >= absDen ? quotient + 1 : quotient;

  return negative ? -roundedAbs : roundedAbs;
}

/**
 * Calculates CDTFA Reg 1521 quote totals in integer cents.
 * Line items: { kind: "materials" | "labor" | "fee", cents: number, taxable?: boolean }
 */
function calculateQuoteCents(items, taxRateBps) {
  let materialsCents = 0;
  let laborCents = 0;
  let feeCents = 0;
  let taxableCents = 0;

  for (const item of items) {
    assert.ok(Number.isInteger(item.cents), "Line item cents must be an integer");
    if (item.kind === "materials") {
      materialsCents += item.cents;
      if (item.taxable !== false) taxableCents += item.cents;
    } else if (item.kind === "labor") {
      laborCents += item.cents;
      if (item.taxable === true) taxableCents += item.cents;
    } else if (item.kind === "fee") {
      feeCents += item.cents;
      if (item.taxable === true) taxableCents += item.cents;
    } else {
      throw new Error(`Unknown line item kind: ${String(item.kind)}`);
    }
  }

  const taxCents = roundHalfUpInt(taxableCents * taxRateBps, 1_000_000);
  const subtotalCents = materialsCents + laborCents + feeCents;
  const totalCents = subtotalCents + taxCents;

  return { materialsCents, laborCents, feeCents, taxableCents, taxCents, totalCents };
}

test("TC-01: ROUND_HALF_UP exact half-cent tie & repeatability", () => {
  assert.equal(roundHalfUpInt(2001, 2), 1001); // 1000.5 -> 1001
  assert.equal(roundHalfUpInt(1999, 2), 1000); // 999.5 -> 1000
  assert.equal(roundHalfUpInt(-2001, 2), -1001); // -1000.5 -> -1001

  for (let i = 0; i < 1000; i += 1) {
    assert.equal(roundHalfUpInt(2001, 2), 1001);
  }
});

test("TC-02: avoids floating-point drift on classic decimal traps", () => {
  const lineA = 10; // $0.10
  const lineB = 20; // $0.20
  assert.equal(lineA + lineB, 30); // never 30.000000000000004

  const threeUnits = 1999 * 3; // $19.99 * 3 in cents
  assert.equal(threeUnits, 5997);
});

test("TC-03: CDTFA Reg 1521 separates taxable materials from exempt labor", () => {
  // 9.50% tax rate => 95,000 basis points (out of 1,000,000)
  const quote = calculateQuoteCents(
    [
      { kind: "materials", cents: 45000 }, // $450.00 taxable
      { kind: "labor", cents: 85000 }, // $850.00 exempt installation labor
      { kind: "fee", cents: 4900, taxable: false } // $49.00 audit credit/fee
    ],
    95_000
  );

  assert.equal(quote.taxableCents, 45000);
  assert.equal(quote.taxCents, 4275); // $42.75
  assert.equal(quote.totalCents, 134900 + 4275);
});

test("TC-04: zero and empty inputs stay safe with no NaN/Infinity", () => {
  const empty = calculateQuoteCents([], 95_000);
  assert.deepEqual(empty, {
    materialsCents: 0,
    laborCents: 0,
    feeCents: 0,
    taxableCents: 0,
    taxCents: 0,
    totalCents: 0
  });
});
