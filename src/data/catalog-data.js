// TrueShopCalc — Single Source of Truth 16-Tool Catalog (Demand Ranks 1–16)
// AI_ENABLED = false | Exact integer-cent tier pricing derived from PRICING_TIERS

import { PRICING_TIERS, AUDIT_ITEM, BUILD_OFFERS } from '../core/core-engine.js';

const FOUNDER_SPECIAL_TEXT = '$49 credit on tool orders';

export const CATALOG_TRADE_FILTERS = Object.freeze([
  { key: 'Multi-Trade', label: 'Multi-Trade' },
  { key: 'HVAC', label: 'HVAC' },
  { key: 'Electrical', label: 'Electrical' },
  { key: 'Plumbing', label: 'Plumbing' },
  { key: 'all', label: 'All Tools' }
]);

export const CATALOG_SORT_OPTIONS = Object.freeze([
  { key: 'rank', label: 'Default' },
  { key: 'price-asc', label: 'Price: Low to High' },
  { key: 'price-desc', label: 'Price: High to Low' }
]);

export const TOOL_CATALOG = Object.freeze([
  {
    id: 'tool-01-pricebook-quoter',
    sku: 'TSC-TOOL-PRICEBOOK-QUOTER',
    rank: 1,
    num: '01',
    name: 'Flat-Rate Pricebook & Good-Better-Best Quoter',
    tierKey: 'flagship',
    tier: PRICING_TIERS.flagship.label,
    priceCents: PRICING_TIERS.flagship.priceCents,
    amountCents: PRICING_TIERS.flagship.priceCents,
    regularCents: PRICING_TIERS.flagship.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.flagship.priceCents,
    balanceCents: 0,
    isCoreEssential: true,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    summary: 'Builds 3-tier customer quotes with locked labor burden, parts markup, and instant PDF/CSV export.',
    image: '/assets/tool-previews/tool-01-pricebook-quoter.png',
    imageAlt: 'Cropped interface preview of the Flat-Rate Pricebook and Good-Better-Best Quoter showing quote total and inputs',
    caption: 'Live interface: quote total, tax split & tier inputs'
  },
  {
    id: 'tool-02-job-costing-margin',
    sku: 'TSC-TOOL-JOB-COSTING-MARGIN',
    rank: 2,
    num: '02',
    name: 'Job Costing & True Margin Calculator',
    tierKey: 'flagship',
    tier: PRICING_TIERS.flagship.label,
    priceCents: PRICING_TIERS.flagship.priceCents,
    amountCents: PRICING_TIERS.flagship.priceCents,
    regularCents: PRICING_TIERS.flagship.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.flagship.priceCents,
    balanceCents: 0,
    isCoreEssential: true,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    summary: 'Calculates true net job profit after burdened labor, overhead allocation, materials, and merchant fees.',
    image: '/assets/tool-previews/tool-02-job-costing-margin.png',
    imageAlt: 'Cropped interface preview of the Job Costing and True Margin Calculator showing net profit readout and inputs',
    caption: 'Live interface: net profit, margin % & cost inputs'
  },
  {
    id: 'tool-03-dispatch-capacity',
    sku: 'TSC-TOOL-DISPATCH-CAPACITY',
    rank: 3,
    num: '03',
    name: 'Service Dispatch & Tech Capacity Board',
    tierKey: 'flagship',
    tier: PRICING_TIERS.flagship.label,
    priceCents: PRICING_TIERS.flagship.priceCents,
    amountCents: PRICING_TIERS.flagship.priceCents,
    regularCents: PRICING_TIERS.flagship.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.flagship.priceCents,
    balanceCents: 0,
    isCoreEssential: true,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade'],
    summary: 'Offline-ready daily schedule and truck utilization board for 3–10 tech fleets without per-seat fees.',
    image: '/assets/tool-previews/tool-03-dispatch-capacity.png',
    imageAlt: 'Cropped interface preview of the Service Dispatch and Tech Capacity Board showing utilization readout and inputs',
    caption: 'Live interface: truck hours & tech capacity'
  },
  {
    id: 'tool-04-change-order-tm',
    sku: 'TSC-TOOL-CHANGE-ORDER-TM',
    rank: 4,
    num: '04',
    name: 'Change Order & T&M Ticket Builder',
    tierKey: 'trade',
    tier: PRICING_TIERS.trade.label,
    priceCents: PRICING_TIERS.trade.priceCents,
    amountCents: PRICING_TIERS.trade.priceCents,
    regularCents: PRICING_TIERS.trade.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.trade.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    summary: 'Field-ready Time & Materials and out-of-scope change order calculator with digital customer sign-off.',
    image: '/assets/tool-previews/tool-04-change-order-tm.png',
    imageAlt: 'Cropped interface preview of the Change Order and T&M Ticket Builder showing ticket total readout and inputs',
    caption: 'Live interface: T&M ticket total, parts & labor markup'
  },
  {
    id: 'tool-07-cdtfa-1521-split',
    sku: 'TSC-TOOL-CDTFA-1521-SPLIT',
    rank: 5,
    num: '05',
    name: 'CDTFA Reg 1521 Tax & Lump-Sum Split Calc',
    tierKey: 'flagship',
    tier: PRICING_TIERS.flagship.label,
    priceCents: PRICING_TIERS.flagship.priceCents,
    amountCents: PRICING_TIERS.flagship.priceCents,
    regularCents: PRICING_TIERS.flagship.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.flagship.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'CA / LA MEP',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    summary: 'California construction contractor tax calculator separating fixtures, materials, and labor for lump-sum vs. T&M bids.',
    image: '/assets/tool-previews/tool-07-cdtfa-1521-split.png',
    imageAlt: 'Cropped interface preview of the CDTFA Reg 1521 Tax and Lump-Sum Split Calc showing tax split readout',
    caption: 'Live interface: Reg 1521 fixtures, materials & labor tax'
  },
  {
    id: 'tool-08-pm-agreement-builder',
    sku: 'TSC-TOOL-PM-AGREEMENT-BUILDER',
    rank: 6,
    num: '06',
    name: 'Preventive Maintenance (PM) Agreement Builder',
    tierKey: 'trade',
    tier: PRICING_TIERS.trade.label,
    priceCents: PRICING_TIERS.trade.priceCents,
    amountCents: PRICING_TIERS.trade.priceCents,
    regularCents: PRICING_TIERS.trade.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.trade.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Plumbing'],
    summary: 'Prices recurring annual/semi-annual service memberships with visit frequency, filter/parts allowance, and target margin.',
    image: '/assets/tool-previews/tool-08-pm-agreement-builder.png',
    imageAlt: 'Cropped interface preview of the Preventive Maintenance Agreement Builder showing annual membership readout',
    caption: 'Live interface: annual plan price, visit margin & visits'
  },
  {
    id: 'tool-14-truck-stock-par',
    sku: 'TSC-TOOL-TRUCK-STOCK-PAR',
    rank: 7,
    num: '07',
    name: 'Truck Stock & Restock Par-Level Sheet',
    tierKey: 'field',
    tier: PRICING_TIERS.field.label,
    priceCents: PRICING_TIERS.field.priceCents,
    amountCents: PRICING_TIERS.field.priceCents,
    regularCents: PRICING_TIERS.field.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.field.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade'],
    summary: 'Van inventory min/max par sheet and supply-house restock order generator for 3–10 truck fleets.',
    image: '/assets/tool-previews/tool-14-truck-stock-par.png',
    imageAlt: 'Cropped interface preview of the Truck Stock and Restock Par-Level Sheet showing reorder cost readout',
    caption: 'Live interface: restock units, PO total & van par levels'
  },
  {
    id: 'tool-06-panel-load-upgrade',
    sku: 'TSC-TOOL-PANEL-LOAD-UPGRADE',
    rank: 8,
    num: '08',
    name: 'Electrical Panel Load & Service Upgrade Calc',
    tierKey: 'trade',
    tier: PRICING_TIERS.trade.label,
    priceCents: PRICING_TIERS.trade.priceCents,
    amountCents: PRICING_TIERS.trade.priceCents,
    regularCents: PRICING_TIERS.trade.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.trade.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Electrical',
    tradeTags: ['Electrical'],
    summary: 'NEC-aligned residential/light-commercial load calculation for 200A/400A upgrades, EV chargers, and heat pumps.',
    image: '/assets/tool-previews/tool-06-panel-load-upgrade.png',
    imageAlt: 'Cropped interface preview of the Electrical Panel Load and Service Upgrade Calc showing ampacity readout and inputs',
    caption: 'Live interface: service amps & panel check'
  },
  {
    id: 'tool-05-manual-j-load',
    sku: 'TSC-TOOL-MANUAL-J-LOAD',
    rank: 9,
    num: '09',
    name: 'Manual J-Style HVAC Load & Sizing Estimator',
    tierKey: 'flagship',
    tier: PRICING_TIERS.flagship.label,
    priceCents: PRICING_TIERS.flagship.priceCents,
    amountCents: PRICING_TIERS.flagship.priceCents,
    regularCents: PRICING_TIERS.flagship.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.flagship.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'HVAC',
    tradeTags: ['HVAC'],
    summary: 'Room-by-room heating/cooling BTU load and tonnage estimator for equipment replacement quotes.',
    image: '/assets/tool-previews/tool-05-manual-j-load.png',
    imageAlt: 'Cropped interface preview of the Manual J-Style HVAC Load and Sizing Estimator showing recommended tonnage readout',
    caption: 'Live interface: BTU load, recommended tonnage & sq ft'
  },
  {
    id: 'tool-09-water-heater-gas-btu',
    sku: 'TSC-TOOL-WATER-HEATER-GAS-BTU',
    rank: 10,
    num: '10',
    name: 'Water Heater & Gas Line BTU Sizing Tool',
    tierKey: 'trade',
    tier: PRICING_TIERS.trade.label,
    priceCents: PRICING_TIERS.trade.priceCents,
    amountCents: PRICING_TIERS.trade.priceCents,
    regularCents: PRICING_TIERS.trade.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.trade.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Plumbing',
    tradeTags: ['Plumbing'],
    summary: 'Sizes tankless/storage water heaters (GPM + temp rise) and verifies gas pipe length/diameter capacity.',
    image: '/assets/tool-previews/tool-09-water-heater-gas-btu.png',
    imageAlt: 'Cropped interface preview of the Water Heater and Gas Line BTU Sizing Tool showing BTU capacity readout',
    caption: 'Live interface: GPM rise, BTU demand & gas pipe sizing'
  },
  {
    id: 'tool-11-permit-title24-hers',
    sku: 'TSC-TOOL-PERMIT-TITLE24-HERS',
    rank: 11,
    num: '11',
    name: 'Permit, Title 24 / HERS & Inspection Tracker',
    tierKey: 'trade',
    tier: PRICING_TIERS.trade.label,
    priceCents: PRICING_TIERS.trade.priceCents,
    amountCents: PRICING_TIERS.trade.priceCents,
    regularCents: PRICING_TIERS.trade.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.trade.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'HVAC / Elec',
    tradeTags: ['HVAC', 'Electrical'],
    summary: 'Tracks municipal permit stages, HERS rater verification, and Title 24 compliance packets before final billing.',
    image: '/assets/tool-previews/tool-11-permit-title24-hers.png',
    imageAlt: 'Cropped interface preview of the Permit, Title 24 / HERS and Inspection Tracker showing compliance fees readout',
    caption: 'Live interface: permit, HERS & Title 24 closeout total'
  },
  {
    id: 'tool-13-conduit-fill-vdrop',
    sku: 'TSC-TOOL-CONDUIT-FILL-VDROP',
    rank: 12,
    num: '12',
    name: 'Conduit Fill & Voltage Drop Calculator',
    tierKey: 'field',
    tier: PRICING_TIERS.field.label,
    priceCents: PRICING_TIERS.field.priceCents,
    amountCents: PRICING_TIERS.field.priceCents,
    regularCents: PRICING_TIERS.field.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.field.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Electrical',
    tradeTags: ['Electrical'],
    summary: 'Verifies NEC conduit fill percentages and wire gauge sizing over distance to stay within 3%–5% voltage drop limits.',
    image: '/assets/tool-previews/tool-13-conduit-fill-vdrop.png',
    imageAlt: 'Cropped interface preview of the Conduit Fill and Voltage Drop Calculator showing fill percent and drop readout',
    caption: 'Live interface: conduit fill %, voltage drop & AWG'
  },
  {
    id: 'tool-10-duct-static-cfm',
    sku: 'TSC-TOOL-DUCT-STATIC-CFM',
    rank: 13,
    num: '13',
    name: 'Duct Static Pressure & CFM Airflow Calculator',
    tierKey: 'trade',
    tier: PRICING_TIERS.trade.label,
    priceCents: PRICING_TIERS.trade.priceCents,
    amountCents: PRICING_TIERS.trade.priceCents,
    regularCents: PRICING_TIERS.trade.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.trade.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'HVAC',
    tradeTags: ['HVAC'],
    summary: 'Computes required CFM per ton, friction rate, and supply/return duct sizing to prevent static pressure callbacks.',
    image: '/assets/tool-previews/tool-10-duct-static-cfm.png',
    imageAlt: 'Cropped interface preview of the Duct Static Pressure and CFM Airflow Calculator showing airflow readout',
    caption: 'Live interface: CFM target, friction rate & trunk check'
  },
  {
    id: 'tool-16-sub-bid-matrix',
    sku: 'TSC-TOOL-SUB-BID-MATRIX',
    rank: 14,
    num: '14',
    name: 'Subcontractor & Bid Comparison Matrix',
    tierKey: 'field',
    tier: PRICING_TIERS.field.label,
    priceCents: PRICING_TIERS.field.priceCents,
    amountCents: PRICING_TIERS.field.priceCents,
    regularCents: PRICING_TIERS.field.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.field.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Multi-Trade / GC',
    tradeTags: ['Multi-Trade'],
    summary: 'Normalizes competing sub bids across scope inclusions, exclusions, and markup tiers for prime/GC proposals.',
    image: '/assets/tool-previews/tool-16-sub-bid-matrix.png',
    imageAlt: 'Cropped interface preview of the Subcontractor and Bid Comparison Matrix showing normalized spread readout',
    caption: 'Live interface: normalized sub bids, spread & markup'
  },
  {
    id: 'tool-15-field-sizing-takeoff',
    sku: 'TSC-TOOL-FIELD-SIZING-TAKEOFF',
    rank: 15,
    num: '15',
    name: 'Field Sizing & Takeoff Pack',
    tierKey: 'field',
    tier: PRICING_TIERS.field.label,
    priceCents: PRICING_TIERS.field.priceCents,
    amountCents: PRICING_TIERS.field.priceCents,
    regularCents: PRICING_TIERS.field.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.field.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Multi-Trade',
    tradeTags: ['Multi-Trade', 'HVAC', 'Electrical', 'Plumbing'],
    summary: 'Linear/count material takeoff sheet with waste-factor multipliers and supplier bid export.',
    image: '/assets/tool-previews/tool-15-field-sizing-takeoff.png',
    imageAlt: 'Cropped interface preview of the Field Sizing and Takeoff Pack showing order quantity readout and inputs',
    caption: 'Live interface: takeoff qty, waste factor & order cost'
  },
  {
    id: 'tool-12-hydronic-pipe-headloss',
    sku: 'TSC-TOOL-HYDRONIC-PIPE-HEADLOSS',
    rank: 16,
    num: '16',
    name: 'Hydronic / Pipe Sizing & Head Loss Calculator',
    tierKey: 'field',
    tier: PRICING_TIERS.field.label,
    priceCents: PRICING_TIERS.field.priceCents,
    amountCents: PRICING_TIERS.field.priceCents,
    regularCents: PRICING_TIERS.field.priceCents,
    billing: 'one_time',
    depositCents: PRICING_TIERS.field.priceCents,
    balanceCents: 0,
    isCoreEssential: false,
    founderSpecial: FOUNDER_SPECIAL_TEXT,
    trade: 'Plumbing',
    tradeTags: ['Plumbing'],
    summary: 'Calculates water velocity (FPS), friction head loss, and circulator/booster pump sizing for repipes and loops.',
    image: '/assets/tool-previews/tool-12-hydronic-pipe-headloss.png',
    imageAlt: 'Cropped interface preview of the Hydronic / Pipe Sizing and Head Loss Calculator showing head loss readout',
    caption: 'Live interface: head loss, velocity (FPS) & pipe size'
  }
]);

export function queryCatalogTools(
  { tier = 'all', trade = 'all', sortBy = 'rank' } = {},
  tools = TOOL_CATALOG
) {
  const tierKey = String(tier || 'all').trim();
  const tradeKey = String(trade || 'all').trim();
  const sortKey = String(sortBy || 'rank').trim();

  const filtered = tools.filter((tool) => {
    if (tierKey !== 'all' && tool.tierKey !== tierKey) return false;
    if (tradeKey !== 'all') {
      const matchesTrade = tool.trade === tradeKey || (Array.isArray(tool.tradeTags) && tool.tradeTags.includes(tradeKey));
      if (!matchesTrade) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (sortKey === 'price-asc') {
      return a.priceCents - b.priceCents || a.rank - b.rank;
    }
    if (sortKey === 'price-desc') {
      return b.priceCents - a.priceCents || a.rank - b.rank;
    }
    return a.rank - b.rank;
  });
}

export function getAllCatalogItems() {
  return [AUDIT_ITEM, ...BUILD_OFFERS, ...TOOL_CATALOG];
}

export function getCatalogItemBySku(sku) {
  const key = String(sku || '').trim();
  if (!key) return null;
  if (AUDIT_ITEM.sku === key || AUDIT_ITEM.id === key) return AUDIT_ITEM;
  const build = BUILD_OFFERS.find((item) => item.sku === key || item.id === key);
  if (build) return build;
  return TOOL_CATALOG.find((item) => item.sku === key || item.id === key) || null;
}
