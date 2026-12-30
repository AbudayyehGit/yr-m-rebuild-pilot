// YouRadius.com — Unified Shop Workbench Engines (Quote Calculator, Dispatch Board, Job Costing)
// AI_ENABLED = false | Integer-cent ROUND_HALF_UP | Number.isSafeInteger guards

import {
  DEFAULT_TAX_BPS,
  divRoundHalfUp,
  computeLaborCents,
  computeTaxCents
} from '../core/core-engine.js';
import { fmtUSDCents } from '../modules/dom-helpers.js';

export const QUOTE_TRADES = Object.freeze([
  { value: 'HVAC', label: 'HVAC' },
  { value: 'Plumbing', label: 'Plumbing' },
  { value: 'Electrical', label: 'Electrical' }
]);

export const QUOTE_SCOPES = Object.freeze([
  { value: 'Diagnostic', label: 'Diagnostic' },
  { value: 'Repair', label: 'Repair' },
  { value: 'Replace', label: 'Replace' }
]);

export const QUOTE_TRADE_PRESETS = Object.freeze({
  HVAC: {
    primaryKey: 'tonnage',
    primaryLabel: 'System Tonnage',
    primaryOptions: [
      { value: '1.5T', label: '1.5T' },
      { value: '2T', label: '2T' },
      { value: '3T', label: '3T' },
      { value: '4T', label: '4T' },
      { value: '5T', label: '5T' }
    ],
    secondaryKey: 'refrigerant',
    secondaryLabel: 'Refrigerant Spec',
    secondaryOptions: [
      { value: 'R-410A', label: 'R-410A' },
      { value: 'R-454B', label: 'R-454B' }
    ]
  },
  Plumbing: {
    primaryKey: 'pipeId',
    primaryLabel: 'Pipe Diameter (ID)',
    primaryOptions: [
      { value: '1/2"', label: '1/2"' },
      { value: '3/4"', label: '3/4"' },
      { value: '1"', label: '1"' },
      { value: '1-1/2"', label: '1-1/2"' },
      { value: '2"', label: '2"' }
    ],
    secondaryKey: 'waterHeater',
    secondaryLabel: 'Water Heater Spec',
    secondaryOptions: [
      { value: '40G', label: '40G' },
      { value: '50G', label: '50G' },
      { value: '75G', label: '75G' },
      { value: 'Tankless', label: 'Tankless' }
    ]
  },
  Electrical: {
    primaryKey: 'serviceAmps',
    primaryLabel: 'Service Panel Amps',
    primaryOptions: [
      { value: '100A', label: '100A' },
      { value: '150A', label: '150A' },
      { value: '200A', label: '200A' },
      { value: '400A', label: '400A' }
    ],
    secondaryKey: 'circuit',
    secondaryLabel: 'Circuit Voltage / EV',
    secondaryOptions: [
      { value: '120V', label: '120V' },
      { value: '240V EV', label: '240V EV' }
    ]
  }
});

export const QUOTE_TAX_MODES = Object.freeze([
  { value: 'parts-only', label: 'Parts Only (Reg 1521)' },
  { value: 'lump-sum', label: 'Lump-Sum Basis' },
  { value: 'exempt', label: 'Tax Exempt (0%)' }
]);

export const DISPATCH_TRUCKS = Object.freeze([
  { value: 'T1', label: 'Truck 1 · Maya (HVAC)', hourlyCostCents: 6800 },
  { value: 'T2', label: 'Truck 2 · Carlos (HVAC)', hourlyCostCents: 6600 },
  { value: 'T3', label: 'Truck 3 · Devon (Elec)', hourlyCostCents: 7200 },
  { value: 'T4', label: 'Truck 4 · Luis (Plumb)', hourlyCostCents: 6900 }
]);

export const DISPATCH_URGENCIES = Object.freeze([
  { value: 'Standard', label: 'Standard' },
  { value: 'Same-Day', label: 'Same-Day' },
  { value: 'Emergency', label: 'Emergency' }
]);

export const DISPATCH_WINDOWS = Object.freeze([
  { value: '8-10a', label: '8–10a' },
  { value: '10-12p', label: '10–12p' },
  { value: '12-2p', label: '12–2p' },
  { value: '2-4p', label: '2–4p' }
]);

const TRADE_BASE_RATE_CENTS = Object.freeze({
  HVAC: 14500,
  Plumbing: 14000,
  Electrical: 15500
});

const TRADE_DIAGNOSTIC_FEE_CENTS = Object.freeze({
  HVAC: 9900,
  Plumbing: 8900,
  Electrical: 9900
});

const TRADE_PERMIT_ALLOWANCE_CENTS = Object.freeze({
  HVAC: 24500,
  Plumbing: 21500,
  Electrical: 23500
});

const TONNAGE_EQUIP_ADD_CENTS = Object.freeze({
  '1.5T': 0,
  '2T': 22000,
  '3T': 48000,
  '4T': 76000,
  '5T': 108000
});

const PIPE_ID_ADD_CENTS = Object.freeze({
  '1/2"': 0,
  '3/4"': 9500,
  '1"': 21000,
  '1-1/2"': 38000,
  '2"': 56000
});

const WATER_HEATER_ADD_CENTS = Object.freeze({
  '40G': 0,
  '50G': 18000,
  '75G': 54000,
  Tankless: 96000
});

const SERVICE_AMPS_ADD_CENTS = Object.freeze({
  '100A': 0,
  '150A': 34000,
  '200A': 68000,
  '400A': 164000
});

const CIRCUIT_ADD_CENTS = Object.freeze({
  '120V': 0,
  '240V EV': 28500
});

const URGENCY_MULTIPLIER_BPS = Object.freeze({
  Standard: 10000,
  'Same-Day': 12500,
  Emergency: 16500
});

const SNAPSHOT_STORAGE_KEY = 'yr_workbench_snapshots_v1';

function parseCleanNumber(val) {
  if (val === null || val === undefined || typeof val === 'boolean') return NaN;
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$,\s]/g, '');
    if (cleaned === '') return NaN;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

function toSafeNumber(val, fallback = 0, min = 0, max = 1000000) {
  const n = parseCleanNumber(val);
  if (!Number.isFinite(n)) return Math.min(max, Math.max(min, fallback));
  return Math.min(max, Math.max(min, n));
}

function decimalToCentsHalfUp(value, maxDollars = 1000000) {
  if (value === null || value === undefined || typeof value === 'boolean') return NaN;
  let normalized = typeof value === 'number'
    ? (Number.isFinite(value) ? value.toFixed(6) : '')
    : String(value).replace(/[$,\s]/g, '');
  if (!normalized) return NaN;
  if (/[eE]/.test(normalized)) {
    const n = Number(normalized);
    if (!Number.isFinite(n)) return NaN;
    if (Math.abs(n) >= maxDollars) return n < 0 ? 0 : Math.round(maxDollars * 100);
    normalized = n.toFixed(6);
  }
  const match = normalized.match(/^(-?)(\d*)(?:\.(\d*))?$/);
  if (!match || (match[2] === '' && !match[3])) return NaN;
  if (match[1] === '-') return 0;
  const intPart = match[2] || '0';
  const fracPart = (match[3] || '').padEnd(3, '0');
  const centsInt = BigInt(intPart) * 100n + BigInt(fracPart.slice(0, 2));
  const rounded = Number(fracPart[2] || '0') >= 5 ? centsInt + 1n : centsInt;
  const maxCents = BigInt(Math.round(maxDollars * 100));
  return Number(rounded > maxCents ? maxCents : rounded);
}

function dollarsToCents(dollars, fallback = 0) {
  const parsed = decimalToCentsHalfUp(dollars, 1000000);
  if (!Number.isFinite(parsed)) {
    const fb = decimalToCentsHalfUp(fallback, 1000000);
    return Number.isFinite(fb) ? fb : 0;
  }
  return Math.min(100000000, Math.max(0, parsed));
}

export function createInitialQuoteState(trade = 'HVAC') {
  const safeTrade = QUOTE_TRADES.some((t) => t.value === trade) ? trade : 'HVAC';
  return {
    trade: safeTrade,
    scope: 'Repair',
    laborHours: 2.5,
    materialDollars: 640,
    tonnage: '3T',
    refrigerant: 'R-454B',
    pipeId: '3/4"',
    waterHeater: '50G',
    serviceAmps: '200A',
    circuit: '240V EV',
    afterHours: false,
    permitFee: false,
    waiveDiagnostic: true,
    taxMode: 'parts-only',
    taxPct: DEFAULT_TAX_BPS / 100,
    partsMarkupPct: 35,
    customerNotes: ''
  };
}

export function createInitialDispatchState(trade = 'HVAC') {
  const defaultTruck = trade === 'Electrical' ? 'T3' : trade === 'Plumbing' ? 'T4' : 'T1';
  return {
    truckId: defaultTruck,
    urgency: 'Same-Day',
    arrivalWindow: '10-12p',
    durationHours: 2,
    twoTechAssist: false,
    partsConfirmed: true,
    smsOnMyWay: true,
    gateCode: '',
    loadoutTag: 'Standard Service Stock',
    driveBufferMin: 22
  };
}

export function createInitialCostingState() {
  return {
    targetMarginPct: 55,
    actualHours: 4.5,
    materialDollars: 940,
    burdenedLabor: true,
    salesCommission: false,
    warrantyReserve: true,
    overheadPct: 18,
    subcontractorDollars: 0,
    varianceNotes: ''
  };
}

export function computePreTaxGrossMargin(preTaxRevCents, totalDirectCostCents) {
  const grossProfitCents = preTaxRevCents - totalDirectCostCents;
  const grossMarginBps = preTaxRevCents > 0
    ? divRoundHalfUp(grossProfitCents * 10000, preTaxRevCents)
    : 0;
  const grossMarginPct = grossMarginBps / 100;
  const pctLabel = `${grossMarginPct.toFixed(1)}%`;
  const dollarsLabel = fmtUSDCents(grossProfitCents);
  return {
    grossProfitCents,
    grossMarginBps,
    grossMarginPct,
    pctLabel,
    dollarsLabel,
    rowValue: `${dollarsLabel} (${pctLabel})`,
    badgeText: `${pctLabel} · ${dollarsLabel}`
  };
}

export function computeQuoteWorkbench(state = {}) {
  const trade = QUOTE_TRADES.some((t) => t.value === state.trade) ? state.trade : 'HVAC';
  const scope = QUOTE_SCOPES.some((s) => s.value === state.scope) ? state.scope : 'Repair';
  const laborHours = toSafeNumber(state.laborHours, 2.5, 0.5, 120);
  const laborMinutes = Math.round(laborHours * 60);
  const baseMaterialCents = dollarsToCents(state.materialDollars, 640);
  const markupPct = toSafeNumber(state.partsMarkupPct, 35, 0, 300);
  const taxPct = toSafeNumber(state.taxPct, DEFAULT_TAX_BPS / 100, 0, 20);
  const taxBps = Math.round(taxPct * 100);
  const taxMode = QUOTE_TAX_MODES.some((m) => m.value === state.taxMode) ? state.taxMode : 'parts-only';

  let specCostCents = 0;
  let specSummary = '';
  let specAdderLabel = 'scope adder';
  if (trade === 'HVAC') {
    const tonnage = TONNAGE_EQUIP_ADD_CENTS[state.tonnage] !== undefined ? state.tonnage : '3T';
    const ref = state.refrigerant === 'R-410A' ? 'R-410A' : 'R-454B';
    const refAdd = ref === 'R-454B' ? 14500 : 0;
    specCostCents = (scope === 'Replace' ? TONNAGE_EQUIP_ADD_CENTS[tonnage] : Math.round(TONNAGE_EQUIP_ADD_CENTS[tonnage] * 0.25)) + refAdd;
    specSummary = `${tonnage} · ${ref}`;
    specAdderLabel = `${ref}/${tonnage} scope adder`;
  } else if (trade === 'Plumbing') {
    const pipe = PIPE_ID_ADD_CENTS[state.pipeId] !== undefined ? state.pipeId : '3/4"';
    const wh = WATER_HEATER_ADD_CENTS[state.waterHeater] !== undefined ? state.waterHeater : '50G';
    specCostCents = (scope === 'Diagnostic' ? 0 : PIPE_ID_ADD_CENTS[pipe]) + (scope === 'Replace' ? WATER_HEATER_ADD_CENTS[wh] : Math.round(WATER_HEATER_ADD_CENTS[wh] * 0.2));
    specSummary = `${pipe} Pipe · ${wh}`;
    specAdderLabel = `${pipe}/${wh} scope adder`;
  } else {
    const amps = SERVICE_AMPS_ADD_CENTS[state.serviceAmps] !== undefined ? state.serviceAmps : '200A';
    const circ = CIRCUIT_ADD_CENTS[state.circuit] !== undefined ? state.circuit : '240V EV';
    specCostCents = (scope === 'Replace' ? SERVICE_AMPS_ADD_CENTS[amps] : Math.round(SERVICE_AMPS_ADD_CENTS[amps] * 0.2)) + CIRCUIT_ADD_CENTS[circ];
    specSummary = `${amps} · ${circ}`;
    specAdderLabel = `${amps}/${circ} scope adder`;
  }

  const baseRateCents = TRADE_BASE_RATE_CENTS[trade] || 14500;
  const standardLaborCents = computeLaborCents(laborMinutes, baseRateCents);
  const afterHoursPremiumCents = divRoundHalfUp(standardLaborCents * 5000, 10000);
  const laborSellCents = state.afterHours ? standardLaborCents + afterHoursPremiumCents : standardLaborCents;

  const rawPartsCostCents = baseMaterialCents + specCostCents;
  const partsSellCents = divRoundHalfUp(rawPartsCostCents * Math.round((100 + markupPct) * 100), 10000);

  const diagBaseCents = TRADE_DIAGNOSTIC_FEE_CENTS[trade] || 9900;
  const diagnosticFeeCents = scope === 'Diagnostic'
    ? diagBaseCents
    : (state.waiveDiagnostic ? 0 : diagBaseCents);

  const permitBaseCents = TRADE_PERMIT_ALLOWANCE_CENTS[trade] || 24500;
  const permitCents = state.permitFee ? permitBaseCents : 0;

  let taxableCents = partsSellCents;
  if (taxMode === 'lump-sum') {
    taxableCents = rawPartsCostCents;
  } else if (taxMode === 'exempt') {
    taxableCents = 0;
  }
  const taxCents = computeTaxCents(taxableCents, taxBps);
  const preTaxRevCents = laborSellCents + partsSellCents + diagnosticFeeCents;
  const totalCents = preTaxRevCents + permitCents + taxCents;

  const directLaborCostCents = computeLaborCents(laborMinutes, 6800);
  const totalDirectCostCents = directLaborCostCents + rawPartsCostCents;
  const gm = computePreTaxGrossMargin(preTaxRevCents, totalDirectCostCents);
  const { grossProfitCents, grossMarginBps, grossMarginPct, pctLabel: grossMarginPctLabel } = gm;

  const overrideSummaryParts = [];
  if (taxMode !== 'parts-only') {
    overrideSummaryParts.push(taxMode === 'lump-sum' ? 'Lump-Sum' : 'Tax Exempt');
  }
  if (Math.abs(taxPct - 9.5) > 0.01) {
    overrideSummaryParts.push(`${taxPct.toFixed(2)}% Tax`);
  }
  if (Math.abs(markupPct - 35) > 0.01) {
    overrideSummaryParts.push(`${markupPct.toFixed(0)}% Markup`);
  }
  if (state.customerNotes && String(state.customerNotes).trim()) {
    overrideSummaryParts.push('Notes Saved');
  }

  const diagExpr = scope !== 'Diagnostic' && state.waiveDiagnostic
    ? '$0.00 waived'
    : fmtUSDCents(diagnosticFeeCents);
  const taxExpr = taxMode === 'exempt'
    ? '$0.00 Reg 1521 tax (0% exempt)'
    : `${fmtUSDCents(taxCents)} Reg 1521 tax (${taxPct.toFixed(2)}% on ${fmtUSDCents(taxableCents)} ${taxMode === 'lump-sum' ? 'cost' : 'parts'})`;
  const partsDerive = `(${fmtUSDCents(baseMaterialCents)} base + ${fmtUSDCents(specCostCents)} ${specAdderLabel}) × ${(1 + markupPct / 100).toFixed(2)}x -> ${fmtUSDCents(partsSellCents)}`;
  const formulaLine = `${partsDerive} + ${fmtUSDCents(laborSellCents)} labor ($0 tax) + ${diagExpr} diag + ${fmtUSDCents(permitCents)} permit + ${taxExpr} = ${fmtUSDCents(totalCents)}`;

  return {
    toolKey: 'quote',
    trade,
    scope,
    specSummary,
    headlineLabel: `${trade} ${scope} Quote Total`,
    headlineValue: fmtUSDCents(totalCents),
    statusText: grossMarginBps >= 4200 ? 'HEALTHY MARGIN' : 'REVIEW MARKUP',
    statusTone: grossMarginBps >= 4200 ? 'verified' : 'warn',
    totalCents,
    baseMaterialCents,
    specCostCents,
    specAdderLabel,
    partsSellCents,
    rawPartsCostCents,
    laborSellCents,
    diagnosticFeeCents,
    permitCents,
    taxableCents,
    taxCents,
    taxMode,
    formulaLine,
    rows: [
      { label: `Parts & Spec (${specSummary})`, value: fmtUSDCents(partsSellCents) },
      { label: `Labor (${laborHours.toFixed(1)}h · $0 Tax)`, value: fmtUSDCents(laborSellCents) },
      { label: `Diagnostic & Dispatch`, value: scope !== 'Diagnostic' && state.waiveDiagnostic ? '$0.00 (Waived)' : fmtUSDCents(diagnosticFeeCents) },
      { label: `Permit Allowance ($0 Tax)`, value: fmtUSDCents(permitCents) },
      { label: `CDTFA Reg 1521 Tax (${taxMode === 'exempt' ? '0%' : `${taxPct.toFixed(2)}%`})`, value: fmtUSDCents(taxCents) },
      { label: 'Est. Pre-Tax Gross Margin', value: gm.rowValue, isInternal: true }
    ],
    marginBadgeText: gm.badgeText,
    grossProfitCents,
    grossMarginBps,
    grossMarginPct,
    grossMarginPctLabel,
    toggleBadges: {
      afterHours: {
        text: `${state.afterHours ? '+' : 'Est. +'}${fmtUSDCents(afterHoursPremiumCents)}`,
        tone: state.afterHours ? 'accent' : 'neutral'
      },
      permitFee: {
        text: `${state.permitFee ? '+' : 'Est. +'}${fmtUSDCents(permitBaseCents)}`,
        tone: state.permitFee ? 'accent' : 'neutral'
      },
      waiveDiagnostic: {
        text: scope === 'Diagnostic'
          ? 'N/A on Diag'
          : (state.waiveDiagnostic ? `-${fmtUSDCents(diagBaseCents)}` : `+${fmtUSDCents(diagBaseCents)}`),
        tone: scope !== 'Diagnostic' && state.waiveDiagnostic ? 'positive' : 'neutral'
      }
    },
    overrideSummary: overrideSummaryParts.length > 0 ? overrideSummaryParts.join(' · ') : '9.50% Reg 1521 · 35% Markup'
  };
}

export function computeDispatchWorkbench(state = {}) {
  const truck = DISPATCH_TRUCKS.find((t) => t.value === state.truckId) || DISPATCH_TRUCKS[0];
  const urgency = DISPATCH_URGENCIES.some((u) => u.value === state.urgency) ? state.urgency : 'Standard';
  const arrivalWindow = DISPATCH_WINDOWS.some((w) => w.value === state.arrivalWindow) ? state.arrivalWindow : '10-12p';
  const durationHours = toSafeNumber(state.durationHours, 2, 0.5, 16);
  const jobMinutes = Math.round(durationHours * 60);
  const driveBufferMin = Math.round(toSafeNumber(state.driveBufferMin, 22, 0, 180));
  const warehousePullMin = state.partsConfirmed ? 0 : 20;
  const totalRouteMin = jobMinutes + driveBufferMin + warehousePullMin;

  const techCount = state.twoTechAssist ? 2 : 1;
  const truckMinutesBooked = totalRouteMin * techCount;
  const utilizationPct = Math.min(200, Math.round((totalRouteMin / 480) * 100));
  const overtimeMin = Math.max(0, totalRouteMin - 480);

  const urgencyMultBps = URGENCY_MULTIPLIER_BPS[urgency] || 10000;
  const baseDispatchFee = urgency === 'Emergency' ? 18900 : urgency === 'Same-Day' ? 12900 : 8900;
  const baseLaborRev = computeLaborCents(jobMinutes * techCount, divRoundHalfUp(14500 * urgencyMultBps, 10000));
  const totalTicketCents = baseDispatchFee + baseLaborRev;
  const assistDeltaCents = computeLaborCents(jobMinutes, 8500);

  const overrideSummaryParts = [];
  if (state.gateCode && String(state.gateCode).trim()) overrideSummaryParts.push(`Gate ${String(state.gateCode).trim()}`);
  if (state.loadoutTag && String(state.loadoutTag).trim() && state.loadoutTag !== 'Standard Service Stock') {
    overrideSummaryParts.push(String(state.loadoutTag).trim());
  }
  if (driveBufferMin !== 22) overrideSummaryParts.push(`${driveBufferMin}m drive`);

  return {
    toolKey: 'dispatch',
    truckLabel: truck.label,
    urgency,
    arrivalWindow,
    headlineLabel: `${truck.label.split(' · ')[0]} Slot Load (${arrivalWindow})`,
    headlineValue: `${(totalRouteMin / 60).toFixed(2)} HR · ${utilizationPct}%`,
    statusText: overtimeMin > 0 ? `OT RISK (+${overtimeMin}m)` : 'SHIFT CAPACITY OK',
    statusTone: overtimeMin > 0 ? 'warn' : 'verified',
    totalTicketCents,
    rows: [
      { label: 'Assigned Unit & Crew', value: `${truck.label} (${techCount} Tech)` },
      { label: 'Wrench + Drive + Pull', value: `${jobMinutes}m + ${driveBufferMin}m + ${warehousePullMin}m` },
      { label: 'Crew-Minutes Allocated', value: `${truckMinutesBooked} min` },
      { label: 'Shift Overtime Exposure', value: overtimeMin > 0 ? `+${overtimeMin} min` : '0 min (In 8h Shift)' },
      { label: 'Est. Dispatch Ticket Value', value: fmtUSDCents(totalTicketCents) }
    ],
    toggleBadges: {
      twoTechAssist: {
        text: state.twoTechAssist ? `+1 Tech · +${fmtUSDCents(assistDeltaCents)}` : `Est. +${fmtUSDCents(assistDeltaCents)}`,
        tone: state.twoTechAssist ? 'accent' : 'neutral'
      },
      partsConfirmed: {
        text: state.partsConfirmed ? '0m Pull · Ready' : '+20m Parts Run',
        tone: state.partsConfirmed ? 'positive' : 'accent'
      },
      smsOnMyWay: {
        text: state.smsOnMyWay ? 'Auto SMS Armed' : 'Manual Call Only',
        tone: state.smsOnMyWay ? 'positive' : 'neutral'
      }
    },
    overrideSummary: overrideSummaryParts.length > 0 ? overrideSummaryParts.join(' · ') : `${driveBufferMin}m drive · Standard Loadout`
  };
}

export function computeJobCostingWorkbench(state = {}) {
  const targetMarginPct = toSafeNumber(state.targetMarginPct, 55, 10, 85);
  const actualHours = toSafeNumber(state.actualHours, 4.5, 0.5, 200);
  const laborMinutes = Math.round(actualHours * 60);
  const materialCents = dollarsToCents(state.materialDollars, 940);
  const overheadPct = toSafeNumber(state.overheadPct, 18, 0, 50);
  const subcontractorCents = dollarsToCents(state.subcontractorDollars, 0);

  const hourlyRateCents = state.burdenedLabor ? 6800 : 4400;
  const directLaborCents = computeLaborCents(laborMinutes, hourlyRateCents);
  const burdenDeltaCents = computeLaborCents(laborMinutes, 6800 - 4400);
  const directCostCents = directLaborCents + materialCents + subcontractorCents;

  const targetDenominator = Math.max(15, Math.round(100 - targetMarginPct));
  const recommendedSellCents = divRoundHalfUp(directCostCents * 100, targetDenominator);
  const grossProfitCents = recommendedSellCents - directCostCents;
  const overheadCents = divRoundHalfUp(recommendedSellCents * Math.round(overheadPct * 100), 10000);
  const commissionCents = state.salesCommission ? divRoundHalfUp(recommendedSellCents * 600, 10000) : 0;
  const warrantyCents = state.warrantyReserve ? divRoundHalfUp(recommendedSellCents * 250, 10000) : 0;
  const netProfitCents = grossProfitCents - overheadCents - commissionCents - warrantyCents;
  const netMarginPct = recommendedSellCents > 0 ? (netProfitCents / recommendedSellCents) * 100 : 0;

  const commissionPreviewCents = divRoundHalfUp(recommendedSellCents * 600, 10000);
  const warrantyPreviewCents = divRoundHalfUp(recommendedSellCents * 250, 10000);

  const overrideSummaryParts = [];
  if (Math.abs(overheadPct - 18) > 0.01) overrideSummaryParts.push(`${overheadPct.toFixed(0)}% Overhead`);
  if (subcontractorCents > 0) overrideSummaryParts.push(`Sub ${fmtUSDCents(subcontractorCents)}`);
  if (state.varianceNotes && String(state.varianceNotes).trim()) overrideSummaryParts.push('Notes Saved');

  return {
    toolKey: 'costing',
    targetMarginPct,
    recommendedSellCents,
    netProfitCents,
    netMarginPct,
    headlineLabel: `Recommended Sell (${targetMarginPct.toFixed(0)}% Target GM)`,
    headlineValue: fmtUSDCents(recommendedSellCents),
    statusText: netMarginPct >= 15 ? `NET +${netMarginPct.toFixed(1)}%` : `LOW NET (${netMarginPct.toFixed(1)}%)`,
    statusTone: netMarginPct >= 15 ? 'verified' : 'warn',
    rows: [
      { label: `Direct Labor (${actualHours.toFixed(1)}h @ ${state.burdenedLabor ? '$68 Burdened' : '$44 Base'})`, value: fmtUSDCents(directLaborCents), isInternal: true },
      { label: 'Direct Material Spend', value: fmtUSDCents(materialCents), isInternal: true },
      { label: 'Total Direct Job Cost', value: fmtUSDCents(directCostCents), isInternal: true },
      { label: `Overhead Allocation (${overheadPct.toFixed(0)}%)`, value: `-${fmtUSDCents(overheadCents)}`, isInternal: true },
      { label: 'Commission + Warranty Holdback', value: `-${fmtUSDCents(commissionCents + warrantyCents)}`, isInternal: true },
      { label: 'True Net Profit & Margin', value: `${fmtUSDCents(netProfitCents)} (${netMarginPct.toFixed(1)}%)`, isInternal: true }
    ],
    marginBadgeText: `${netMarginPct.toFixed(1)}% · ${fmtUSDCents(netProfitCents)}`,
    toggleBadges: {
      burdenedLabor: {
        text: `${state.burdenedLabor ? '+' : 'Est. +'}${fmtUSDCents(burdenDeltaCents)}`,
        tone: state.burdenedLabor ? 'accent' : 'neutral'
      },
      salesCommission: {
        text: `-${fmtUSDCents(commissionPreviewCents)} (6%)`,
        tone: state.salesCommission ? 'accent' : 'neutral'
      },
      warrantyReserve: {
        text: `-${fmtUSDCents(warrantyPreviewCents)} (2.5%)`,
        tone: state.warrantyReserve ? 'accent' : 'neutral'
      }
    },
    overrideSummary: overrideSummaryParts.length > 0 ? overrideSummaryParts.join(' · ') : `${overheadPct.toFixed(0)}% Overhead · $0 Sub`
  };
}

export function loadWorkbenchSnapshots() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_err) {
    return [];
  }
}

export function saveWorkbenchSnapshot(entry) {
  const existing = loadWorkbenchSnapshots();
  const record = {
    id: `SNAP-${Date.now().toString(36).toUpperCase()}`,
    timestamp: new Date().toISOString(),
    ...entry
  };
  const next = [record, ...existing].slice(0, 12);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(next));
    }
  } catch (_err) {
    // Ignore storage restrictions
  }
  return { record, list: next };
}

function escapeCsvCell(raw) {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportSnapshotsAsJson(list = loadWorkbenchSnapshots()) {
  const safeList = Array.isArray(list) ? list : [];
  return JSON.stringify(safeList, null, 2);
}

export function exportSnapshotsAsCsv(list = loadWorkbenchSnapshots()) {
  const safeList = Array.isArray(list) ? list : [];
  const header = ['id', 'timestamp', 'tool', 'summary', 'value'].join(',');
  const lines = safeList.map((entry) => [
    escapeCsvCell(entry?.id),
    escapeCsvCell(entry?.timestamp),
    escapeCsvCell(entry?.tool),
    escapeCsvCell(entry?.summary),
    escapeCsvCell(entry?.value)
  ].join(','));
  return [header, ...lines].join('\n');
}
