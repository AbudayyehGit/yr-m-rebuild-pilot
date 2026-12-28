// YouRadius.com — Single Source of Truth 16-Tool Catalog (Demand Ranks 1–16)
// AI_ENABLED = false | Integer-cent founding & regular prices

import { BUNDLE_PRICING } from '../core/core-engine.js';

export const TOOL_SINGLE_PRICE_CENTS = 29900; // $299 founding standalone flagship utility
export const TOOL_PACK_3_PRICE_CENTS = BUNDLE_PRICING.threeToolCents; // $695 3-Tool Pack
export const TOOL_PACK_5_PRICE_CENTS = BUNDLE_PRICING.fiveToolCents; // $1,095 5-Tool Pack
export const TOOL_FULL_SUITE_PRICE_CENTS = BUNDLE_PRICING.fullSuiteCents; // $1,595 Full 16-Tool Suite

export const PACK_ITEMS = Object.freeze({
  single: Object.freeze({ id: 'pkg-single-tool', name: 'Single Founding Tool', priceCents: TOOL_SINGLE_PRICE_CENTS, eligible: true }),
  pack3: Object.freeze({ id: 'pkg-3-tool', name: '3-Tool Pack', priceCents: TOOL_PACK_3_PRICE_CENTS, eligible: true }),
  pack5: Object.freeze({ id: 'pkg-5-tool', name: '5-Tool Pack', priceCents: TOOL_PACK_5_PRICE_CENTS, eligible: true }),
  suite: Object.freeze({ id: 'pkg-full-suite', name: 'Full 16-Tool Suite', priceCents: TOOL_FULL_SUITE_PRICE_CENTS, eligible: true })
});

export const CATALOG_FILTERS = Object.freeze([
  { key: 'all', label: 'All (16)' },
  { key: 'core10', label: 'Core 10' },
  { key: 'custom', label: 'Custom & LA (6)' },
  { key: 'HVAC', label: 'HVAC' },
  { key: 'Electrical', label: 'Electrical' },
  { key: 'Plumbing', label: 'Plumbing' },
  { key: 'Multi-Trade', label: 'Multi-Trade' }
]);

export const TOOL_CATALOG = Object.freeze([
  {
    id: 'tool-01-pricebook-quoter',
    rank: 1,
    num: '01',
    name: 'Flat-Rate Pricebook & Good-Better-Best Quoter',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    foundingPriceCents: 29900,
    regPriceCents: 49500,
    hourlyRateDollars: 150,
    summary: 'Builds 3-tier customer quotes with locked labor burden, parts markup, and instant PDF/CSV export.',
    image: '/assets/tool-previews/tool-01-pricebook-quoter.png',
    imageAlt: 'Cropped interface preview of the Flat-Rate Pricebook and Good-Better-Best Quoter showing LCD quote total and inputs',
    caption: 'Live interface: quote total, tax split & tier inputs'
  },
  {
    id: 'tool-02-job-costing-margin',
    rank: 2,
    num: '02',
    name: 'Job Costing & True Margin Calculator',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    foundingPriceCents: 29900,
    regPriceCents: 49500,
    hourlyRateDollars: 150,
    summary: 'Calculates true net job profit after burdened labor, overhead allocation, materials, and merchant fees.',
    image: '/assets/tool-previews/tool-02-job-costing-margin.png',
    imageAlt: 'Cropped interface preview of the Job Costing and True Margin Calculator showing net profit LCD readout and inputs',
    caption: 'Live interface: net profit, margin % & cost inputs'
  },
  {
    id: 'tool-03-dispatch-capacity',
    rank: 3,
    num: '03',
    name: 'Service Dispatch & Tech Capacity Board',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade'],
    foundingPriceCents: 29900,
    regPriceCents: 49500,
    hourlyRateDollars: 150,
    summary: 'Offline-ready daily schedule and truck utilization board for 3–10 tech fleets without per-seat fees.',
    image: '/assets/tool-previews/tool-03-dispatch-capacity.png',
    imageAlt: 'Cropped interface preview of the Service Dispatch and Tech Capacity Board showing utilization LCD readout and inputs',
    caption: 'Live interface: truck hours & tech capacity'
  },
  {
    id: 'tool-04-change-order-tm',
    rank: 4,
    num: '04',
    name: 'Change Order & T&M Ticket Builder',
    tierGroup: 'Custom Module',
    isCore10: false,
    isCustomLa: true,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    foundingPriceCents: 24900,
    regPriceCents: 39500,
    hourlyRateDollars: 125,
    summary: 'Field-ready Time & Materials and out-of-scope change order calculator with digital customer sign-off.',
    image: '/assets/tool-previews/tool-04-change-order-tm.png',
    imageAlt: 'Cropped interface preview of the Change Order and T&M Ticket Builder showing ticket total LCD readout and inputs',
    caption: 'Live interface: T&M ticket total, parts & labor markup'
  },
  {
    id: 'tool-05-manual-j-load',
    rank: 5,
    num: '05',
    name: 'Manual J-Style HVAC Load & Sizing Estimator',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'HVAC',
    tradeTags: ['HVAC'],
    foundingPriceCents: 29900,
    regPriceCents: 49500,
    hourlyRateDollars: 150,
    summary: 'Room-by-room heating/cooling BTU load and tonnage estimator for equipment replacement quotes.',
    image: '/assets/tool-previews/tool-05-manual-j-load.png',
    imageAlt: 'Cropped interface preview of the Manual J-Style HVAC Load and Sizing Estimator showing recommended tonnage LCD readout',
    caption: 'Live interface: BTU load, recommended tonnage & sq ft'
  },
  {
    id: 'tool-06-panel-load-upgrade',
    rank: 6,
    num: '06',
    name: 'Electrical Panel Load & Service Upgrade Calc',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'Electrical',
    tradeTags: ['Electrical'],
    foundingPriceCents: 24900,
    regPriceCents: 39500,
    hourlyRateDollars: 125,
    summary: 'NEC-aligned residential/light-commercial load calculation for 200A/400A upgrades, EV chargers, and heat pumps.',
    image: '/assets/tool-previews/tool-06-panel-load-upgrade.png',
    imageAlt: 'Cropped interface preview of the Electrical Panel Load and Service Upgrade Calc showing ampacity LCD readout and inputs',
    caption: 'Live interface: service amps & panel check'
  },
  {
    id: 'tool-07-cdtfa-1521-split',
    rank: 7,
    num: '07',
    name: 'CDTFA Reg 1521 Tax & Lump-Sum Split Calc',
    tierGroup: 'Custom Module',
    isCore10: false,
    isCustomLa: true,
    trade: 'CA / LA MEP',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    foundingPriceCents: 29900,
    regPriceCents: 49500,
    hourlyRateDollars: 150,
    summary: 'California construction contractor tax calculator separating fixtures, materials, and labor for lump-sum vs. T&M bids.',
    image: '/assets/tool-previews/tool-07-cdtfa-1521-split.png',
    imageAlt: 'Cropped interface preview of the CDTFA Reg 1521 Tax and Lump-Sum Split Calc showing tax split LCD readout',
    caption: 'Live interface: Reg 1521 fixtures, materials & labor tax'
  },
  {
    id: 'tool-08-pm-agreement-builder',
    rank: 8,
    num: '08',
    name: 'Preventive Maintenance (PM) Agreement Builder',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Plumbing'],
    foundingPriceCents: 24900,
    regPriceCents: 39500,
    hourlyRateDollars: 125,
    summary: 'Prices recurring annual/semi-annual service memberships with visit frequency, filter/parts allowance, and target margin.',
    image: '/assets/tool-previews/tool-08-pm-agreement-builder.png',
    imageAlt: 'Cropped interface preview of the Preventive Maintenance Agreement Builder showing annual membership LCD readout',
    caption: 'Live interface: annual plan price, visit margin & visits'
  },
  {
    id: 'tool-09-water-heater-gas-btu',
    rank: 9,
    num: '09',
    name: 'Water Heater & Gas Line BTU Sizing Tool',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'Plumbing',
    tradeTags: ['Plumbing'],
    foundingPriceCents: 24900,
    regPriceCents: 39500,
    hourlyRateDollars: 125,
    summary: 'Sizes tankless/storage water heaters (GPM + temp rise) and verifies gas pipe length/diameter capacity.',
    image: '/assets/tool-previews/tool-09-water-heater-gas-btu.png',
    imageAlt: 'Cropped interface preview of the Water Heater and Gas Line BTU Sizing Tool showing BTU capacity LCD readout',
    caption: 'Live interface: GPM rise, BTU demand & gas pipe sizing'
  },
  {
    id: 'tool-10-duct-static-cfm',
    rank: 10,
    num: '10',
    name: 'Duct Static Pressure & CFM Airflow Calculator',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'HVAC',
    tradeTags: ['HVAC'],
    foundingPriceCents: 24900,
    regPriceCents: 39500,
    hourlyRateDollars: 125,
    summary: 'Computes required CFM per ton, friction rate, and supply/return duct sizing to prevent static pressure callbacks.',
    image: '/assets/tool-previews/tool-10-duct-static-cfm.png',
    imageAlt: 'Cropped interface preview of the Duct Static Pressure and CFM Airflow Calculator showing airflow LCD readout',
    caption: 'Live interface: CFM target, friction rate & trunk check'
  },
  {
    id: 'tool-11-permit-title24-hers',
    rank: 11,
    num: '11',
    name: 'Permit, Title 24 / HERS & Inspection Tracker',
    tierGroup: 'Custom Module',
    isCore10: false,
    isCustomLa: true,
    trade: 'HVAC / Elec',
    tradeTags: ['HVAC', 'Electrical'],
    foundingPriceCents: 24900,
    regPriceCents: 39500,
    hourlyRateDollars: 125,
    summary: 'Tracks municipal permit stages, HERS rater verification, and Title 24 compliance packets before final billing.',
    image: '/assets/tool-previews/tool-11-permit-title24-hers.png',
    imageAlt: 'Cropped interface preview of the Permit, Title 24 / HERS and Inspection Tracker showing compliance fees LCD readout',
    caption: 'Live interface: permit, HERS & Title 24 closeout total'
  },
  {
    id: 'tool-12-hydronic-pipe-headloss',
    rank: 12,
    num: '12',
    name: 'Hydronic / Pipe Sizing & Head Loss Calculator',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'Plumbing',
    tradeTags: ['Plumbing'],
    foundingPriceCents: 22900,
    regPriceCents: 34900,
    hourlyRateDollars: 115,
    summary: 'Calculates water velocity (FPS), friction head loss, and circulator/booster pump sizing for repipes and loops.',
    image: '/assets/tool-previews/tool-12-hydronic-pipe-headloss.png',
    imageAlt: 'Cropped interface preview of the Hydronic / Pipe Sizing and Head Loss Calculator showing head loss LCD readout',
    caption: 'Live interface: head loss, velocity (FPS) & pipe size'
  },
  {
    id: 'tool-13-conduit-fill-vdrop',
    rank: 13,
    num: '13',
    name: 'Conduit Fill & Voltage Drop Calculator',
    tierGroup: 'Core 10 Utility',
    isCore10: true,
    isCustomLa: false,
    trade: 'Electrical',
    tradeTags: ['Electrical'],
    foundingPriceCents: 22900,
    regPriceCents: 34900,
    hourlyRateDollars: 115,
    summary: 'Verifies NEC conduit fill percentages and wire gauge sizing over distance to stay within 3%–5% voltage drop limits.',
    image: '/assets/tool-previews/tool-13-conduit-fill-vdrop.png',
    imageAlt: 'Cropped interface preview of the Conduit Fill and Voltage Drop Calculator showing fill percent and drop LCD readout',
    caption: 'Live interface: conduit fill %, voltage drop & AWG'
  },
  {
    id: 'tool-14-truck-stock-par',
    rank: 14,
    num: '14',
    name: 'Truck Stock & Restock Par-Level Sheet',
    tierGroup: 'Custom Module',
    isCore10: false,
    isCustomLa: true,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade'],
    foundingPriceCents: 22900,
    regPriceCents: 34900,
    hourlyRateDollars: 115,
    summary: 'Van inventory min/max par sheet and supply-house restock order generator for 3–10 truck fleets.',
    image: '/assets/tool-previews/tool-14-truck-stock-par.png',
    imageAlt: 'Cropped interface preview of the Truck Stock and Restock Par-Level Sheet showing reorder cost LCD readout',
    caption: 'Live interface: restock units, PO total & van par levels'
  },
  {
    id: 'tool-15-field-sizing-takeoff',
    rank: 15,
    num: '15',
    name: 'Field Sizing & Takeoff Pack',
    tierGroup: 'Cut 11th Tool',
    isCore10: false,
    isCustomLa: true,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    foundingPriceCents: 22900,
    regPriceCents: 34900,
    hourlyRateDollars: 115,
    summary: 'Linear/count material takeoff sheet with waste-factor multipliers and supplier bid export.',
    image: '/assets/tool-previews/tool-15-field-sizing-takeoff.png',
    imageAlt: 'Cropped interface preview of the Field Sizing and Takeoff Pack showing order quantity LCD readout and inputs',
    caption: 'Live interface: takeoff qty, waste factor & order cost'
  },
  {
    id: 'tool-16-sub-bid-matrix',
    rank: 16,
    num: '16',
    name: 'Subcontractor & Bid Comparison Matrix',
    tierGroup: 'Custom Module',
    isCore10: false,
    isCustomLa: true,
    trade: 'Multi-Trade / GC',
    tradeTags: ['Multi-Trade'],
    foundingPriceCents: 22900,
    regPriceCents: 34900,
    hourlyRateDollars: 115,
    summary: 'Normalizes competing sub bids across scope inclusions, exclusions, and markup tiers for prime/GC proposals.',
    image: '/assets/tool-previews/tool-16-sub-bid-matrix.png',
    imageAlt: 'Cropped interface preview of the Subcontractor and Bid Comparison Matrix showing normalized spread LCD readout',
    caption: 'Live interface: normalized sub bids, spread & markup'
  }
]);

export function filterTools(filterKey = 'all', tools = TOOL_CATALOG) {
  const key = String(filterKey || 'all').trim();
  const list = [...tools].sort((a, b) => a.rank - b.rank);
  if (key === 'all') return list;
  if (key === 'core10') return list.filter((t) => t.isCore10);
  if (key === 'custom') return list.filter((t) => t.isCustomLa);
  return list.filter((t) => t.trade === key || (Array.isArray(t.tradeTags) && t.tradeTags.includes(key)));
}

export function getToolsSortedByDemand(tools = TOOL_CATALOG) {
  return [...tools].sort((a, b) => a.rank - b.rank);
}
