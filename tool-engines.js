// YouRadius.com — 10 Deterministic Shop-Office Tool Engines
// AI_ENABLED = false | Integer-cent ROUND_HALF_UP | Strict Same-Origin CSP

import {
  DEFAULT_TAX_BPS,
  divRoundHalfUp,
  computeTaxCents
} from '/src/core-engine.js';

export const TIER_MULT_BPS = Object.freeze({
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

// NEC Chapter 9 Table 5 THHN/THWN-2 conductor area (in.²) & 90°C baseline ampacity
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

export function fmtUSD(cents) {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

function toSafeNum(value, fallback = 0, min = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, n);
}

function toCents(dollars, fallback = 0) {
  const n = toSafeNum(dollars, fallback, 0);
  return Math.round(n * 100);
}

function computeQuoteMetrics(partsDollars, laborDollars, tierKey, permitDollars = 0) {
  const multBps = TIER_MULT_BPS[tierKey] || 10000;
  const basePartsCents = toCents(partsDollars, 0);
  const baseLaborCents = toCents(laborDollars, 0);
  const permitCents = toCents(permitDollars, 0);

  const partsCents = divRoundHalfUp(basePartsCents * multBps, 10000);
  const laborCents = divRoundHalfUp(baseLaborCents * multBps, 10000);
  const taxCents = computeTaxCents(partsCents, DEFAULT_TAX_BPS);
  const subtotalPreTax = partsCents + laborCents + permitCents;
  const totalCents = subtotalPreTax + taxCents;

  // Deterministic cost-basis estimate (62% parts, 54% labor)
  const estCostCents = divRoundHalfUp(partsCents * 6200, 10000) + divRoundHalfUp(laborCents * 5400, 10000) + permitCents;
  const profitCents = subtotalPreTax - estCostCents;
  const marginPct = subtotalPreTax > 0 ? ((profitCents / subtotalPreTax) * 100) : 0;

  return {
    tierLabel: TIER_LABEL[tierKey] || 'Good',
    partsCents,
    laborCents,
    permitCents,
    taxCents,
    subtotalPreTax,
    totalCents,
    profitCents,
    marginPct
  };
}

function lookupGasCapacity(row, effLenFt) {
  const idx = row.len.findIndex((limit) => effLenFt <= limit);
  if (idx >= 0) return row.cap[idx];
  return row.cap[row.cap.length - 1];
}

function makeQuoteToolSpec({ id, docPrefix, partsDef, laborDef, extraField, tradeNote }) {
  const fields = [
    { key: 'parts', label: 'Parts & Equipment ($ · Taxed)', type: 'number', step: '0.01', min: 0, value: partsDef },
    { key: 'labor', label: 'Install Labor ($ · $0 Tax)', type: 'number', step: '0.01', min: 0, value: laborDef },
    {
      key: 'tier',
      label: 'Scope Tier',
      type: 'select',
      value: 'good',
      options: [
        { value: 'good', label: 'Good (1.00×)' },
        { value: 'better', label: 'Better (+25%)' },
        { value: 'best', label: 'Best (+55%)' }
      ]
    },
    extraField
  ];

  return {
    id,
    docPrefix,
    fields,
    compute(v) {
      const permit = extraField.key === 'permit' ? toSafeNum(v.permit, 0) : 0;
      const q = computeQuoteMetrics(v.parts, v.labor, v.tier, permit);
      const rows = [
        { label: `Parts & Equipment (${q.tierLabel})`, value: fmtUSD(q.partsCents) },
        { label: 'Install Labor ($0.00 Tax)', value: fmtUSD(q.laborCents) }
      ];
      if (extraField.key === 'permit') {
        rows.push({ label: 'City Permit Allowance ($0 Tax)', value: fmtUSD(q.permitCents) });
      } else if (extraField.key === 'serviceAmps') {
        rows.push({ label: 'Service Spec', value: `${v.serviceAmps || '200A'} Main Panel` });
      } else if (extraField.key === 'baths') {
        const baths = Math.max(1, Math.round(toSafeNum(v.baths, 2, 1)));
        rows.push({ label: 'Fixture Scope', value: `${baths} Bath Group${baths > 1 ? 's' : ''}` });
      }
      rows.push({ label: 'CDTFA Reg 1521 Tax (9.50% parts)', value: fmtUSD(q.taxCents) });
      const badgeTone = q.marginPct >= 38 ? 'verified' : 'warn';
      const badgeText = q.marginPct >= 38 ? 'HEALTHY MARGIN' : 'CHECK MARGIN';
      return {
        rows,
        totalLabel: 'Customer Quote Total (Labor Tax: $0.00)',
        totalValue: fmtUSD(q.totalCents),
        badgeText,
        badgeTone,
        formula: `Est. gross profit ${fmtUSD(q.profitCents)} (${q.marginPct.toFixed(1)}% pre-tax margin after 62% parts / 54% labor cost). ${tradeNote}`,
        reportMeta: `Reg 1521 Parts-Only · Tier: ${q.tierLabel} · 9.50% LA District Tax`
      };
    }
  };
}

export const TOOL_ENGINES = Object.freeze({
  'tool-01-manual-j': {
    id: 'tool-01-manual-j',
    docPrefix: 'MJ-01',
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
      const sqft = toSafeNum(v.sqft, 1800, 200);
      const ceilF = toSafeNum(v.ceiling, 1, 0.8);
      const envF = toSafeNum(v.envelope, 1, 0.7);
      const solarF = toSafeNum(v.solar, 1, 0.8);
      // LA Basin rule-of-thumb block load baseline: 23.5 BTU/sq ft adjusted
      const coolBtu = Math.round(sqft * 23.5 * ceilF * envF * solarF);
      const heatBtu = Math.round(coolBtu * 0.82);
      const exactTons = coolBtu / 12000;
      const recTons = Math.max(1.5, Math.ceil(exactTons * 2) / 2);
      const safetyPct = (((recTons * 12000) / coolBtu - 1) * 100);
      return {
        rows: [
          { label: 'Cooling Sensible+Latent Load', value: `${coolBtu.toLocaleString('en-US')} BTU/h` },
          { label: 'Est. Heating Load (LA Basin)', value: `${heatBtu.toLocaleString('en-US')} BTU/h` },
          { label: 'Exact Load Tonnage', value: `${exactTons.toFixed(2)} Ton` },
          { label: 'Nominal Buffer vs. Rec. Unit', value: `${safetyPct >= 0 ? '+' : ''}${safetyPct.toFixed(1)}%` }
        ],
        totalLabel: 'Recommended Equipment Size',
        totalValue: `${recTons.toFixed(1)} TON`,
        badgeText: recTons <= 5 ? 'SIZED · VERIFY ROOM-BY-ROOM' : 'MULTI-ZONE ADVISED',
        badgeTone: recTons <= 5 ? 'verified' : 'warn',
        formula: 'Block load = sq ft × 23.5 BTU/h × ceiling × envelope × solar factor. Always confirm room-by-room ACCA Manual J before final permit pull.',
        reportMeta: 'LA Design Temp: 92°F Clg / 43°F Htg · Quick Block Estimate'
      };
    }
  },

  'tool-02-hvac-quote': makeQuoteToolSpec({
    id: 'tool-02-hvac-quote',
    docPrefix: 'HV-02',
    partsDef: '1480.00',
    laborDef: '1086.21',
    extraField: { key: 'permit', label: 'Permit / HERS Fee ($ · $0 Tax)', type: 'number', step: '1.00', min: 0, value: '0.00' },
    tradeNote: 'Heat pump changeout baseline matches /hvac hub.'
  }),

  'tool-03-duct-static': {
    id: 'tool-03-duct-static',
    docPrefix: 'DS-03',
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
      const supply = toSafeNum(v.supply, 0.26, 0);
      const ret = toSafeNum(v.returnW, 0.22, 0);
      const tesp = supply + ret;
      const tons = toSafeNum(v.tons, 3.5, 1);
      const targetCfm = Math.round(tons * 400);
      const trunkCap = toSafeNum(v.trunk, 1400, 300);
      const loadRatio = (targetCfm / trunkCap) * 100;
      const status = tesp <= 0.50 && loadRatio <= 105
        ? { text: 'PASS · WITHIN OEM SPEC', tone: 'verified', note: 'Static pressure is at or below 0.50 in. w.g. with balanced trunk capacity.' }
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
        reportMeta: 'Manual D / OEM 0.50 in. w.g. Benchmark · Static Check'
      };
    }
  },

  'tool-04-panel-quote': makeQuoteToolSpec({
    id: 'tool-04-panel-quote',
    docPrefix: 'EL-04',
    partsDef: '1920.00',
    laborDef: '1690.00',
    extraField: {
      key: 'serviceAmps',
      label: 'Service Panel Rating',
      type: 'select',
      value: '200A',
      options: [
        { value: '100A', label: '100A Standard Upgrade' },
        { value: '200A', label: '200A Main Panel (LADWP)' },
        { value: '400A', label: '400A Heavy-Up / ADU Ready' }
      ]
    },
    tradeNote: '200A panel upgrade baseline matches /electrical hub.'
  }),

  'tool-05-conduit-fill': {
    id: 'tool-05-conduit-fill',
    docPrefix: 'CF-05',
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
        label: 'Conductor (THHN Copper)',
        type: 'select',
        value: '#10',
        options: Object.keys(THHN_WIRE).map((g) => ({ value: g, label: `${g} AWG THHN` }))
      },
      { key: 'count', label: 'Conductor Count', type: 'number', step: '1', min: 1, value: '4' }
    ],
    compute(v) {
      const mat = CONDUIT_AREA_40_SQ_IN[v.conduit] ? v.conduit : 'EMT';
      const size = CONDUIT_AREA_40_SQ_IN[mat][v.size] ? v.size : '3/4"';
      const gauge = THHN_WIRE[v.gauge] ? v.gauge : '#10';
      const count = Math.max(1, Math.round(toSafeNum(v.count, 4, 1)));
      const wire = THHN_WIRE[gauge];
      const totalArea = wire.area * count;
      const limitFrac = count === 1 ? 0.53 : count === 2 ? 0.31 : 0.40;
      const area40 = CONDUIT_AREA_40_SQ_IN[mat][size];
      const internalArea = area40 / 0.40;
      const fillPct = (totalArea / internalArea) * 100;
      const maxPct = limitFrac * 100;
      const pass = fillPct <= maxPct;

      // Derate for current-carrying conductors
      const derate = count <= 3 ? 1.0 : count <= 6 ? 0.8 : count <= 9 ? 0.7 : 0.5;
      const adjAmp = Math.min(wire.ampTerm, Math.floor(wire.amp90 * derate));

      let recSize = '2"+';
      for (const s of CONDUIT_SIZES) {
        const cap = (CONDUIT_AREA_40_SQ_IN[mat][s] / 0.40) * limitFrac;
        if (totalArea <= cap) {
          recSize = s;
          break;
        }
      }

      return {
        rows: [
          { label: 'Conductor Area Sum', value: `${totalArea.toFixed(4)} in²` },
          { label: `NEC Fill Limit (${count} wire${count > 1 ? 's' : ''})`, value: `${maxPct.toFixed(0)}% max` },
          { label: 'Adjusted Ampacity (310.16)', value: `${adjAmp} A (${Math.round(derate * 100)}% derate)` },
          { label: 'Min. Compliant Trade Size', value: `${recSize} ${mat}` }
        ],
        totalLabel: 'Computed Conduit Fill',
        totalValue: `${fillPct.toFixed(1)}% · ${pass ? 'PASS' : 'OVER'}`,
        badgeText: pass ? 'NEC CH. 9 PASS' : 'UPSIZE CONDUIT',
        badgeTone: pass ? 'verified' : 'warn',
        formula: `NEC Table 4/5: ${count}× ${gauge} THHN in ${size} ${mat}. Limit is 53% (1 wire), 31% (2 wires), or 40% (3+ wires).`,
        reportMeta: `NEC Chapter 9 Fill & Derating · ${mat} ${size}`
      };
    }
  },

  'tool-06-ev-circuit': {
    id: 'tool-06-ev-circuit',
    docPrefix: 'EV-06',
    fields: [
      {
        key: 'breaker',
        label: 'Charger Circuit Breaker',
        type: 'select',
        value: '60',
        options: [
          { value: '40', label: '40A Breaker (32A cont.)' },
          { value: '50', label: '50A Breaker (40A cont.)' },
          { value: '60', label: '60A Breaker (48A cont.)' }
        ]
      },
      { key: 'length', label: 'One-Way Run Length (ft)', type: 'number', step: '5', min: 5, value: '45' },
      {
        key: 'material',
        label: 'Conductor Material',
        type: 'select',
        value: 'Cu',
        options: [
          { value: 'Cu', label: 'Copper (K = 12.9)' },
          { value: 'Al', label: 'Aluminum (K = 21.2)' }
        ]
      },
      { key: 'hours', label: 'Install Labor Hours', type: 'number', step: '0.5', min: 1, value: '4.5' }
    ],
    compute(v) {
      const breaker = Number(v.breaker) || 60;
      const contAmps = breaker * 0.8;
      const length = toSafeNum(v.length, 45, 5);
      const isCu = v.material !== 'Al';
      const hours = toSafeNum(v.hours, 4.5, 1);

      const baseGauge = breaker >= 60 ? (isCu ? '#6' : '#4') : breaker >= 50 ? (isCu ? '#6' : '#4') : (isCu ? '#8' : '#6');
      const cmil = THHN_WIRE[baseGauge].cmil;
      const kVal = isCu ? 12.9 : 21.2;
      const vDrop = (2 * kVal * contAmps * length) / cmil;
      const vDropPct = (vDrop / 240) * 100;

      const wireCostPerFtCents = isCu ? (breaker >= 60 ? 360 : 285) : 185;
      const hardwareCents = breaker >= 60 ? 29500 : 24500; // breaker, conduit, box, fittings
      const partsCents = hardwareCents + Math.round(length * wireCostPerFtCents);
      const laborCents = Math.round(hours * 14500);
      const permitCents = 18500; // typical LADBS EV permit allowance ($0 tax)
      const taxCents = computeTaxCents(partsCents, DEFAULT_TAX_BPS);
      const totalCents = partsCents + laborCents + permitCents + taxCents;

      return {
        rows: [
          { label: `Feeder Spec (${contAmps.toFixed(0)}A cont.)`, value: `${baseGauge} ${isCu ? 'Cu' : 'Al'} · ${breaker}A` },
          { label: '240V Voltage Drop (3% max)', value: `${vDropPct.toFixed(2)}% (${vDrop.toFixed(1)}V)` },
          { label: 'Parts & Wire (9.50% taxed)', value: fmtUSD(partsCents) },
          { label: 'Labor + Permit ($0 tax)', value: fmtUSD(laborCents + permitCents) },
          { label: 'CDTFA Reg 1521 Tax (parts)', value: fmtUSD(taxCents) }
        ],
        totalLabel: 'Itemized EV Circuit Total',
        totalValue: fmtUSD(totalCents),
        badgeText: vDropPct <= 3.0 ? 'VDROP OK · QUOTE READY' : 'UPSIZE WIRE (+1 GA)',
        badgeTone: vDropPct <= 3.0 ? 'verified' : 'warn',
        formula: `Vdrop = (2 × ${kVal} × ${contAmps.toFixed(0)}A × ${length}ft) / ${cmil.toLocaleString('en-US')} cmil. Labor @ $145/hr + $185 permit ($0 tax).`,
        reportMeta: `EV 240V Dedicated Circuit · ${breaker}A · ${length} ft Run`
      };
    }
  },

  'tool-07-pex-repipe': makeQuoteToolSpec({
    id: 'tool-07-pex-repipe',
    docPrefix: 'PL-07',
    partsDef: '1640.00',
    laborDef: '2101.51',
    extraField: { key: 'baths', label: 'Bathrooms / Fixture Groups', type: 'number', step: '1', min: 1, value: '2' },
    tradeNote: 'Plumbing 2-bath PEX repipe baseline locked to $3,897.31.'
  }),

  'tool-08-tankless-gas': {
    id: 'tool-08-tankless-gas',
    docPrefix: 'TG-08',
    fields: [
      { key: 'showers', label: 'Simultaneous Showers / Faucets', type: 'number', step: '1', min: 1, value: '3' },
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
      const fixtures = Math.max(1, Math.round(toSafeNum(v.showers, 3, 1)));
      const inlet = toSafeNum(v.inlet, 60, 40);
      const setpoint = toSafeNum(v.setpoint, 120, 100);
      const runFt = toSafeNum(v.runFt, 40, 5);
      // 2.2 GPM avg modern fixture flow + 15% diversity at 3+
      const peakGpm = fixtures <= 2 ? fixtures * 2.2 : fixtures * 2.2 * 0.9;
      const deltaT = Math.max(20, setpoint - inlet);
      // BTU/h = 500 × GPM × ΔT / 0.93 Condensing efficiency
      const rawBtu = 500 * peakGpm * deltaT;
      const inputKbtu = Math.ceil((rawBtu / 0.93) / 1000);
      // Add 4 ft equivalent per typical 4 fittings allowance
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
          { label: `Selected Pipe Capacity`, value: capAtRun ? `${capAtRun.toLocaleString('en-US')} kBTU/h` : 'Custom Manifold' }
        ],
        totalLabel: 'Required GPM · Min. Gas Pipe',
        totalValue: `${peakGpm.toFixed(1)} GPM · ${pipeSize}`,
        badgeText: needDual ? 'CASCADE / 2-UNIT SPEC' : 'SINGLE 199k UNIT OK',
        badgeTone: needDual ? 'warn' : 'verified',
        formula: `Input BTU = (500 × ${peakGpm.toFixed(1)} GPM × ${deltaT}°F) / 0.93. Pipe sized from Sch 40 0.5 in. w.g. drop table.`,
        reportMeta: `Tankless Natural Gas Sizing · ${effLen} ft Effective Run`
      };
    }
  },

  'tool-09-dispatch-router': {
    id: 'tool-09-dispatch-router',
    docPrefix: 'DR-09',
    fields: [
      { key: 'crews', label: 'Active Trucks / Crews', type: 'number', step: '1', min: 1, value: '3' },
      { key: 'jobs', label: 'Total Daily Jobs', type: 'number', step: '1', min: 1, value: '12' },
      { key: 'jobMin', label: 'Avg Job Duration (min)', type: 'number', step: '5', min: 15, value: '75' },
      { key: 'driveMin', label: 'Avg Drive Between Stops (min)', type: 'number', step: '5', min: 5, value: '22' }
    ],
    compute(v) {
      const crews = Math.max(1, Math.round(toSafeNum(v.crews, 3, 1)));
      const jobs = Math.max(1, Math.round(toSafeNum(v.jobs, 12, 1)));
      const jobMin = toSafeNum(v.jobMin, 75, 15);
      const driveMin = toSafeNum(v.driveMin, 22, 5);
      const jobsPerCrew = Math.ceil(jobs / crews);
      const wrenchMin = jobsPerCrew * jobMin;
      const windshieldMin = (jobsPerCrew + 1) * driveMin; // includes yard start/return avg
      const totalMin = wrenchMin + windshieldMin;
      const windshieldPct = (windshieldMin / totalMin) * 100;
      const shiftCap = 480; // 8-hour shift
      const otMin = Math.max(0, totalMin - shiftCap);
      const otCostCents = divRoundHalfUp(Math.round(otMin) * 12000 * crews, 60); // $120/hr blended OT rate
      return {
        rows: [
          { label: 'Max Stops per Truck', value: `${jobsPerCrew} stop${jobsPerCrew > 1 ? 's' : ''}/day` },
          { label: 'Billable Wrench Time / Crew', value: `${(wrenchMin / 60).toFixed(2)} hr` },
          { label: 'Windshield Time %', value: `${windshieldPct.toFixed(1)}%` },
          { label: 'Fleet Overtime Risk (8h cap)', value: otMin > 0 ? `+${otMin} min/tr (${fmtUSD(otCostCents)})` : '$0.00 (On Shift)' }
        ],
        totalLabel: 'Day Length per Truck',
        totalValue: `${(totalMin / 60).toFixed(2)} HR · ${otMin > 0 ? 'OT' : 'OK'}`,
        badgeText: otMin > 0 ? 'OVER 8H SHIFT CAP' : 'BALANCED ROUTE',
        badgeTone: otMin > 0 ? 'warn' : 'verified',
        formula: `Total min/truck = (${jobsPerCrew} × ${jobMin}m job) + (${jobsPerCrew + 1} × ${driveMin}m drive). Blended OT priced at $120.00/hr.`,
        reportMeta: `Daily Dispatch Board · ${crews} Trucks · ${jobs} Jobs`
      };
    }
  },

  'tool-10-parts-margin': {
    id: 'tool-10-parts-margin',
    docPrefix: 'PM-10',
    fields: [
      { key: 'trucks', label: 'Fleet Truck Count', type: 'number', step: '1', min: 1, value: '4' },
      { key: 'par', label: 'Par Level Qty / Truck', type: 'number', step: '1', min: 1, value: '6' },
      { key: 'onHand', label: 'Total Qty On Hand', type: 'number', step: '1', min: 0, value: '14' },
      { key: 'cost', label: 'Vendor Unit Cost ($)', type: 'number', step: '0.50', min: 0.5, value: '42.50' },
      { key: 'markup', label: 'Target Markup (%)', type: 'number', step: '1', min: 0, value: '45' }
    ],
    compute(v) {
      const trucks = Math.max(1, Math.round(toSafeNum(v.trucks, 4, 1)));
      const par = Math.max(1, Math.round(toSafeNum(v.par, 6, 1)));
      const onHand = Math.max(0, Math.round(toSafeNum(v.onHand, 14, 0)));
      const unitCostCents = toCents(v.cost, 42.5);
      const markupPct = toSafeNum(v.markup, 45, 0);

      const fleetTarget = trucks * par;
      const reorderQty = Math.max(0, fleetTarget - onHand);
      const poSubtotalCents = reorderQty * unitCostCents;
      const sellUnitCents = divRoundHalfUp(unitCostCents * Math.round((100 + markupPct) * 100), 10000);
      const grossMarginPct = sellUnitCents > 0 ? ((sellUnitCents - unitCostCents) / sellUnitCents) * 100 : 0;
      const retailTaxCents = computeTaxCents(sellUnitCents, DEFAULT_TAX_BPS);
      const healthy = grossMarginPct >= 28;
      return {
        rows: [
          { label: `Fleet Par Target (${trucks}×${par})`, value: `${fleetTarget} units` },
          { label: 'On Hand / Shortfall', value: `${onHand} / ${reorderQty} to buy` },
          { label: 'Unit Sell Price (pre-tax)', value: `${fmtUSD(sellUnitCents)} (+${fmtUSD(retailTaxCents)} tax)` },
          { label: 'Gross Margin (28% floor)', value: `${grossMarginPct.toFixed(1)}%` }
        ],
        totalLabel: 'Restock PO Subtotal',
        totalValue: `${reorderQty} QTY · ${fmtUSD(poSubtotalCents)}`,
        badgeText: healthy ? 'MARGIN HEALTHY' : 'BELOW 28% FLOOR',
        badgeTone: healthy ? 'verified' : 'warn',
        formula: `Markup ${markupPct.toFixed(0)}% yields ${grossMarginPct.toFixed(1)}% gross margin (margin = (sell - cost) / sell). Reg 1521 tax preview shown at 9.50%.`,
        reportMeta: `Van Restock PO · ${trucks} Trucks · 28% Margin Guardrail`
      };
    }
  }
});
