import test from "node:test";
import assert from "node:assert/strict";
import { divRoundHalfUp, computeTaxCents, computeBuildBundleSummary } from "../src/core/core-engine.js";
import {
  createInitialQuoteState,
  computeQuoteWorkbench,
  exportSnapshotsAsJson,
  exportSnapshotsAsCsv
} from "../src/engines/workbench-engines.js";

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
      { kind: "fee", cents: 9900, taxable: false } // $99.00 standalone audit fee
    ],
    95_000
  );

  assert.equal(quote.taxableCents, 45000);
  assert.equal(quote.taxCents, 4275); // $42.75
  assert.equal(quote.totalCents, 139900 + 4275);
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

test("TC-05: Reg 1521 parts-only vs lump-sum vs 0% exempt reconcile formulaLine exactly", () => {
  const base = {
    ...createInitialQuoteState("HVAC"),
    scope: "Repair",
    laborHours: 2.5,
    materialDollars: 640,
    partsMarkupPct: 35,
    taxPct: 9.5,
    permitFee: true,
    waiveDiagnostic: true
  };

  const partsOnly = computeQuoteWorkbench({ ...base, taxMode: "parts-only" });
  const lumpSum = computeQuoteWorkbench({ ...base, taxMode: "lump-sum" });
  const exempt = computeQuoteWorkbench({ ...base, taxMode: "exempt" });

  assert.equal(partsOnly.taxableCents, partsOnly.partsSellCents);
  assert.equal(lumpSum.taxableCents, lumpSum.rawPartsCostCents);
  assert.ok(lumpSum.taxCents < partsOnly.taxCents, "lump-sum taxes cost base, lower than retail parts sell");
  assert.equal(exempt.taxableCents, 0);
  assert.equal(exempt.taxCents, 0);

  for (const res of [partsOnly, lumpSum, exempt]) {
    assert.equal(
      res.partsSellCents + res.laborSellCents + res.diagnosticFeeCents + res.permitCents + res.taxCents,
      res.totalCents
    );
    assert.ok(res.formulaLine.includes(res.headlineValue));
  }
});

test("TC-06: waived diagnostic zeros fee on Repair/Replace but stays included on Diagnostic scope", () => {
  const repairWaived = computeQuoteWorkbench({
    ...createInitialQuoteState("Plumbing"),
    scope: "Repair",
    waiveDiagnostic: true
  });
  const repairCharged = computeQuoteWorkbench({
    ...createInitialQuoteState("Plumbing"),
    scope: "Repair",
    waiveDiagnostic: false
  });
  const diagScope = computeQuoteWorkbench({
    ...createInitialQuoteState("Plumbing"),
    scope: "Diagnostic",
    waiveDiagnostic: true
  });

  assert.equal(repairWaived.diagnosticFeeCents, 0);
  assert.ok(repairWaived.formulaLine.includes("$0.00 waived"));
  assert.ok(repairCharged.diagnosticFeeCents > 0);
  assert.equal(repairCharged.totalCents - repairWaived.totalCents, repairCharged.diagnosticFeeCents);
  assert.equal(diagScope.diagnosticFeeCents, repairCharged.diagnosticFeeCents);
});

test("TC-07: ROUND_HALF_UP tax ties and Founder 2-tool example match exact integer cents", () => {
  assert.equal(divRoundHalfUp(1, 2), 1);
  assert.equal(divRoundHalfUp(-1, 2), -1);
  assert.equal(computeTaxCents(105, 950), 10); // 105 * 0.095 = 9.975 -> 10
  assert.equal(computeTaxCents(100, 950), 10); // 100 * 0.095 = 9.5 -> 10 (exact half-cent)
  assert.equal(computeTaxCents(0, 950), 0);

  const founderExample = computeBuildBundleSummary(
    [
      { id: "flagship", sku: "TSC-TOOL-01", quantity: 1, amountCents: 19900 },
      { id: "trade", sku: "TSC-TOOL-02", quantity: 1, amountCents: 14900 }
    ],
    { applyFounderCredit: true }
  );
  assert.equal(founderExample.rawGrandTotalCents, 34800);
  assert.equal(founderExample.multiToolDiscountCents, 1740);
  assert.equal(founderExample.auditCreditCents, 4900);
  assert.equal(founderExample.grandTotalCents, 28160);
});

test("TC-08: snapshot JSON/CSV export helpers escape quotes, commas, and formulas safely", () => {
  const sample = [
    {
      id: "SNAP-1",
      timestamp: "2026-12-29T12:00:00.000Z",
      tool: "quote",
      summary: '=SUM(A1), "HVAC" Repair',
      value: "$1,489.73"
    }
  ];
  const parsed = JSON.parse(exportSnapshotsAsJson(sample));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, "SNAP-1");

  const csv = exportSnapshotsAsCsv(sample);
  const lines = csv.split("\n");
  assert.equal(lines[0], "id,timestamp,tool,summary,value");
  assert.ok(lines[1].includes(`"'=SUM(A1), ""HVAC"" Repair"`));
  assert.ok(lines[1].includes(`"$1,489.73"`));
  assert.equal(exportSnapshotsAsCsv([]), "id,timestamp,tool,summary,value");
});
