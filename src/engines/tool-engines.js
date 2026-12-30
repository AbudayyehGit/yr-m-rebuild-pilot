// YouRadius.com — 16 Deterministic Shop-Office Tool Engines
// AI_ENABLED = false | Integer-cent ROUND_HALF_UP | Strict Same-Origin CSP

import {
  DEFAULT_TAX_BPS,
  divRoundHalfUp,
  computeTaxCents
} from '../core/core-engine.js';
import { fmtUSDCents } from '../modules/dom-helpers.js';

const TIER_MULT_BPS = Object.freeze({
  good: 10000,
  better: 12500,
  best: 15500
});

const TIER_LABEL = Object.freeze({
  good: 'Good',
  better: 'Better (+25%)',
  best: 'Best (+55%)'
});

// NEC Chapter 9 Table 4 internal area (40% max fill for 3+ conductors, in.²)
const CONDUIT_AREA_40_SQ_IN = Object.freeze({
  EMT: {
    '1/2"': 0.122,
    '3/4"': 0.213,
    '1"': 0.346,
    '1-1/4"': 0.598,
    '1-1/2"': 0.814,
    '2"': 1.342
  },
  'PVC Sch 40': {
    '1/2"': 0.114,
    '3/4"': 0.204,
    '1"': 0.333,
    '1-1/4"': 0.581,
    '1-1/2"': 0.794,
    '2"': 1.316
  },
  'PVC Sch 80': {
    '1/2"': 0.087,
    '3/4"': 0.164,
    '1"': 0.275,
    '1-1/4"': 0.495,
    '1-1/2"': 0.684,
    '2"': 1.150
  }
});

// NEC Chapter 9 Table 5 THHN/THWN-2 conductor area (in.²) & ampacity
const THHN_WIRE = Object.freeze({
  '#14': { area: 0.0097, amp90: 25, ampTerm: 15, cmil: 4110 },
  '#12': { area: 0.0133, amp90: 30, ampTerm: 20, cmil: 6530 },
  '#10': { area: 0.0211, amp90: 40, ampTerm: 30, cmil: 10380 },
  '#8': { area: 0.0366, amp90: 55, ampTerm: 50, cmil: 16510 },
  '#6': { area: 0.0507, amp90: 75, ampTerm: 65, cmil: 26240 },
  '#4': { area: 0.0824, amp90: 95, ampTerm: 85, cmil: 41740 },
  '#2': { area: 0.1158, amp90: 130, ampTerm: 115, cmil: 66360 },
  '#1/0': { area: 0.1855, amp90: 170, ampTerm: 150, cmil: 105600 },
  '#2/0': { area: 0.2223, amp90: 195, ampTerm: 175, cmil: 133100 }
});

const CONDUIT_SIZES = ['1/2"', '3/4"', '1"', '1-1/4"', '1-1/2"', '2"'];

// Natural gas Schedule 40 black-iron capacity (kBTU/hr @ 0.5 in. w.g. drop, SG 0.60)
const GAS_PIPE_CAPACITY_KBTU = Object.freeze([
  { size: '1/2"', len: [10, 20, 30, 40, 50, 60, 80, 100], cap: [172, 118, 95, 81, 72, 65, 56, 50] },
  { size: '3/4"', len: [10, 20, 30, 40, 50, 60, 80, 100], cap: [360, 247, 199, 170, 151, 137, 117, 104] },
  { size: '1"', len: [10, 20, 30, 40, 50, 60, 80, 100], cap: [678, 466, 374, 320, 284, 257, 220, 195] },
  { size: '1-1/4"', len: [10, 20, 30, 40, 50, 60, 80, 100], cap: [1390, 957, 768, 657, 583, 528, 452, 400] },
  { size: '1-1/2"', len: [10, 20, 30, 40, 50, 60, 80, 100], cap: [2090, 1430, 1150, 985, 873, 791, 677, 600] }
]);

export const fmtUSD = fmtUSDCents;

const DEFAULT_MAX_DOLLARS = 10000000; // $10M cap keeps integer-cent math well inside Number.MAX_SAFE_INTEGER

function parseCleanNumber(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return NaN;
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string') {
    const trimmed = value.replace(/[$,\s]/g, '');
    if (trimmed === '') return NaN;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

function toSafeNum(value, fallback = 0, min = 0, max = 1000000) {
  const n = parseCleanNumber(value);
  if (!Number.isFinite(n)) return Math.min(max, Math.max(min, fallback));
  return Math.min(max, Math.max(min, n));
}

function decimalToCentsHalfUp(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return NaN;
  const raw = typeof value === 'number'
    ? (Number.isFinite(value) ? value.toFixed(6) : '')
    : String(value).replace(/[$,\s]/g, '');
  if (!raw) return NaN;
  // Handle scientific notation strings cleanly (e.g., "1e12", "5e-3")
  let normalized = raw;
  if (/[eE]/.test(raw)) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return NaN;
    if (Math.abs(n) >= DEFAULT_MAX_DOLLARS) return n < 0 ? 0 : DEFAULT_MAX_DOLLARS * 100;
    normalized = n.toFixed(6);
  }
  const match = normalized.match(/^(-?)(\d*)(?:\.(\d*))?$/);
  if (!match || (match[2] === '' && !match[3])) return NaN;
  if (match[1] === '-') return -1;
  const intPart = match[2] || '0';
  const fracPart = (match[3] || '').padEnd(3, '0');
  const centsInt = BigInt(intPart) * 100n + BigInt(fracPart.slice(0, 2));
  const thirdDigit = Number(fracPart[2] || '0');
  const rounded = thirdDigit >= 5 ? centsInt + 1n : centsInt;
  const maxCents = BigInt(DEFAULT_MAX_DOLLARS * 100);
  if (rounded > maxCents) return DEFAULT_MAX_DOLLARS * 100;
  return Number(rounded);
}

function toCents(dollars, fallback = 0, maxDollars = DEFAULT_MAX_DOLLARS) {
  const maxCents = Math.round(maxDollars * 100);
  const parsed = decimalToCentsHalfUp(dollars);
  if (!Number.isFinite(parsed)) {
    const fb = decimalToCentsHalfUp(fallback);
    return Number.isFinite(fb) ? Math.min(maxCents, Math.max(0, fb)) : 0;
  }
  return Math.min(maxCents, Math.max(0, parsed));
}

function lookupGasCapacity(row, effLenFt) {
  const idx = row.len.findIndex((limit) => effLenFt <= limit);
  if (idx >= 0) return row.cap[idx];
  return row.cap[row.cap.length - 1];
}

export const TOOL_ENGINES = Object.freeze({
  'tool-01-pricebook-quoter': {
    id: 'tool-01-pricebook-quoter',
    docPrefix: 'PB-01',
    fields: [
      { key: 'parts', label: 'Parts & Equipment ($ · Taxed)', type: 'number', step: '10', min: 0, value: '1480.00' },
      { key: 'labor', label: 'Burdened Labor ($ · $0 Tax)', type: 'number', step: '10', min: 0, value: '1086.21' },
      {
        key: 'tier',
        label: 'Proposal Tier',
        type: 'select',
        value: 'good',
        options: [
          { value: 'good', label: 'Good (1.00×)' },
          { value: 'better', label: 'Better (+25%)' },
          { value: 'best', label: 'Best (+55%)' }
        ]
      },
      { key: 'markupPct', label: 'Parts Markup (%)', type: 'number', step: '1', min: 0, value: '35' }
    ],
    compute(v) {
      const multBps = TIER_MULT_BPS[v.tier] || 10000;
      const basePartsCents = toCents(v.parts, 1480);
      const baseLaborCents = toCents(v.labor, 1086.21);
      const markupPct = toSafeNum(v.markupPct, 35, 0, 500);
      const partsCostCents = divRoundHalfUp(basePartsCents * multBps, 10000);
      const partsSellCents = divRoundHalfUp(partsCostCents * Math.round((100 + markupPct) * 100), 10000);
      const laborSellCents = divRoundHalfUp(baseLaborCents * multBps, 10000);
      const taxCents = computeTaxCents(partsSellCents, DEFAULT_TAX_BPS);
      const subtotalPreTax = partsSellCents + laborSellCents;
      const totalCents = subtotalPreTax + taxCents;
      const estCostCents = partsCostCents + divRoundHalfUp(laborSellCents * 5400, 10000);
      const marginPct = subtotalPreTax > 0 ? ((subtotalPreTax - estCostCents) / subtotalPreTax) * 100 : 0;
      return {
        rows: [
          { label: `Parts Sell (${TIER_LABEL[v.tier] || 'Good'})`, value: fmtUSD(partsSellCents) },
          { label: 'Labor Sell ($0.00 Tax)', value: fmtUSD(laborSellCents) },
          { label: 'CDTFA Reg 1521 Tax (9.50% parts)', value: fmtUSD(taxCents) },
          { label: 'Pre-Tax Gross Margin', value: `${marginPct.toFixed(1)}%` }
        ],
        totalLabel: 'Customer Quote Total',
        totalValue: fmtUSD(totalCents),
        badgeText: marginPct >= 38 ? 'HEALTHY MARGIN' : 'CHECK MARKUP',
        badgeTone: marginPct >= 38 ? 'verified' : 'warn',
        formula: `Exact integer-cent ROUND_HALF_UP quote. Parts marked up ${markupPct.toFixed(0)}%, tax strictly on parts at 9.50%, labor tax $0.00.`,
        reportMeta: `Flat-Rate Pricebook · ${TIER_LABEL[v.tier] || 'Good'} Tier`
      };
    }
  },

  'tool-02-job-costing-margin': {
    id: 'tool-02-job-costing-margin',
    docPrefix: 'JC-02',
    fields: [
      { key: 'revenue', label: 'Quoted Job Price ($ pre-tax)', type: 'number', step: '50', min: 0, value: '3200.00' },
      { key: 'materials', label: 'Materials & Gear Cost ($)', type: 'number', step: '25', min: 0, value: '1040.00' },
      { key: 'laborHours', label: 'Field Labor Hours', type: 'number', step: '0.5', min: 0, value: '8' },
      { key: 'burdenRate', label: 'Burdened Rate ($/hr)', type: 'number', step: '1', min: 0, value: '68.00' },
      { key: 'overheadPct', label: 'Overhead + Card Fee (%)', type: 'number', step: '0.5', min: 0, value: '18' }
    ],
    compute(v) {
      const revCents = toCents(v.revenue, 3200);
      const matCents = toCents(v.materials, 1040);
      const laborMins = Math.round(toSafeNum(v.laborHours, 8, 0, 10000) * 60);
      const rateCents = toCents(v.burdenRate, 68, 10000);
      const laborCents = divRoundHalfUp(laborMins * rateCents, 60);
      const overheadBps = Math.round(toSafeNum(v.overheadPct, 18, 0, 100) * 100);
      const overheadCents = divRoundHalfUp(revCents * overheadBps, 10000);
      const totalCostCents = matCents + laborCents + overheadCents;
      const netProfitCents = revCents - totalCostCents;
      const netPct = revCents > 0 ? (netProfitCents / revCents) * 100 : 0;
      return {
        rows: [
          { label: 'Direct Materials', value: fmtUSD(matCents) },
          { label: 'Burdened Field Labor', value: fmtUSD(laborCents) },
          { label: `Overhead & Fees (${(overheadBps / 100).toFixed(1)}%)`, value: fmtUSD(overheadCents) },
          { label: 'Total Loaded Cost', value: fmtUSD(totalCostCents) }
        ],
        totalLabel: 'True Net Job Profit',
        totalValue: `${fmtUSD(netProfitCents)} (${netPct.toFixed(1)}%)`,
        badgeText: netPct >= 15 ? 'PROFITABLE JOB' : 'LOW NET MARGIN',
        badgeTone: netPct >= 15 ? 'verified' : 'warn',
        formula: 'Net Profit = Revenue − Materials − (Hours × Burdened Rate) − Overhead & Merchant Fees.',
        reportMeta: 'Job Costing Ledger · Target >= 15% Net'
      };
    }
  },

  'tool-03-dispatch-capacity': {
    id: 'tool-03-dispatch-capacity',
    docPrefix: 'DC-03',
    fields: [
      { key: 'crews', label: 'Active Trucks / Techs', type: 'number', step: '1', min: 1, value: '4' },
      { key: 'jobs', label: 'Daily Scheduled Jobs', type: 'number', step: '1', min: 1, value: '14' },
      { key: 'jobMin', label: 'Avg Job Duration (min)', type: 'number', step: '5', min: 15, value: '80' },
      { key: 'driveMin', label: 'Avg Drive / Stop (min)', type: 'number', step: '5', min: 5, value: '22' }
    ],
    compute(v) {
      const crews = Math.max(1, Math.round(toSafeNum(v.crews, 4, 1, 500)));
      const jobs = Math.max(1, Math.round(toSafeNum(v.jobs, 14, 1, 5000)));
      const jobMin = toSafeNum(v.jobMin, 80, 15, 720);
      const driveMin = toSafeNum(v.driveMin, 22, 5, 240);
      const jobsPerCrew = Math.ceil(jobs / crews);
      const wrenchMin = jobsPerCrew * jobMin;
      const windshieldMin = (jobsPerCrew + 1) * driveMin;
      const totalMin = wrenchMin + windshieldMin;
      const utilPct = (wrenchMin / 480) * 100;
      const otMin = Math.max(0, totalMin - 480);
      const otCostCents = divRoundHalfUp(Math.round(otMin) * 12000 * crews, 60);
      return {
        rows: [
          { label: 'Max Stops per Truck', value: `${jobsPerCrew} jobs/day` },
          { label: 'Billable Wrench Utilization', value: `${utilPct.toFixed(0)}% of 8h` },
          { label: 'Windshield Time / Truck', value: `${(windshieldMin / 60).toFixed(2)} hr` },
          { label: 'Fleet Overtime Risk', value: otMin > 0 ? `+${otMin} min (${fmtUSD(otCostCents)})` : '$0.00 (On Shift)' }
        ],
        totalLabel: 'Day Length per Truck',
        totalValue: `${(totalMin / 60).toFixed(2)} HR · ${otMin > 0 ? 'OT' : 'OK'}`,
        badgeText: otMin > 0 ? 'OVER 8H SHIFT CAP' : 'CAPACITY BALANCED',
        badgeTone: otMin > 0 ? 'warn' : 'verified',
        formula: `Assigned/truck = ceil(${jobs} total ÷ ${crews} trucks) = ${jobsPerCrew} jobs/truck · Unassigned pool = 0 (add buffer for overflow). Min/truck = (${jobsPerCrew} × ${jobMin}m job) + (${jobsPerCrew + 1} × ${driveMin}m drive).`,
        reportMeta: `Dispatch Board · ${crews} Trucks · ${jobs} Jobs`
      };
    }
  },

  'tool-04-change-order-tm': {
    id: 'tool-04-change-order-tm',
    docPrefix: 'CO-04',
    fields: [
      { key: 'techHours', label: 'Extra Labor Hours', type: 'number', step: '0.5', min: 0, value: '3.5' },
      { key: 'rate', label: 'T&M Hourly Rate ($/hr)', type: 'number', step: '5', min: 0, value: '145.00' },
      { key: 'partsCost', label: 'Added Parts Cost ($)', type: 'number', step: '10', min: 0, value: '320.00' },
      { key: 'markupPct', label: 'Parts Markup (%)', type: 'number', step: '1', min: 0, value: '35' },
      {
        key: 'approved',
        label: 'Customer Sign-Off',
        type: 'select',
        value: 'signed',
        options: [
          { value: 'signed', label: 'Signed on Tablet' },
          { value: 'pending', label: 'Pending Approval' }
        ]
      }
    ],
    compute(v) {
      const mins = Math.round(toSafeNum(v.techHours, 3.5, 0, 10000) * 60);
      const laborCents = divRoundHalfUp(mins * toCents(v.rate, 145, 10000), 60);
      const costCents = toCents(v.partsCost, 320);
      const markupPct = toSafeNum(v.markupPct, 35, 0, 500);
      const partsSellCents = divRoundHalfUp(costCents * Math.round((100 + markupPct) * 100), 10000);
      const taxCents = computeTaxCents(partsSellCents, DEFAULT_TAX_BPS);
      const totalCents = laborCents + partsSellCents + taxCents;
      const isSigned = v.approved === 'signed';
      return {
        rows: [
          { label: `Added Labor (${(mins / 60).toFixed(1)}h · $0 Tax)`, value: fmtUSD(laborCents) },
          { label: `Added Parts (${markupPct.toFixed(0)}% markup)`, value: fmtUSD(partsSellCents) },
          { label: 'Reg 1521 Tax (9.50% parts)', value: fmtUSD(taxCents) },
          { label: 'Authorization Status', value: isSigned ? 'Signed & Locked' : 'Awaiting Signature' }
        ],
        totalLabel: 'Change Order Total',
        totalValue: fmtUSD(totalCents),
        badgeText: isSigned ? 'READY TO BILL' : 'HOLD · NEED SIGNOFF',
        badgeTone: isSigned ? 'verified' : 'warn',
        formula: 'T&M ticket computes labor + marked-up parts + 9.50% parts-only CA tax before work resumes.',
        reportMeta: 'Out-of-Scope Change Order · Field Sign-Off'
      };
    }
  },

  'tool-05-manual-j-load': {
    id: 'tool-05-manual-j-load',
    docPrefix: 'MJ-05',
    fields: [
      { key: 'sqft', label: 'Conditioned Area (sq ft)', type: 'number', step: '50', min: 200, value: '1800' },
      {
        key: 'ceiling',
        label: 'Ceiling Height',
        type: 'select',
        value: '1',
        options: [
          { value: '1', label: '8 ft Standard (1.00×)' },
          { value: '1.1', label: '9 ft Tall (1.10×)' },
          { value: '1.22', label: '10+ ft Vaulted (1.22×)' }
        ]
      },
      {
        key: 'envelope',
        label: 'Envelope & Duct Loss',
        type: 'select',
        value: '1',
        options: [
          { value: '0.84', label: 'Tight · R-30 / Sealed Ducts' },
          { value: '1', label: 'Average · LA Stucco / Attic' },
          { value: '1.22', label: 'Older · Leaky / Low R-Value' }
        ]
      },
      {
        key: 'solar',
        label: 'Window Solar Exposure',
        type: 'select',
        value: '1',
        options: [
          { value: '0.92', label: 'Shaded / Dual-Pane Low-E' },
          { value: '1', label: 'Moderate Mixed Exposure' },
          { value: '1.15', label: 'Heavy West / South Glass' }
        ]
      }
    ],
    compute(v) {
      const sqft = toSafeNum(v.sqft, 1800, 200, 50000);
      const ceilF = toSafeNum(v.ceiling, 1, 0.8, 2);
      const envF = toSafeNum(v.envelope, 1, 0.7, 2);
      const solarF = toSafeNum(v.solar, 1, 0.8, 2);
      const coolBtu = Math.round(sqft * 23.5 * ceilF * envF * solarF);
      const heatBtu = Math.round(coolBtu * 0.82);
      const exactTons = coolBtu / 12000;
      const recTons = Math.max(1.5, Math.ceil(exactTons * 2) / 2);
      const safetyPct = ((recTons * 12000) / coolBtu - 1) * 100;
      return {
        rows: [
          { label: 'Cooling Sensible+Latent Load', value: `${coolBtu.toLocaleString('en-US')} BTU/h` },
          { label: 'Est. Heating Load (LA Basin)', value: `${heatBtu.toLocaleString('en-US')} BTU/h` },
          { label: 'Exact Load Tonnage', value: `${exactTons.toFixed(2)} Ton` },
          { label: 'Nominal Buffer vs. Rec. Unit', value: `${safetyPct >= 0 ? '+' : ''}${safetyPct.toFixed(1)}%` }
        ],
        totalLabel: 'Recommended Equipment Size',
        totalValue: `${recTons.toFixed(1)} TON`,
        badgeText: recTons <= 5 ? 'SIZED · VERIFY ROOMS' : 'MULTI-ZONE ADVISED',
        badgeTone: recTons <= 5 ? 'verified' : 'warn',
        formula: 'Block load = sq ft × 23.5 BTU/h × ceiling × envelope × solar. Confirm room-by-room Manual J before permit.',
        reportMeta: 'LA Design Temp: 92°F Clg / 43°F Htg'
      };
    }
  },

  'tool-06-panel-load-upgrade': {
    id: 'tool-06-panel-load-upgrade',
    docPrefix: 'EL-06',
    fields: [
      { key: 'sqft', label: 'Living Area (sq ft)', type: 'number', step: '100', min: 400, value: '2200' },
      {
        key: 'serviceAmps',
        label: 'Target Main Panel',
        type: 'select',
        value: '200',
        options: [
          { value: '100', label: '100A Service Panel' },
          { value: '200', label: '200A Main Upgrade (LADWP)' },
          { value: '400', label: '400A Heavy-Up / ADU' }
        ]
      },
      { key: 'evAmps', label: 'EV Charger Breaker (A)', type: 'number', step: '10', min: 0, value: '50' },
      { key: 'hvacKw', label: 'Heat Pump / AC (kW)', type: 'number', step: '1', min: 0, value: '7.5' }
    ],
    compute(v) {
      const sqft = toSafeNum(v.sqft, 2200, 400, 50000);
      const serviceAmps = toSafeNum(v.serviceAmps, 200, 100, 2000);
      const evWatts = toSafeNum(v.evAmps, 50, 0, 400) * 240;
      const hvacWatts = toSafeNum(v.hvacKw, 7.5, 0, 200) * 1000;
      // NEC 220.82 Optional Dwelling Load Calculation (simplified deterministic)
      const generalVa = sqft * 3 + 4500 + 12000; // lighting + 2 SA + laundry + typical range
      const afterDemand = generalVa <= 10000 ? generalVa : 10000 + (generalVa - 10000) * 0.4;
      const totalVa = Math.round(afterDemand + evWatts + hvacWatts);
      const calcAmps = totalVa / 240;
      const pctLoad = (calcAmps / serviceAmps) * 100;
      return {
        rows: [
          { label: 'General + Appliance Demand', value: `${Math.round(afterDemand).toLocaleString('en-US')} VA` },
          { label: 'EV + Heat Pump Load (100%)', value: `${Math.round(evWatts + hvacWatts).toLocaleString('en-US')} VA` },
          { label: 'Total Calculated Service', value: `${calcAmps.toFixed(1)} A @ 240V` },
          { label: `${serviceAmps}A Panel Utilization`, value: `${pctLoad.toFixed(1)}%` }
        ],
        totalLabel: 'Service Upgrade Check',
        totalValue: `${calcAmps.toFixed(0)}A / ${serviceAmps}A`,
        badgeText: pctLoad <= 85 ? 'SERVICE PASS' : 'UPSIZE TO NEXT PANEL',
        badgeTone: pctLoad <= 85 ? 'verified' : 'warn',
        formula: 'NEC 220.82 Optional Dwelling method: first 10kVA @ 100%, remainder @ 40% + EV & HVAC loads @ 240V.',
        reportMeta: `Electrical Load Calc · ${serviceAmps}A Main Service`
      };
    }
  },

  'tool-07-cdtfa-1521-split': {
    id: 'tool-07-cdtfa-1521-split',
    docPrefix: 'TX-07',
    fields: [
      { key: 'materials', label: 'Materials Cost ($)', type: 'number', step: '25', min: 0, value: '940.00' },
      { key: 'fixtures', label: 'Fixtures Cost ($)', type: 'number', step: '25', min: 0, value: '1260.00' },
      { key: 'labor', label: 'Install Labor ($ · $0 Tax)', type: 'number', step: '25', min: 0, value: '1850.00' },
      {
        key: 'contractType',
        label: 'Contract Type',
        type: 'select',
        value: 'lump',
        options: [
          { value: 'lump', label: 'Lump-Sum (CA Reg 1521)' },
          { value: 'tm', label: 'Time & Materials (Taxed Retail)' }
        ]
      }
    ],
    compute(v) {
      const matCents = toCents(v.materials, 940);
      const fixCents = toCents(v.fixtures, 1260);
      const labCents = toCents(v.labor, 1850);
      const isLump = v.contractType !== 'tm';
      // Lump-sum: contractor pays tax on materials cost + fixture retail basis (simplified 100% fixtures)
      const taxableBasis = isLump ? matCents + fixCents : divRoundHalfUp((matCents + fixCents) * 12500, 10000);
      const taxCents = computeTaxCents(taxableBasis, DEFAULT_TAX_BPS);
      const totalCents = matCents + fixCents + labCents + taxCents;
      return {
        rows: [
          { label: 'Materials (Taxable)', value: fmtUSD(matCents) },
          { label: 'Fixtures (Taxable)', value: fmtUSD(fixCents) },
          { label: 'Installation Labor ($0 Tax)', value: fmtUSD(labCents) },
          { label: 'Reg 1521 Tax (9.50% basis)', value: fmtUSD(taxCents) }
        ],
        totalLabel: isLump ? 'Lump-Sum Bid Total' : 'T&M Bid Total',
        totalValue: fmtUSD(totalCents),
        badgeText: 'REG 1521 SPLIT VERIFIED',
        badgeTone: 'verified',
        formula: isLump
          ? 'Lump-sum estimate taxes materials + fixtures basis at 9.50% LA rate. Labor tax = $0.00. Confirm with CPA.'
          : 'T&M estimate applies 25% markup retail basis on materials/fixtures before 9.50% LA tax. Confirm with CPA.',
        reportMeta: 'CDTFA Reg 1521 · 9.50% LA District Tax'
      };
    }
  },

  'tool-08-pm-agreement-builder': {
    id: 'tool-08-pm-agreement-builder',
    docPrefix: 'PM-08',
    fields: [
      { key: 'units', label: 'Covered Units / Systems', type: 'number', step: '1', min: 1, value: '2' },
      { key: 'visits', label: 'Visits / Year', type: 'number', step: '1', min: 1, value: '2' },
      { key: 'visitCost', label: 'Labor + Filter Cost / Visit ($)', type: 'number', step: '5', min: 0, value: '88.00' },
      { key: 'targetMargin', label: 'Target Gross Margin (%)', type: 'number', step: '1', min: 10, value: '48' }
    ],
    compute(v) {
      const units = Math.max(1, Math.round(toSafeNum(v.units, 2, 1, 1000)));
      const visits = Math.max(1, Math.round(toSafeNum(v.visits, 2, 1, 52)));
      const costPerVisitCents = toCents(v.visitCost, 88, 100000);
      const marginPct = Math.min(85, Math.max(10, toSafeNum(v.targetMargin, 48, 10, 85)));
      const annualCostCents = units * visits * costPerVisitCents;
      const annualPriceCents = divRoundHalfUp(annualCostCents * 100, Math.round(100 - marginPct));
      const monthlyCents = divRoundHalfUp(annualPriceCents, 12);
      const profitCents = annualPriceCents - annualCostCents;
      return {
        rows: [
          { label: `Annual Visits (${units}×${visits})`, value: `${units * visits} visits/yr` },
          { label: 'Annual Direct Cost', value: fmtUSD(annualCostCents) },
          { label: 'Annual Gross Profit', value: `${fmtUSD(profitCents)} (${marginPct.toFixed(0)}%)` },
          { label: 'Annual Agreement Total', value: fmtUSD(annualPriceCents) }
        ],
        totalLabel: 'Monthly Membership Rate',
        totalValue: `${fmtUSD(monthlyCents)} / MO`,
        badgeText: marginPct >= 40 ? 'RECURRING MARGIN OK' : 'RAISE MEMBERSHIP RATE',
        badgeTone: marginPct >= 40 ? 'verified' : 'warn',
        formula: `Annual Price = Direct Cost / (1 − ${marginPct.toFixed(0)}% margin). Divided evenly across 12 monthly payments.`,
        reportMeta: `PM Agreement · ${units} Units · ${visits} Visits/Yr`
      };
    }
  },

  'tool-09-water-heater-gas-btu': {
    id: 'tool-09-water-heater-gas-btu',
    docPrefix: 'TG-09',
    fields: [
      { key: 'showers', label: 'Simultaneous Fixtures', type: 'number', step: '1', min: 1, value: '3' },
      {
        key: 'inlet',
        label: 'LA Inlet Water Temp (°F)',
        type: 'select',
        value: '60',
        options: [
          { value: '60', label: '60°F · Coastal LA Baseline' },
          { value: '55', label: '55°F · Valley Winter' },
          { value: '50', label: '50°F · Cold Snap' }
        ]
      },
      { key: 'setpoint', label: 'Hot Water Setpoint (°F)', type: 'number', step: '2', min: 105, value: '120' },
      { key: 'runFt', label: 'Longest Gas Run (ft)', type: 'number', step: '5', min: 5, value: '40' }
    ],
    compute(v) {
      const fixtures = Math.max(1, Math.round(toSafeNum(v.showers, 3, 1, 50)));
      const inlet = toSafeNum(v.inlet, 60, 40, 90);
      const setpoint = toSafeNum(v.setpoint, 120, 100, 180);
      const runFt = toSafeNum(v.runFt, 40, 5, 1000);
      const peakGpm = fixtures <= 2 ? fixtures * 2.2 : fixtures * 2.2 * 0.9;
      const deltaT = Math.max(20, setpoint - inlet);
      const inputKbtu = Math.ceil(((500 * peakGpm * deltaT) / 0.93) / 1000);
      const effLen = runFt + 16;
      const match = GAS_PIPE_CAPACITY_KBTU.find((row) => lookupGasCapacity(row, effLen) >= inputKbtu);
      const pipeSize = match ? match.size : '2"';
      const capAtRun = match ? lookupGasCapacity(match, effLen) : 0;
      const needDual = inputKbtu > 199;
      return {
        rows: [
          { label: 'Temp Rise (ΔT)', value: `${deltaT.toFixed(0)}°F (${inlet}°→${setpoint}°)` },
          { label: 'Peak Input Demand (93% Eff.)', value: `${inputKbtu.toLocaleString('en-US')} kBTU/h` },
          { label: 'Effective Length (+16 ft fit.)', value: `${effLen} ft` },
          { label: 'Selected Pipe Capacity', value: capAtRun ? `${capAtRun.toLocaleString('en-US')} kBTU/h` : 'Custom Manifold' }
        ],
        totalLabel: 'Required GPM · Min. Gas Pipe',
        totalValue: `${peakGpm.toFixed(1)} GPM · ${pipeSize}`,
        badgeText: needDual ? 'CASCADE / 2-UNIT SPEC' : 'SINGLE 199k UNIT OK',
        badgeTone: needDual ? 'warn' : 'verified',
        formula: `Input BTU = (500 × ${peakGpm.toFixed(1)} GPM × ${deltaT}°F) / 0.93. Pipe from Sch 40 0.5 in. w.g. table.`,
        reportMeta: `Tankless Gas Sizing · ${effLen} ft Effective Run`
      };
    }
  },

  'tool-10-duct-static-cfm': {
    id: 'tool-10-duct-static-cfm',
    docPrefix: 'DS-10',
    fields: [
      { key: 'supply', label: 'Supply Static (in. w.g.)', type: 'number', step: '0.01', min: 0, value: '0.26' },
      { key: 'returnW', label: 'Return Static (in. w.g.)', type: 'number', step: '0.01', min: 0, value: '0.22' },
      { key: 'tons', label: 'Blower Nominal Tonnage', type: 'number', step: '0.5', min: 1, value: '3.5' },
      {
        key: 'trunk',
        label: 'Main Trunk Equivalent',
        type: 'select',
        value: '1400',
        options: [
          { value: '700', label: '14" Round (~700 CFM @ 0.1)' },
          { value: '1000', label: '16" Round (~1,000 CFM @ 0.1)' },
          { value: '1400', label: '18" Round (~1,400 CFM @ 0.1)' },
          { value: '1900', label: '20" Round (~1,900 CFM @ 0.1)' }
        ]
      }
    ],
    compute(v) {
      const supply = toSafeNum(v.supply, 0.26, 0, 5);
      const ret = toSafeNum(v.returnW, 0.22, 0, 5);
      const tesp = supply + ret;
      const tons = toSafeNum(v.tons, 3.5, 1, 50);
      const targetCfm = Math.round(tons * 400);
      const trunkCap = toSafeNum(v.trunk, 1400, 300, 25000);
      const loadRatio = (targetCfm / trunkCap) * 100;
      const status = tesp <= 0.50 && loadRatio < 95
        ? { text: 'PASS · WITHIN OEM SPEC', tone: 'verified', note: 'Static pressure is at or below 0.50 in. w.g. with balanced trunk capacity.' }
        : tesp <= 0.50 && loadRatio <= 105
          ? { text: 'NEAR CAP · WARNING', tone: 'warn', note: `Main trunk is near/at rated capacity (${loadRatio.toFixed(0)}% of ${trunkCap.toLocaleString('en-US')} CFM). Verify return sizing & duct leakage.` }
          : tesp <= 0.70
            ? { text: 'WARN · RESTRICTED FLOW', tone: 'warn', note: 'Add return drop area or upsize main trunk to relieve blower amp draw.' }
            : { text: 'HIGH · STATIC FAULT', tone: 'warn', note: 'Excessive back-pressure (>0.70 in. w.g.). Inspect coil, filter rack & flex kinks.' };
      return {
        rows: [
          { label: 'Supply + Return Reading', value: `${supply.toFixed(2)} + ${ret.toFixed(2)} in. w.g.` },
          { label: 'Target Airflow (400 CFM/ton)', value: `${targetCfm.toLocaleString('en-US')} CFM` },
          { label: 'Main Trunk Utilization', value: `${loadRatio.toFixed(0)}% of cap` },
          { label: 'Diagnostic Action', value: tesp <= 0.50 ? 'Balanced' : 'Upsize Return/Trunk' }
        ],
        totalLabel: 'Total External Static (TESP)',
        totalValue: `${tesp.toFixed(2)} in. w.g.`,
        badgeText: status.text,
        badgeTone: status.tone,
        formula: status.note,
        reportMeta: 'Manual D / OEM 0.50 in. w.g. Benchmark'
      };
    }
  },

  'tool-11-permit-title24-hers': {
    id: 'tool-11-permit-title24-hers',
    docPrefix: 'T24-11',
    fields: [
      {
        key: 'jurisdiction',
        label: 'City / Permit Authority',
        type: 'select',
        value: 'ladbs',
        options: [
          { value: 'ladbs', label: 'LADBS Express Permit' },
          { value: 'county', label: 'LA County Building' },
          { value: 'pasadena', label: 'Pasadena / Burbank / Glendale' }
        ]
      },
      {
        key: 'stage',
        label: 'Current Milestone',
        type: 'select',
        value: 'hers',
        options: [
          { value: 'app', label: '1 · Permit Pulled' },
          { value: 'install', label: '2 · Install Complete' },
          { value: 'hers', label: '3 · HERS / CF2R Filed' },
          { value: 'final', label: '4 · Final Sign-Off Ready' }
        ]
      },
      { key: 'permitFee', label: 'City Permit Fee ($0 Tax)', type: 'number', step: '5', min: 0, value: '245.00' },
      { key: 'hersFee', label: 'HERS Rater Fee ($0 Tax)', type: 'number', step: '10', min: 0, value: '325.00' }
    ],
    compute(v) {
      const permitCents = toCents(v.permitFee, 245);
      const hersCents = toCents(v.hersFee, 325);
      const totalCents = permitCents + hersCents;
      const pctMap = { app: 25, install: 50, hers: 75, final: 100 };
      const labelMap = { app: 'Permit Active', install: 'Pending HERS Test', hers: 'Ready for Final Insp.', final: 'Packet Closed' };
      const pct = pctMap[v.stage] || 75;
      return {
        rows: [
          { label: 'Permit Allowance ($0 Tax)', value: fmtUSD(permitCents) },
          { label: 'HERS Rater Verification', value: fmtUSD(hersCents) },
          { label: 'Title 24 Packet Progress', value: `${pct}% Complete` },
          { label: 'Next Gate', value: labelMap[v.stage] || 'Pending' }
        ],
        totalLabel: 'Pass-Through Compliance Fees',
        totalValue: fmtUSD(totalCents),
        badgeText: pct === 100 ? 'BILL FINAL RETAINAGE' : `STAGE ${pct}% · TRACKING`,
        badgeTone: pct === 100 ? 'verified' : 'warn',
        formula: 'Permit and HERS fees are non-taxable pass-through allowances tracked outside Reg 1521 materials tax.',
        reportMeta: `Title 24 / HERS Tracker · ${String(v.jurisdiction || 'ladbs').toUpperCase()}`
      };
    }
  },

  'tool-12-hydronic-pipe-headloss': {
    id: 'tool-12-hydronic-pipe-headloss',
    docPrefix: 'HY-12',
    fields: [
      { key: 'gpm', label: 'Flow Rate (GPM)', type: 'number', step: '0.5', min: 0.5, value: '6.5' },
      {
        key: 'pipeSize',
        label: 'Copper / PEX Nominal Size',
        type: 'select',
        value: '0.785',
        options: [
          { value: '0.545', label: '1/2" Copper L (ID 0.545")' },
          { value: '0.785', label: '3/4" Copper L (ID 0.785")' },
          { value: '1.025', label: '1" Copper L (ID 1.025")' },
          { value: '1.265', label: '1-1/4" Copper L (ID 1.265")' }
        ]
      },
      { key: 'lengthFt', label: 'Equivalent Loop Length (ft)', type: 'number', step: '10', min: 10, value: '140' },
      { key: 'cFactor', label: 'Hazen-Williams C-Factor', type: 'number', step: '5', min: 90, value: '130' }
    ],
    compute(v) {
      const gpm = toSafeNum(v.gpm, 6.5, 0.5, 500);
      const idIn = toSafeNum(v.pipeSize, 0.785, 0.3, 12);
      const lenFt = toSafeNum(v.lengthFt, 140, 10, 5000);
      const cVal = toSafeNum(v.cFactor, 130, 80, 160);
      const areaSqFt = (Math.PI * Math.pow(idIn / 2, 2)) / 144;
      const cfs = gpm / 448.831;
      const fps = cfs / areaSqFt;
      // Hazen-Williams head loss in ft per 100 ft
      const hf100 = 0.2083 * Math.pow(100 / cVal, 1.852) * Math.pow(gpm, 1.852) / Math.pow(idIn, 4.8655);
      const totalHeadFt = hf100 * (lenFt / 100);
      const okVel = fps <= 5.0;
      return {
        rows: [
          { label: 'Water Velocity (max 5 FPS)', value: `${fps.toFixed(2)} FPS` },
          { label: 'Friction Loss / 100 ft', value: `${hf100.toFixed(2)} ft` },
          { label: 'Equivalent Run Length', value: `${lenFt} ft` },
          { label: 'Pump Sizing Check', value: totalHeadFt <= 18 ? 'Standard Circulator' : 'High-Head Pump' }
        ],
        totalLabel: 'Total Dynamic Head Loss',
        totalValue: `${totalHeadFt.toFixed(1)} ft hd`,
        badgeText: okVel ? 'VELOCITY OK (<=5 FPS)' : 'UPSIZE PIPE · HIGH FPS',
        badgeTone: okVel ? 'verified' : 'warn',
        formula: `Hazen-Williams C=${cVal}, ID=${idIn}". Keep domestic hot velocity <=5 FPS to prevent erosion noise.`,
        reportMeta: `Hydronic Pipe Sizing · ${gpm.toFixed(1)} GPM`
      };
    }
  },

  'tool-13-conduit-fill-vdrop': {
    id: 'tool-13-conduit-fill-vdrop',
    docPrefix: 'CF-13',
    fields: [
      {
        key: 'conduit',
        label: 'Conduit Material',
        type: 'select',
        value: 'EMT',
        options: [
          { value: 'EMT', label: 'EMT (Thinwall)' },
          { value: 'PVC Sch 40', label: 'PVC Schedule 40' },
          { value: 'PVC Sch 80', label: 'PVC Schedule 80' }
        ]
      },
      {
        key: 'size',
        label: 'Trade Size',
        type: 'select',
        value: '3/4"',
        options: CONDUIT_SIZES.map((s) => ({ value: s, label: `${s} Trade` }))
      },
      {
        key: 'gauge',
        label: 'Conductor (THHN Cu)',
        type: 'select',
        value: '#10',
        options: Object.keys(THHN_WIRE).map((g) => ({ value: g, label: `${g} AWG THHN` }))
      },
      { key: 'count', label: 'Conductor Count', type: 'number', step: '1', min: 1, value: '4' },
      { key: 'runFt', label: 'One-Way Run (ft · 240V)', type: 'number', step: '5', min: 5, value: '75' }
    ],
    compute(v) {
      const mat = CONDUIT_AREA_40_SQ_IN[v.conduit] ? v.conduit : 'EMT';
      const size = CONDUIT_AREA_40_SQ_IN[mat][v.size] ? v.size : '3/4"';
      const gauge = THHN_WIRE[v.gauge] ? v.gauge : '#10';
      const count = Math.max(1, Math.round(toSafeNum(v.count, 4, 1, 200)));
      const runFt = toSafeNum(v.runFt, 75, 5, 5000);
      const wire = THHN_WIRE[gauge];
      const totalArea = wire.area * count;
      const limitFrac = count === 1 ? 0.53 : count === 2 ? 0.31 : 0.40;
      const internalArea = CONDUIT_AREA_40_SQ_IN[mat][size] / 0.40;
      const fillPct = (totalArea / internalArea) * 100;
      const maxPct = limitFrac * 100;
      const testAmps = Math.min(wire.ampTerm, 30);
      const vDropPct = ((2 * 12.9 * testAmps * runFt) / wire.cmil / 240) * 100;
      const pass = fillPct <= maxPct && vDropPct <= 3.0;
      return {
        rows: [
          { label: `NEC Fill Limit (${count} wire${count > 1 ? 's' : ''})`, value: `${maxPct.toFixed(0)}% max` },
          { label: `240V Voltage Drop (${runFt} ft)`, value: `${vDropPct.toFixed(2)}% (3% target)` },
          { label: 'Conductor Area Sum', value: `${totalArea.toFixed(4)} in²` },
          { label: 'Est. Term Ampacity', value: `${wire.ampTerm} A` }
        ],
        totalLabel: 'Computed Conduit Fill',
        totalValue: `${fillPct.toFixed(1)}% · ${pass ? 'PASS' : 'CHECK'}`,
        badgeText: pass ? 'NEC FILL & VDROP PASS' : 'CHECK SIZE / GAUGE',
        badgeTone: pass ? 'verified' : 'warn',
        formula: `NEC Ch. 9 Table 4/5 fill + copper K=12.9 voltage drop over ${runFt} ft @ ${testAmps}A / 240V.`,
        reportMeta: `Conduit Fill & V-Drop · ${mat} ${size}`
      };
    }
  },

  'tool-14-truck-stock-par': {
    id: 'tool-14-truck-stock-par',
    docPrefix: 'TS-14',
    fields: [
      { key: 'trucks', label: 'Fleet Truck Count', type: 'number', step: '1', min: 1, value: '4' },
      { key: 'par', label: 'Par Qty / Truck', type: 'number', step: '1', min: 1, value: '6' },
      { key: 'onHand', label: 'Total Qty On Hand', type: 'number', step: '1', min: 0, value: '14' },
      { key: 'cost', label: 'Vendor Unit Cost ($)', type: 'number', step: '0.50', min: 0.5, value: '42.50' },
      { key: 'markup', label: 'Target Markup (%)', type: 'number', step: '1', min: 0, value: '45' }
    ],
    compute(v) {
      const trucks = Math.max(1, Math.round(toSafeNum(v.trucks, 4, 1, 500)));
      const par = Math.max(1, Math.round(toSafeNum(v.par, 6, 1, 1000)));
      const onHand = Math.max(0, Math.round(toSafeNum(v.onHand, 14, 0, 500000)));
      const unitCostCents = toCents(v.cost, 42.5, 100000);
      const markupPct = toSafeNum(v.markup, 45, 0, 500);
      const fleetTarget = trucks * par;
      const reorderQty = Math.max(0, fleetTarget - onHand);
      const poSubtotalCents = reorderQty * unitCostCents;
      const sellUnitCents = divRoundHalfUp(unitCostCents * Math.round((100 + markupPct) * 100), 10000);
      const grossMarginPct = sellUnitCents > 0 ? ((sellUnitCents - unitCostCents) / sellUnitCents) * 100 : 0;
      return {
        rows: [
          { label: `Fleet Par Target (${trucks}×${par})`, value: `${fleetTarget} units` },
          { label: 'On Hand / Shortfall', value: `${onHand} / ${reorderQty} to buy` },
          { label: 'Unit Sell Price (pre-tax)', value: fmtUSD(sellUnitCents) },
          { label: 'Gross Margin (28% floor)', value: `${grossMarginPct.toFixed(1)}%` }
        ],
        totalLabel: 'Restock PO Subtotal',
        totalValue: `${reorderQty} QTY · ${fmtUSD(poSubtotalCents)}`,
        badgeText: grossMarginPct >= 28 ? 'MARGIN HEALTHY' : 'BELOW 28% FLOOR',
        badgeTone: grossMarginPct >= 28 ? 'verified' : 'warn',
        formula: `Shortfall = max(0, (${trucks} × ${par}) − ${onHand}). PO totals exact vendor unit cost.`,
        reportMeta: `Van Restock PO · ${trucks} Trucks`
      };
    }
  },

  'tool-15-field-sizing-takeoff': {
    id: 'tool-15-field-sizing-takeoff',
    docPrefix: 'TO-15',
    fields: [
      { key: 'linearFt', label: 'Measured Linear Run (ft)', type: 'number', step: '10', min: 0, value: '240' },
      { key: 'wastePct', label: 'Waste Factor (%)', type: 'number', step: '1', min: 0, value: '12' },
      { key: 'unitPrice', label: 'Material Cost / ft ($)', type: 'number', step: '0.25', min: 0, value: '4.75' },
      { key: 'fixtureCount', label: 'Fittings / Hangers (qty)', type: 'number', step: '1', min: 0, value: '36' },
      { key: 'fixtureCost', label: 'Avg Fitting Cost ($)', type: 'number', step: '0.50', min: 0, value: '6.25' }
    ],
    compute(v) {
      const linearFt = toSafeNum(v.linearFt, 240, 0, 100000);
      const wastePct = toSafeNum(v.wastePct, 12, 0, 100);
      const orderFt = Math.ceil(linearFt * (1 + wastePct / 100));
      const linearCents = orderFt * toCents(v.unitPrice, 4.75, 10000);
      const fixtures = Math.round(toSafeNum(v.fixtureCount, 36, 0, 100000));
      const fittingsCents = fixtures * toCents(v.fixtureCost, 6.25, 10000);
      const subtotalCents = linearCents + fittingsCents;
      const taxCents = computeTaxCents(subtotalCents, DEFAULT_TAX_BPS);
      return {
        rows: [
          { label: `Order Length (+${wastePct.toFixed(0)}% waste)`, value: `${orderFt} ft` },
          { label: 'Linear Run Cost', value: fmtUSD(linearCents) },
          { label: `Fittings / Hangers (${fixtures} ea)`, value: fmtUSD(fittingsCents) },
          { label: 'Est. LA Tax (9.50%)', value: fmtUSD(taxCents) }
        ],
        totalLabel: 'Supplier Takeoff Bid',
        totalValue: fmtUSD(subtotalCents + taxCents),
        badgeText: 'TAKEOFF READY FOR BID',
        badgeTone: 'verified',
        formula: `Order length rounded UP to whole feet including ${wastePct.toFixed(0)}% waste factor + hardware count.`,
        reportMeta: 'Field Sizing & Linear Takeoff Pack'
      };
    }
  },

  'tool-16-sub-bid-matrix': {
    id: 'tool-16-sub-bid-matrix',
    docPrefix: 'SB-16',
    fields: [
      { key: 'bidA', label: 'Sub Bid A ($ Base)', type: 'number', step: '50', min: 0, value: '14200' },
      { key: 'bidAExcl', label: 'Bid A Exclusions Allowance ($)', type: 'number', step: '50', min: 0, value: '1650' },
      { key: 'bidB', label: 'Sub Bid B ($ Base)', type: 'number', step: '50', min: 0, value: '15450' },
      { key: 'bidBExcl', label: 'Bid B Exclusions Allowance ($)', type: 'number', step: '50', min: 0, value: '250' },
      { key: 'gcMarkup', label: 'Prime / GC Markup (%)', type: 'number', step: '1', min: 0, value: '15' }
    ],
    compute(v) {
      const aNorm = toCents(v.bidA, 14200) + toCents(v.bidAExcl, 1650);
      const bNorm = toCents(v.bidB, 15450) + toCents(v.bidBExcl, 250);
      const lowWinner = aNorm <= bNorm ? 'Sub Bid A' : 'Sub Bid B';
      const lowNorm = Math.min(aNorm, bNorm);
      const deltaCents = Math.abs(aNorm - bNorm);
      const markupPct = toSafeNum(v.gcMarkup, 15, 0, 300);
      const primeSellCents = divRoundHalfUp(lowNorm * Math.round((100 + markupPct) * 100), 10000);
      return {
        rows: [
          { label: 'Normalized Bid A', value: fmtUSD(aNorm) },
          { label: 'Normalized Bid B', value: fmtUSD(bNorm) },
          { label: 'Low Normalized Winner', value: `${lowWinner} (-${fmtUSD(deltaCents)})` },
          { label: `Prime Markup (${markupPct.toFixed(0)}%)`, value: fmtUSD(primeSellCents - lowNorm) }
        ],
        totalLabel: 'GC Proposal Line Item',
        totalValue: fmtUSD(primeSellCents),
        badgeText: `${lowWinner.toUpperCase()} RECOMMENDED`,
        badgeTone: 'verified',
        formula: 'Adds excluded scope allowances to each raw sub bid before ranking and applying prime GC markup.',
        reportMeta: 'Subcontractor Normalized Bid Matrix'
      };
    }
  }
});
