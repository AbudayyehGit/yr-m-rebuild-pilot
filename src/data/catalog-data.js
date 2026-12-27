export const TOOL_SINGLE_PRICE_CENTS = 59500;
export const TOOL_SHOP_PRICE_CENTS = 119500;

export const TRADE_GROUPS = [
  { key: 'HVAC', label: 'HVAC', summary: 'Sizing, changeout quotes & airflow' },
  { key: 'Electrical', label: 'Electrical', summary: 'Panel loads, conduit fill & EV circuits' },
  { key: 'Plumbing', label: 'Plumbing', summary: 'Fixture repipes & gas line sizing' },
  { key: 'Ops', label: 'Logistics & Ops', summary: 'Crew routing & truck parts margin' }
];

export const TOOL_CATALOG = [
  {
    id: 'tool-02-hvac-quote',
    num: '02',
    demandRank: 1,
    demandScore: 98,
    demandLabel: 'Peak',
    trade: 'HVAC',
    discipline: 'Calculation',
    title: 'Heat Pump Changeout Quote Builder',
    summary: 'Good / Better / Best tiers, permit fees, and CDTFA Reg 1521 9.50% parts-only tax.',
    status: 'live',
    priceCents: TOOL_SINGLE_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '$2,706.81',
    route: '/hvac#sec-calc',
    eyebrow: 'HVAC · Calculation · Live Tool',
    iconKind: 'quote-calc',
    image: '/assets/aistudio/hvac-unit_b3d0996a.jpg',
    imageAlt: 'Technician servicing a rooftop HVAC heat pump unit with manifold gauges in Los Angeles',
    inputs: ['Parts & equipment ($ taxed)', 'Installation labor ($0 tax)', 'Tier multiplier (Good / Better / Best)'],
    outputs: ['Exact 9.50% parts-only tax', 'Margin check after est. cost', 'Client-ready PDF preview']
  },
  {
    id: 'tool-04-panel-quote',
    num: '04',
    demandRank: 2,
    demandScore: 96,
    demandLabel: 'Peak',
    trade: 'Electrical',
    discipline: 'Calculation',
    title: '200A Panel Upgrade & Load Calc',
    summary: 'Dwelling service load worksheet paired with LA parts-only tax and protected labor.',
    status: 'live',
    priceCents: TOOL_SINGLE_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '$3,792.40',
    route: '/electrical#sec-calc',
    eyebrow: 'Electrical · Calculation · Live Tool',
    iconKind: 'panel-meter',
    image: '/assets/aistudio/electrical-panel_be12eb7e.jpg',
    imageAlt: 'Open 200A main electrical breaker panel with digital clamp meter',
    inputs: ['Gear & breaker parts ($ taxed)', 'Licensed install labor ($0 tax)', 'Service tier selection'],
    outputs: ['Exact 9.50% parts-only tax', 'Gross margin readout', 'Client-ready PDF preview']
  },
  {
    id: 'tool-07-pex-repipe',
    num: '07',
    demandRank: 3,
    demandScore: 94,
    demandLabel: 'Peak',
    trade: 'Plumbing',
    discipline: 'Calculation',
    title: 'PEX Repipe Fixture-Count Estimator',
    summary: 'Fixture-unit counts, trunk runs, drywall patch allowance, and Reg 1521 parts tax.',
    status: 'live',
    priceCents: TOOL_SINGLE_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '$3,897.31',
    route: '/plumbing#sec-calc',
    eyebrow: 'Plumbing · Calculation · Live Tool',
    iconKind: 'pipe-manifold',
    image: '/src/assets/images/pex_manifold_1798414556341.jpg',
    imageAlt: 'Newly installed red and blue PEX-A plumbing repipe manifold with brass ball valves on wood framing',
    inputs: ['Pipe & manifold parts ($ taxed)', 'Repipe labor ($0 tax)', 'Good / Better / Best tier'],
    outputs: ['Exact 9.50% parts-only tax', 'Labor & margin split', 'Client-ready PDF preview']
  },
  {
    id: 'tool-01-manual-j',
    num: '01',
    demandRank: 4,
    demandScore: 91,
    demandLabel: 'High',
    trade: 'HVAC',
    discipline: 'Calculation',
    title: 'Manual J Quick Load & Tonnage Calc',
    summary: 'Sq ft, insulation, window exposure, and LA climate zone to tonnage recommendation.',
    status: 'live',
    priceCents: TOOL_SINGLE_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '4.0 Ton · LA Block',
    route: null,
    eyebrow: 'HVAC · Calculation · Live Tool',
    iconKind: 'load-meter',
    image: '/src/assets/images/manual_j_load_1798414556099.jpg',
    imageAlt: 'Residential HVAC floorplan blueprint with digital laser distance measure, scale ruler, and graph-paper clipboard',
    inputs: ['Conditioned sq ft', 'Window exposure & glazing', 'Ceiling height & duct location'],
    outputs: ['BTU heating/cooling load', 'Recommended equipment tonnage', 'Safety-factor range note']
  },
  {
    id: 'tool-06-ev-circuit',
    num: '06',
    demandRank: 5,
    demandScore: 89,
    demandLabel: 'High',
    trade: 'Electrical',
    discipline: 'Calculation',
    title: 'EV Charger & Subpanel Circuit Quoter',
    summary: 'Run length voltage drop, breaker sizing, permit allowance, and parts-only tax.',
    status: 'live',
    priceCents: TOOL_SINGLE_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '60A · $1,337.92',
    route: null,
    eyebrow: 'Electrical · Calculation · Live Tool',
    iconKind: 'ev-charger',
    image: '/src/assets/images/ev_charger_circuit_1798414557310.jpg',
    imageAlt: 'Level 2 residential EV wall charger fed by EMT conduit from a garage electrical subpanel',
    inputs: ['Charger amps & run length (ft)', 'Copper vs. aluminum feeder', 'Wall/attic trench labor hours'],
    outputs: ['Voltage drop % check', 'Breaker & wire spec summary', 'Itemized EV quote total']
  },
  {
    id: 'tool-08-tankless-gas',
    num: '08',
    demandRank: 6,
    demandScore: 86,
    demandLabel: 'High',
    trade: 'Plumbing',
    discipline: 'Calculation',
    title: 'Tankless Gas Line & GPM Sizing Calc',
    summary: 'Peak simultaneous GPM, temperature rise BTU, and natural gas pipe length check.',
    status: 'live',
    priceCents: TOOL_SINGLE_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '5.9 GPM · 1" Gas',
    route: null,
    eyebrow: 'Plumbing · Calculation · Live Tool',
    iconKind: 'gas-dial',
    image: '/assets/aistudio/plumbing-copper_38da8156.jpg',
    imageAlt: 'Tankless water heater with copper manifold piping and pipe wrench on wood workbench',
    inputs: ['Peak fixtures & inlet water temp', 'Total BTU demand', 'Longest gas run & fittings'],
    outputs: ['Required GPM & BTU class', 'Minimum gas pipe diameter', 'Pressure-drop safety note']
  },
  {
    id: 'tool-09-dispatch-router',
    num: '09',
    demandRank: 7,
    demandScore: 84,
    demandLabel: 'High',
    trade: 'Ops',
    discipline: 'Logistics',
    title: 'Crew Dispatch & Windshield-Time Router',
    summary: 'Zone-based daily job slotting, drive-time buffer, and overtime cost preview.',
    status: 'live',
    priceCents: TOOL_SINGLE_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '4 Stops · 6.83 hr',
    route: null,
    eyebrow: 'Logistics · Live Tool',
    iconKind: 'route-board',
    image: '/assets/aistudio/fleet-hero_3a6dc279.jpg',
    imageAlt: 'Eight white trade service vans lined up outside a Los Angeles contractor shop',
    inputs: ['Crew count & truck zones', 'Est. job duration & SLA window', 'Drive-time buffer & shift cap'],
    outputs: ['Balanced truck sequence', 'Windshield-time % readout', 'Overtime risk flag']
  },
  {
    id: 'tool-10-parts-margin',
    num: '10',
    demandRank: 8,
    demandScore: 81,
    demandLabel: 'Steady',
    trade: 'Ops',
    discipline: 'Operations',
    title: 'Parts Bin Restock & Margin Tracker',
    summary: 'Par-level van reorder sheet, vendor unit cost drift, and markup guardrails.',
    status: 'live',
    priceCents: TOOL_SHOP_PRICE_CENTS,
    turnaround: '10 bus. days',
    sample: '10 Qty · $425.00 PO',
    route: null,
    eyebrow: 'Operations · Live Tool',
    iconKind: 'parts-bin',
    image: '/src/assets/images/parts_bin_restock_1798414558217.jpg',
    imageAlt: 'Organized service van metal shelving stocked with labeled brass valve, copper elbow, and breaker bins plus inventory clipboard',
    inputs: ['Truck par levels & on-hand qty', 'Supplier cost & markup %', 'Fast-mover SKU thresholds'],
    outputs: ['Purchase reorder list', 'Margin floor alert flags', 'Van replenishment summary']
  },
  {
    id: 'tool-05-conduit-fill',
    num: '05',
    demandRank: 9,
    demandScore: 78,
    demandLabel: 'Steady',
    trade: 'Electrical',
    discipline: 'Calculation',
    title: 'Conduit Fill & Wire Ampacity Helper',
    summary: 'EMT / PVC fill percentage, conductor count derating, and temperature correction.',
    status: 'live',
    priceCents: TOOL_SINGLE_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '15.8% Fill · PASS',
    route: null,
    eyebrow: 'Electrical · Calculation · Live Tool',
    iconKind: 'conduit-ring',
    image: '/src/assets/images/conduit_fill_wires_1798414557478.jpg',
    imageAlt: 'Cut steel EMT conduit cross-section filled with color-coded THHN copper wires beside a digital caliper and wire stripper',
    inputs: ['Conduit type & trade size', 'Wire gauge & insulation class', 'Ambient temp & conductor count'],
    outputs: ['40% fill limit check', 'Adjusted ampacity rating', 'Recommended next conduit size']
  },
  {
    id: 'tool-03-duct-static',
    num: '03',
    demandRank: 10,
    demandScore: 76,
    demandLabel: 'Steady',
    trade: 'HVAC',
    discipline: 'Calculation',
    title: 'Duct Static Pressure & Airflow Check',
    summary: 'Total external static pressure (TESP), CFM-per-ton verification, and flex sizing.',
    status: 'live',
    priceCents: TOOL_SINGLE_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '0.48 in. w.g.',
    route: null,
    eyebrow: 'HVAC · Calculation · Live Tool',
    iconKind: 'pressure-dial',
    image: '/src/assets/images/duct_static_pressure_1798414557472.jpg',
    imageAlt: 'HVAC handheld digital manometer measuring static pressure probes on a galvanized sheet-metal air duct plenum',
    inputs: ['Supply & return static readings', 'Blower tonnage target', 'Main trunk dimensions'],
    outputs: ['Total external static pressure', 'CFM/ton pass-warn check', 'Duct velocity adjustment note']
  }
];

export function getToolsSortedByDemand(tools = TOOL_CATALOG) {
  return [...tools].sort((a, b) => b.demandScore - a.demandScore || a.demandRank - b.demandRank);
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Pure CSP-safe inline SVG miniature 3D hardware instrument graphic.
 * No inline styles, no external assets, crisp beveled silhouettes.
 */
export function createToolDeviceGraphic(iconKind) {
  const svg = svgEl('svg', {
    viewBox: '0 0 96 64',
    class: 'tool-device-svg',
    'aria-hidden': 'true'
  });

  // Ground shadow
  svg.appendChild(svgEl('ellipse', { cx: 48, cy: 58, rx: 32, ry: 4.5, fill: 'rgba(16,36,62,0.18)' }));

  switch (iconKind) {
    case 'quote-calc':
    case 'load-meter': {
      // 3D beveled handheld calculator body
      svg.appendChild(svgEl('rect', { x: 24, y: 9, width: 48, height: 47, rx: 6, fill: '#5F6B74' }));
      svg.appendChild(svgEl('rect', { x: 22, y: 6, width: 48, height: 45, rx: 6, fill: '#CFD6DA', stroke: '#7E8A93', 'stroke-width': 1.5 }));
      svg.appendChild(svgEl('rect', { x: 27, y: 11, width: 38, height: 13, rx: 2.5, fill: '#122B36', stroke: '#0A1624', 'stroke-width': 1.2 }));
      svg.appendChild(svgEl('rect', { x: 30, y: 15, width: 22, height: 2.5, rx: 1, fill: '#FFD29D' }));
      svg.appendChild(svgEl('rect', { x: 30, y: 19.5, width: 30, height: 1.8, rx: 0.9, fill: '#8CD1C5' }));
      const keyColors = ['#FBF9F5', '#FBF9F5', '#F97316', '#1B365D', '#FBF9F5', '#FBF9F5'];
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 3; c += 1) {
          const x = 27 + c * 13;
          const y = 29 + r * 10;
          svg.appendChild(svgEl('rect', { x, y: y + 1.5, width: 10, height: 6.5, rx: 1.5, fill: '#6E7A83' }));
          svg.appendChild(svgEl('rect', { x, y, width: 10, height: 6.5, rx: 1.5, fill: keyColors[r * 3 + c] }));
        }
      }
      break;
    }
    case 'pressure-dial':
    case 'gas-dial': {
      // 3D brass/steel manifold pressure gauge
      svg.appendChild(svgEl('rect', { x: 43, y: 42, width: 10, height: 13, rx: 1.5, fill: '#6E7A83' }));
      svg.appendChild(svgEl('circle', { cx: 48, cy: 29, r: 22, fill: '#5F6B74' }));
      svg.appendChild(svgEl('circle', { cx: 47, cy: 26, r: 21, fill: '#DCE1E4', stroke: '#7E8A93', 'stroke-width': 1.5 }));
      svg.appendChild(svgEl('circle', { cx: 47, cy: 26, r: 16, fill: '#122B36' }));
      svg.appendChild(svgEl('path', { d: 'M34 31 A14 14 0 0 1 60 31', fill: 'none', stroke: '#8CD1C5', 'stroke-width': 2 }));
      svg.appendChild(svgEl('path', { d: 'M47 26 L56 17', stroke: '#F97316', 'stroke-width': 2.6, 'stroke-linecap': 'round' }));
      svg.appendChild(svgEl('circle', { cx: 47, cy: 26, r: 3, fill: '#FFD29D' }));
      break;
    }
    case 'panel-meter': {
      // 3D breaker panel & digital clamp readout
      svg.appendChild(svgEl('rect', { x: 24, y: 8, width: 50, height: 48, rx: 4, fill: '#5F6B74' }));
      svg.appendChild(svgEl('rect', { x: 21, y: 5, width: 50, height: 47, rx: 4, fill: '#C5CED3', stroke: '#7E8A93', 'stroke-width': 1.5 }));
      svg.appendChild(svgEl('rect', { x: 27, y: 11, width: 38, height: 34, rx: 2, fill: '#1B365D' }));
      for (let i = 0; i < 4; i += 1) {
        svg.appendChild(svgEl('rect', { x: 30, y: 14 + i * 7, width: 14, height: 4.5, rx: 1, fill: i === 1 ? '#F97316' : '#DCEFEB' }));
        svg.appendChild(svgEl('rect', { x: 48, y: 14 + i * 7, width: 14, height: 4.5, rx: 1, fill: '#DCEFEB' }));
      }
      break;
    }
    case 'conduit-ring': {
      // 3D beveled conduit cross-section with conductors
      svg.appendChild(svgEl('circle', { cx: 50, cy: 31, r: 22, fill: '#5F6B74' }));
      svg.appendChild(svgEl('circle', { cx: 47, cy: 28, r: 21, fill: '#CFD6DA', stroke: '#7E8A93', 'stroke-width': 1.5 }));
      svg.appendChild(svgEl('circle', { cx: 47, cy: 28, r: 14.5, fill: '#122B36' }));
      svg.appendChild(svgEl('circle', { cx: 41, cy: 24, r: 4.5, fill: '#F97316' }));
      svg.appendChild(svgEl('circle', { cx: 53, cy: 24, r: 4.5, fill: '#4A7C59' }));
      svg.appendChild(svgEl('circle', { cx: 47, cy: 34, r: 4.5, fill: '#FFD29D' }));
      break;
    }
    case 'ev-charger': {
      // 3D wallbox EV charger unit
      svg.appendChild(svgEl('rect', { x: 30, y: 8, width: 40, height: 48, rx: 7, fill: '#5F6B74' }));
      svg.appendChild(svgEl('rect', { x: 27, y: 5, width: 40, height: 46, rx: 7, fill: '#E6EAEC', stroke: '#7E8A93', 'stroke-width': 1.5 }));
      svg.appendChild(svgEl('rect', { x: 33, y: 12, width: 28, height: 14, rx: 2.5, fill: '#122B36' }));
      svg.appendChild(svgEl('path', { d: 'M48 14 L42 20 L47 20 L45 25 L52 18.5 L47 18.5 Z', fill: '#FFD29D' }));
      svg.appendChild(svgEl('rect', { x: 34, y: 31, width: 26, height: 4, rx: 2, fill: '#4A7C59' }));
      svg.appendChild(svgEl('path', { d: 'M67 24 Q76 24 76 36 Q76 46 67 46', fill: 'none', stroke: '#1B365D', 'stroke-width': 3.5, 'stroke-linecap': 'round' }));
      break;
    }
    case 'pipe-manifold': {
      // 3D copper/PEX manifold block
      svg.appendChild(svgEl('rect', { x: 18, y: 20, width: 62, height: 14, rx: 3, fill: '#5F6B74' }));
      svg.appendChild(svgEl('rect', { x: 16, y: 17, width: 62, height: 14, rx: 3, fill: '#D08B5B', stroke: '#8C522E', 'stroke-width': 1.5 }));
      [27, 42, 57, 70].forEach((x, idx) => {
        svg.appendChild(svgEl('rect', { x: x - 3, y: 31, width: 6, height: 19, rx: 1.5, fill: idx % 2 === 0 ? '#2C6E73' : '#C2410C' }));
        svg.appendChild(svgEl('rect', { x: x - 5, y: 13, width: 10, height: 5, rx: 1.5, fill: idx % 2 === 0 ? '#1B365D' : '#F97316' }));
      });
      break;
    }
    case 'route-board': {
      // 3D shop clipboard / route board
      svg.appendChild(svgEl('rect', { x: 24, y: 10, width: 50, height: 46, rx: 4, fill: '#7E6546' }));
      svg.appendChild(svgEl('rect', { x: 22, y: 7, width: 50, height: 45, rx: 4, fill: '#C9A97E', stroke: '#8C704D', 'stroke-width': 1.5 }));
      svg.appendChild(svgEl('rect', { x: 27, y: 13, width: 40, height: 34, rx: 2, fill: '#FBF9F5' }));
      svg.appendChild(svgEl('rect', { x: 38, y: 4, width: 18, height: 7, rx: 2, fill: '#6E7A83', stroke: '#42566B', 'stroke-width': 1 }));
      svg.appendChild(svgEl('path', { d: 'M32 39 L42 29 L52 33 L62 20', fill: 'none', stroke: '#2C6E73', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      svg.appendChild(svgEl('circle', { cx: 32, cy: 39, r: 2.8, fill: '#1B365D' }));
      svg.appendChild(svgEl('circle', { cx: 62, cy: 20, r: 2.8, fill: '#F97316' }));
      break;
    }
    default: {
      // 3D stacked parts bin drawer
      svg.appendChild(svgEl('path', { d: 'M20 26 L30 14 L74 14 L78 26 L78 52 L20 52 Z', fill: '#5F6B74' }));
      svg.appendChild(svgEl('path', { d: 'M18 24 L28 12 L72 12 L76 24 L76 49 L18 49 Z', fill: '#2C6E73', stroke: '#10243E', 'stroke-width': 1.5 }));
      svg.appendChild(svgEl('rect', { x: 25, y: 29, width: 44, height: 14, rx: 2, fill: '#FBF9F5', stroke: '#10243E', 'stroke-width': 1 }));
      svg.appendChild(svgEl('rect', { x: 30, y: 33, width: 22, height: 3, rx: 1, fill: '#1B365D' }));
      svg.appendChild(svgEl('rect', { x: 30, y: 38, width: 14, height: 2.5, rx: 1, fill: '#F97316' }));
      break;
    }
  }

  return svg;
}
