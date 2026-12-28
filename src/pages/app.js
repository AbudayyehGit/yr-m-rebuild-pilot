import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  AUDIT_ITEM,
  divRoundHalfUp,
  calculateQuote,
  applyAuditCreditOutsideQuote,
  createEmptyBag,
  addItemToBag,
  removeItemFromBag
} from '../core/core-engine.js';
import {
  TOOL_SINGLE_PRICE_CENTS,
  TOOL_SHOP_PRICE_CENTS
} from '../data/catalog-data.js';
import {
  loadBagState,
  openBagDrawer,
  closeBagDrawer,
  renderBagDrawer as renderBagDrawerUI
} from '../modules/bag-ui.js';
import { savePortalContext } from '../modules/auth-gate.js';
import {
  fmtUSDDollars,
  setNodeText,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindBagDrawerShell
} from '../modules/dom-helpers.js';

const fmtUSD = fmtUSDDollars;

const TAX_BPS = DEFAULT_TAX_BPS;
const AUDIT_PRICE_CENTS = DEFAULT_AUDIT_PRICE_CENTS;
const SHOP_BUILD_PRICE_CENTS = TOOL_SHOP_PRICE_CENTS;
const DEFAULT_TOOLBOX_PRICE_CENTS = TOOL_SINGLE_PRICE_CENTS;

const routeConfigs = {
  '/': {
    title: 'YouRadius.com — Deterministic Trade Quote Tools',
    routeTag: 'Los Angeles Trade Quote Builder',
    headline: 'Turn shop spreadsheets into field quote tools.',
    subhead: 'Exact calc browser tools for 3–10 truck LA HVAC, electrical, and plumbing shops—9.50% CDTFA Reg 1521 parts-only tax, $0 labor tax, and unlimited tech seats.',
    defaultTrade: 'HVAC',
    defaultFilter: 'all',
    pdpEyebrow: 'Product Details · LA HVAC · CDTFA Reg 1521',
    pdpTitle: 'LA HVAC Quote Calculator',
    pdpDesc: 'DIY Custom Quote Builder for tonnage sizing, Good/Better/Best options, permit fees, and LA district parts-only tax.',
    pdpPriceCents: DEFAULT_TOOLBOX_PRICE_CENTS,
    pdpTurnaround: '5 bus. days',
    pdpSample: '$2,706.81',
    fieldPlates: [
      { src: '/assets/aistudio/fleet-hero_3a6dc279.jpg', alt: 'Eight white service vans parked outside a Los Angeles contractor shop', tag: 'LA FLEET', caption: '3–10 truck shops · unlimited seats' },
      { src: '/assets/aistudio/materials-tools_826a8d1b.jpg', alt: 'Graph-paper clipboard, brass ball valve, copper elbows, clamp meter, and tape measure on a wooden shop bench', tag: 'TAKEOFF', caption: 'Reg 1521 parts-only desk' },
      { src: '/assets/aistudio/foreman-tablet_cbe6d0f4.jpg', alt: 'Trade foreman entering a field quote on a rugged tablet beside an open service van', tag: 'FIELD', caption: 'Browser quotes · no app install', posTop: true }
    ]
  },
  '/la': {
    title: 'Los Angeles Trade Quote Tools — YouRadius.com',
    routeTag: 'Greater LA Hub · CDTFA Reg 1521 · 9.50% District Tax',
    headline: 'Los Angeles trade quote tools built from your exact sheet.',
    subhead: 'Exact calc browser tools for 3–10 truck LA HVAC, electrical, and plumbing shops—9.50% CDTFA Reg 1521 parts-only tax, $0 labor tax, and unlimited tech seats.',
    defaultTrade: 'HVAC',
    defaultFilter: 'all',
    pdpEyebrow: 'Product Details · Los Angeles County Tax Rules',
    pdpTitle: 'LA Multi-Trade Quote Engine',
    pdpDesc: 'Locks in LA County 9.50% parts-only tax, $0 installation labor tax, and your exact markup tiers across every truck.',
    pdpPriceCents: DEFAULT_TOOLBOX_PRICE_CENTS,
    pdpTurnaround: '5 bus. days',
    pdpSample: '$2,706.81',
    fieldPlates: [
      { src: '/assets/aistudio/fleet-hero_3a6dc279.jpg', alt: 'Eight white service vans parked outside a Los Angeles contractor shop', tag: 'LA FLEET', caption: 'Los Angeles County · 9.50% tax' },
      { src: '/assets/aistudio/materials-tools_826a8d1b.jpg', alt: 'Graph-paper clipboard, brass ball valve, copper elbows, clamp meter, and tape measure on a wooden shop bench', tag: 'TAKEOFF', caption: 'Exact parts vs. labor split' },
      { src: '/assets/aistudio/foreman-tablet_cbe6d0f4.jpg', alt: 'Trade foreman entering a field quote on a rugged tablet beside an open service van', tag: 'DISPATCH', caption: 'Ready on every truck tablet', posTop: true }
    ]
  },
  '/hvac': {
    title: 'LA HVAC Quote Calculator — YouRadius.com',
    routeTag: 'LA HVAC Route · Heat Pump & Changeout Math',
    headline: 'Turn HVAC pricing sheets into fast field quote tools.',
    subhead: 'Exact calc browser tools for 3–10 truck LA HVAC, electrical, and plumbing shops—9.50% CDTFA Reg 1521 parts-only tax, $0 labor tax, and unlimited tech seats.',
    defaultTrade: 'HVAC',
    defaultFilter: 'hvac',
    pdpEyebrow: 'Product Details · LA HVAC · CDTFA Reg 1521',
    pdpTitle: 'LA HVAC Quote Calculator',
    pdpDesc: 'DIY Custom Quote Builder for tonnage sizing, Good/Better/Best options, permit fees, and LA district parts-only tax.',
    pdpPriceCents: DEFAULT_TOOLBOX_PRICE_CENTS,
    pdpTurnaround: '5 bus. days',
    pdpSample: '$2,706.81',
    fieldPlates: [
      { src: '/assets/aistudio/hvac-unit_b3d0996a.jpg', alt: 'Technician servicing a rooftop HVAC unit with manifold gauges overlooking Los Angeles', tag: 'HVAC', caption: 'Rooftop heat pump & RTU quotes' },
      { src: '/assets/aistudio/foreman-tablet_cbe6d0f4.jpg', alt: 'Trade foreman entering a field quote on a rugged tablet beside an open service van', tag: 'FIELD', caption: 'Good / Better / Best onsite', posTop: true },
      { src: '/assets/aistudio/fleet-hero_3a6dc279.jpg', alt: 'Eight white service vans parked outside a Los Angeles contractor shop', tag: 'LA FLEET', caption: 'One pricebook across every van' }
    ]
  },
  '/electrical': {
    title: 'LA Electrical Quote Calculator — YouRadius.com',
    routeTag: 'LA Electrical Route · Panel & EV Charger Math',
    headline: 'Turn electrical bid sheets into exact field quote tools.',
    subhead: 'Exact calc browser tools for 3–10 truck LA HVAC, electrical, and plumbing shops—9.50% CDTFA Reg 1521 parts-only tax, $0 labor tax, and unlimited tech seats.',
    defaultTrade: 'Electrical',
    defaultFilter: 'electrical',
    pdpEyebrow: 'Product Details · LA Electrical · CDTFA Reg 1521',
    pdpTitle: 'LA Electrical Quote Calculator',
    pdpDesc: 'Deterministic panel upgrade, subpanel, and EV circuit estimator with LA parts-only tax and protected labor margins.',
    pdpPriceCents: DEFAULT_TOOLBOX_PRICE_CENTS,
    pdpTurnaround: '5 bus. days',
    pdpSample: '$3,792.40',
    fieldPlates: [
      { src: '/assets/aistudio/electrical-panel_be12eb7e.jpg', alt: 'Open 200A main electrical breaker panel with digital clamp meter in a shop', tag: '200A', caption: 'Service upgrade & load math' },
      { src: '/assets/aistudio/materials-tools_826a8d1b.jpg', alt: 'Graph-paper clipboard, brass ball valve, copper elbows, clamp meter, and tape measure on a wooden shop bench', tag: 'SPEC', caption: 'Clamp meter & parts takeoff' },
      { src: '/assets/aistudio/fleet-hero_3a6dc279.jpg', alt: 'Eight white service vans parked outside a Los Angeles contractor shop', tag: 'LA FLEET', caption: 'Consistent bids across crews' }
    ]
  },
  '/plumbing': {
    title: 'LA Plumbing Quote Calculator — YouRadius.com',
    routeTag: 'LA Plumbing Route · Repipe & Water Heater Math',
    headline: 'Turn plumbing rate sheets into exact field quote tools.',
    subhead: 'Exact calc browser tools for 3–10 truck LA HVAC, electrical, and plumbing shops—9.50% CDTFA Reg 1521 parts-only tax, $0 labor tax, and unlimited tech seats.',
    defaultTrade: 'Plumbing',
    defaultFilter: 'plumbing',
    pdpEyebrow: 'Product Details · LA Plumbing · CDTFA Reg 1521',
    pdpTitle: 'LA Plumbing Quote Calculator',
    pdpDesc: 'Exact fixture-count repipe and tankless water heater quote builder with Reg 1521 parts-only tax and Good/Better/Best tiers.',
    pdpPriceCents: DEFAULT_TOOLBOX_PRICE_CENTS,
    pdpTurnaround: '5 bus. days',
    pdpSample: '$3,897.31',
    fieldPlates: [
      { src: '/assets/aistudio/plumbing-copper_38da8156.jpg', alt: 'Tankless water heater with copper manifold piping and pipe wrench on wood workbench', tag: 'REPIPE', caption: 'Copper manifold & tankless math' },
      { src: '/assets/aistudio/materials-tools_826a8d1b.jpg', alt: 'Graph-paper clipboard, brass ball valve, copper elbows, clamp meter, and tape measure on a wooden shop bench', tag: 'PARTS', caption: 'Valves, fittings & 9.50% tax' },
      { src: '/assets/aistudio/foreman-tablet_cbe6d0f4.jpg', alt: 'Trade foreman entering a field quote on a rugged tablet beside an open service van', tag: 'FIELD', caption: 'Approve repipe bids curbside', posTop: true }
    ]
  }
};

const CANONICAL_NAV = [
  { label: 'Home', href: '/' },
  { label: 'Catalog', href: '/catalog' },
  { label: 'LA', href: '/la' },
  { label: 'HVAC', href: '/hvac' },
  { label: 'Electrical', href: '/electrical' },
  { label: 'Plumbing', href: '/plumbing' }
];

const CATALOG_ITEMS = [
  {
    id: 'cat-hvac',
    category: 'hvac',
    trade: 'HVAC',
    route: '/hvac',
    title: 'LA HVAC Quote Calculator',
    meta: 'Tonnage sizing · G/B/B tiers · Reg 1521',
    priceCents: DEFAULT_TOOLBOX_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '$2,706.81',
    eyebrow: 'Product Details · LA HVAC · CDTFA Reg 1521',
    desc: 'DIY Custom Quote Builder for tonnage sizing, Good/Better/Best options, permit fees, and LA district parts-only tax.',
    image: '/assets/aistudio/hvac-unit_b3d0996a.jpg',
    imageAlt: 'Rooftop HVAC unit with manifold gauges overlooking Los Angeles'
  },
  {
    id: 'cat-elec',
    category: 'electrical',
    trade: 'Electrical',
    route: '/electrical',
    title: 'LA Electrical Quote Calculator',
    meta: '200A panel · EV circuits · Reg 1521',
    priceCents: DEFAULT_TOOLBOX_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '$3,792.40',
    eyebrow: 'Product Details · LA Electrical · CDTFA Reg 1521',
    desc: 'Deterministic panel upgrade, subpanel, and EV circuit estimator with LA parts-only tax and protected labor margins.',
    image: '/assets/aistudio/electrical-panel_be12eb7e.jpg',
    imageAlt: 'Open 200A electrical panel with digital clamp meter'
  },
  {
    id: 'cat-plumb',
    category: 'plumbing',
    trade: 'Plumbing',
    route: '/plumbing',
    title: 'LA Plumbing Quote Calculator',
    meta: 'PEX repipe · Tankless · Reg 1521',
    priceCents: DEFAULT_TOOLBOX_PRICE_CENTS,
    turnaround: '5 bus. days',
    sample: '$3,897.31',
    eyebrow: 'Product Details · LA Plumbing · CDTFA Reg 1521',
    desc: 'Exact fixture-count repipe and tankless water heater quote builder with Reg 1521 parts-only tax and Good/Better/Best tiers.',
    image: '/assets/aistudio/plumbing-copper_38da8156.jpg',
    imageAlt: 'Tankless water heater with copper manifold piping and wrench'
  },
  {
    id: 'cat-shop',
    category: 'packages',
    trade: null,
    route: null,
    title: 'Multi-Trade Shop Build',
    meta: 'Custom suite · Unlimited tech seats',
    priceCents: SHOP_BUILD_PRICE_CENTS,
    turnaround: '10 bus. days',
    sample: '$1,195.00',
    eyebrow: 'Product Details · Complete Shop Build Package',
    desc: 'Full custom quote suite tailored for 3–10 truck Los Angeles shops with $39 30-day audit credit applied automatically.',
    image: '/assets/aistudio/fleet-hero_3a6dc279.jpg',
    imageAlt: 'Eight white trade service vans lined up outside a Los Angeles shop'
  }
];

const tradeBases = {
  HVAC: { id: 'hvac-std', trade: 'hvac', label: 'HVAC Equipment & Labor', parts: 1480, labor: 1086.21 },
  Electrical: { id: 'elec-std', trade: 'electrical', label: 'Electrical Panel & Circuit Labor', parts: 1920, labor: 1690.0 },
  Plumbing: { id: 'plumb-std', trade: 'plumbing', label: 'Plumbing Repipe & Heater Labor', parts: 1640, labor: 2101.51 }
};

let activeTrade = 'HVAC';
let activeMult = 1.0;
let activeFilter = 'all';
let activePdpItem = CATALOG_ITEMS[0];
let bagState = loadBagState();
const EMPTY_BAG_LABEL = 'No items in bag yet';
let currentPackage = { name: EMPTY_BAG_LABEL, priceCents: 0 };
let checkoutTouched = false;

function parseDollarsToCents(raw) {
  const text = String(raw ?? '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    const num = Number(text);
    if (!Number.isFinite(num) || num < 0) return NaN;
    return Math.round((num + Number.EPSILON) * 100);
  }
  const [whole, frac = ''] = text.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

function buildQuoteState(tradeKey, partsCents, laborCents) {
  const meta = tradeBases[tradeKey] || tradeBases.HVAC;
  return {
    schema: SCHEMA_VERSION,
    aiEnabled: AI_ENABLED,
    currency: 'USD',
    taxBps: TAX_BPS,
    rateCards: [
      {
        id: meta.id,
        trade: meta.trade,
        label: meta.label,
        laborRateCentsPerHour: laborCents,
        dispatchFeeCents: 0
      }
    ],
    lineItems: [
      {
        id: 'li-preview',
        rateCardId: meta.id,
        laborMinutes: 60,
        materialsCents: partsCents
      }
    ]
  };
}

let lastValidQuoteState = (() => {
  const initBase = tradeBases.HVAC;
  const initState = buildQuoteState(
    'HVAC',
    parseDollarsToCents(initBase.parts.toFixed(2)),
    parseDollarsToCents(initBase.labor.toFixed(2))
  );
  const initResult = calculateQuote(initState, null);
  return initResult.ok ? initResult.state : null;
})();

function normalizeRoutePath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath.length === 0) return '/';
  const cleaned = rawPath.split('?')[0].split('#')[0];
  const trimmed = cleaned.replace(/\/+$/, '');
  return trimmed.length === 0 ? '/' : trimmed;
}

function createHomeIconSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const paths = [
    'M3 10.5 12 3l9 7.5',
    'M5.5 9.5V20h13V9.5',
    'M9.5 20v-5.5h5V20',
  ];
  paths.forEach((d) => {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  });
  return svg;
}

function syncCanonicalNav(activePath) {
  const nav = document.getElementById('yrActionBar');
  if (!nav) return;
  const list = nav.querySelector('.yr-nav-list');
  if (!list) return;
  const normalizedActive = normalizeRoutePath(activePath);
  const items = CANONICAL_NAV.map((entry) => {
    const li = document.createElement('li');
    const isHome = normalizeRoutePath(entry.href) === '/';
    if (!isHome) {
      li.className = 'yr-nav-secondary';
    }
    const a = document.createElement('a');
    a.setAttribute('href', entry.href);
    if (isHome) {
      a.className = 'yr-home-link';
      a.setAttribute('aria-label', entry.label);
      a.appendChild(createHomeIconSvg());
    } else {
      a.textContent = entry.label;
    }
    if (normalizeRoutePath(entry.href) === normalizedActive) {
      a.setAttribute('aria-current', 'page');
    }
    a.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      if (!routeConfigs[normalizeRoutePath(entry.href)]) return;
      event.preventDefault();
      applyRoutePreset(entry.href, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    li.appendChild(a);
    return li;
  });
  list.replaceChildren(...items);
  document.querySelectorAll('#yrMobileMenu a').forEach((link) => {
    const href = link.getAttribute('href') || '/';
    if (normalizeRoutePath(href) === normalizedActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function highlightElement(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('is-highlighted');
  void el.offsetWidth;
  el.classList.add('is-highlighted');
  window.setTimeout(() => el.classList.remove('is-highlighted'), 900);
}

function scrollToSection(id, pulse = false) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (pulse) highlightElement(id);
}

function openCommercePanel(focusTarget = 'sec-pdp') {
  const panel = document.getElementById('sec-pdp');
  if (panel) panel.hidden = false;
  if (focusTarget === 'checkoutName') {
    scrollToSection('sec-bag', true);
    const nameEl = document.getElementById('checkoutName');
    if (nameEl) {
      window.setTimeout(() => nameEl.focus({ preventScroll: true }), 180);
    }
  } else {
    scrollToSection(focusTarget, true);
  }
}

function closeCommercePanel() {
  const panel = document.getElementById('sec-pdp');
  if (panel) panel.hidden = true;
}

function setPortalPreviewOpen(open) {
  const body = document.getElementById('portalPreviewBody');
  const toggleBtn = document.getElementById('togglePortalPreviewBtn');
  if (body) body.hidden = !open;
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggleBtn.textContent = open ? 'Hide Sample Quotes' : 'Show Sample Quotes';
  }
}

function setPdpFromItem(item) {
  activePdpItem = item;
  setNodeText('pdpEyebrow', item.eyebrow);
  setNodeText('pdpTitle', item.title);
  setNodeText('pdpDesc', item.desc);
  setNodeText('pdpPrice', fmtUSD(item.priceCents / 100));
  setNodeText('pdpTurnaround', item.turnaround);
  setNodeText('pdpSample', item.sample);
  renderCatalogGrid();
}

function renderFieldPlates(plates) {
  const host = document.getElementById('fieldPhotoStrip');
  if (!host || !Array.isArray(plates)) return;
  const figures = plates.map((p) => {
    const fig = document.createElement('figure');
    fig.className = 'field-plate';
    const frame = document.createElement('div');
    frame.className = 'field-plate-frame';
    const img = document.createElement('img');
    img.src = p.src;
    img.alt = p.alt;
    img.className = p.posTop ? 'field-plate-img pos-top' : 'field-plate-img';
    img.loading = 'lazy';
    img.decoding = 'async';
    frame.appendChild(img);
    const cap = document.createElement('figcaption');
    cap.className = 'field-plate-cap';
    const capText = document.createElement('span');
    capText.textContent = p.caption;
    const tag = document.createElement('span');
    tag.className = 'field-plate-tag';
    tag.textContent = p.tag;
    cap.append(capText, tag);
    fig.append(frame, cap);
    return fig;
  });
  host.replaceChildren(...figures);
}

function renderCatalogGrid() {
  const grid = document.getElementById('catalogGrid');
  if (!grid) return;
  let visibleCount = 0;
  const nodes = CATALOG_ITEMS.map((item) => {
    const visible = activeFilter === 'all' || item.category === activeFilter;
    if (visible) visibleCount += 1;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'catalog-item';
    if (!visible) btn.classList.add('is-hidden');
    if (activePdpItem && activePdpItem.id === item.id) btn.classList.add('is-selected');

    if (item.image) {
      const thumb = document.createElement('div');
      thumb.className = 'catalog-item-thumb';
      const img = document.createElement('img');
      img.src = item.image;
      img.alt = item.imageAlt || item.title;
      img.loading = 'lazy';
      img.decoding = 'async';
      thumb.appendChild(img);
      btn.appendChild(thumb);
    }

    const body = document.createElement('div');
    body.className = 'catalog-item-body';

    const title = document.createElement('div');
    title.className = 'catalog-item-title';
    title.textContent = item.title;

    const meta = document.createElement('div');
    meta.className = 'catalog-item-meta';
    meta.textContent = item.meta;

    body.append(title, meta);

    const price = document.createElement('div');
    price.className = 'catalog-item-price';
    price.textContent = fmtUSD(item.priceCents / 100);

    btn.append(body, price);
    btn.addEventListener('click', () => {
      setPdpFromItem(item);
      if (item.trade) {
        const segBtn = document.querySelector(`.seg-btn[data-trade="${item.trade}"]`);
        if (segBtn) setTrade(segBtn, item.trade, false);
        const tradeSelect = document.getElementById('tradeSelect');
        if (tradeSelect) tradeSelect.value = item.trade;
      }
      openCommercePanel('sec-pdp');
    });
    return btn;
  });
  grid.replaceChildren(...nodes);
  const labelText = activeFilter === 'all'
    ? `Showing ${visibleCount} Featured Tools`
    : activeFilter === 'packages'
      ? `Showing ${visibleCount} Featured Package`
      : `Showing ${visibleCount} Featured Tool${visibleCount === 1 ? '' : 's'}`;
  setNodeText('resultCountLabel', labelText);
}

function setFilterState(filterKey) {
  activeFilter = filterKey;
  const pillIds = {
    all: 'filterAll',
    hvac: 'filterHvac',
    electrical: 'filterElec',
    plumbing: 'filterPlumb',
    packages: 'filterPkg'
  };
  Object.values(pillIds).forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });
  const activeEl = document.getElementById(pillIds[filterKey] || 'filterAll');
  if (activeEl) activeEl.classList.add('active');
  renderCatalogGrid();
}

function applyRoutePreset(routePath, pushUrl = false) {
  const normalizedRoute = normalizeRoutePath(routePath);
  const cfg = routeConfigs[normalizedRoute] || routeConfigs['/'];
  document.title = cfg.title;
  setNodeText('heroRouteTag', cfg.routeTag);
  setNodeText('heroHeadline', cfg.headline);
  setNodeText('heroSubhead', cfg.subhead);
  setNodeText('pdpEyebrow', cfg.pdpEyebrow);
  setNodeText('pdpTitle', cfg.pdpTitle);
  setNodeText('pdpDesc', cfg.pdpDesc);
  setNodeText('pdpPrice', fmtUSD(cfg.pdpPriceCents / 100));
  setNodeText('pdpTurnaround', cfg.pdpTurnaround);
  setNodeText('pdpSample', cfg.pdpSample);
  activePdpItem = CATALOG_ITEMS.find((i) => i.trade === cfg.defaultTrade) || CATALOG_ITEMS[0];

  syncCanonicalNav(normalizedRoute);
  renderFieldPlates(cfg.fieldPlates || routeConfigs['/'].fieldPlates);
  setFilterState(cfg.defaultFilter);

  const tradeBtn = document.querySelector(`.seg-btn[data-trade="${cfg.defaultTrade}"]`);
  if (tradeBtn) setTrade(tradeBtn, cfg.defaultTrade, false);
  const tradeSelect = document.getElementById('tradeSelect');
  if (tradeSelect && ['HVAC', 'Electrical', 'Plumbing'].includes(cfg.defaultTrade)) {
    tradeSelect.value = cfg.defaultTrade;
  }
  if (pushUrl && window.history && window.location.protocol.startsWith('http')) {
    try {
      window.history.pushState({ route: normalizedRoute }, '', normalizedRoute);
    } catch (_err) {
      // Ignore history restriction in embedded frames
    }
  }
}

function computeCurrentQuoteTotals() {
  const partsInput = document.getElementById('partsInput');
  const laborInput = document.getElementById('laborInput');
  const partsCents = parseDollarsToCents(partsInput ? partsInput.value : '');
  const laborCents = parseDollarsToCents(laborInput ? laborInput.value : '');
  const candidate = buildQuoteState(activeTrade, partsCents, laborCents);
  const result = calculateQuote(candidate, lastValidQuoteState);
  if (result.ok && result.state) {
    lastValidQuoteState = result.state;
  }
  return result.totals;
}

function recalcQuote() {
  const totals = computeCurrentQuoteTotals();
  if (!totals) return;
  const estCostCents = divRoundHalfUp(totals.materialsCents * 62, 100)
    + divRoundHalfUp(totals.laborCents * 54, 100);
  const marginPct = totals.subtotalCents > 0
    ? (divRoundHalfUp((totals.subtotalCents - estCostCents) * 1000, totals.subtotalCents) / 10).toFixed(1)
    : '0.0';
  setNodeText('taxOut', fmtUSD(totals.taxCents / 100));
  setNodeText('totalOut', fmtUSD(totals.totalCents / 100));
  setNodeText('marginOut', `${marginPct}% Margin · Healthy`);
}

function setTrade(btn, trade, syncSelect = true) {
  activeTrade = trade;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  }
  if (syncSelect) {
    const tradeSelect = document.getElementById('tradeSelect');
    if (tradeSelect) tradeSelect.value = trade;
  }
  applyPresetValues();
}

function setTier(tier) {
  activeMult = tier === 'pro' ? 1.25 : tier === 'prem' ? 1.55 : 1.0;
  ['tierStd', 'tierPro', 'tierPrem'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('tier-active');
  });
  const target = document.getElementById(tier === 'pro' ? 'tierPro' : tier === 'prem' ? 'tierPrem' : 'tierStd');
  if (target) target.classList.add('tier-active');
  applyPresetValues();
}

function applyPresetValues() {
  const base = tradeBases[activeTrade] || tradeBases.HVAC;
  const partsInput = document.getElementById('partsInput');
  const laborInput = document.getElementById('laborInput');
  if (partsInput) partsInput.value = (base.parts * activeMult).toFixed(2);
  if (laborInput) laborInput.value = (base.labor * (1 + (activeMult - 1) * 0.4)).toFixed(2);
  recalcQuote();
}

function openPdfModal() {
  const totals = computeCurrentQuoteTotals();
  if (!totals) return;
  const tierLabel = activeMult === 1.25 ? 'Better' : activeMult === 1.55 ? 'Best' : 'Good';
  setNodeText('pdfTitle', `LA ${activeTrade} Proposal — ${tierLabel}`);
  setNodeText('pdfParts', fmtUSD(totals.materialsCents / 100));
  setNodeText('pdfLabor', fmtUSD(totals.laborCents / 100));
  setNodeText('pdfTax', fmtUSD(totals.taxCents / 100));
  setNodeText('pdfTotal', fmtUSD(totals.totalCents / 100));
  const modal = document.getElementById('pdfModal');
  if (modal) modal.classList.add('open');
}

function closePdfModal() {
  const modal = document.getElementById('pdfModal');
  if (modal) modal.classList.remove('open');
}

function downloadQuoteSummary() {
  const totals = computeCurrentQuoteTotals();
  if (!totals) return;
  const tierLabel = activeMult === 1.25 ? 'Better' : activeMult === 1.55 ? 'Best' : 'Good';
  const lines = [
    'YouRadius.com — Shop Estimate & Tax Worksheet',
    'FORM: YR-INV-1521 | RATE: 9.50% LA PARTS | LABOR TAX: $0.00',
    '------------------------------------------------------------',
    `Proposal: LA ${activeTrade} Proposal — ${tierLabel}`,
    `Parts & Equipment (Taxable): ${fmtUSD(totals.materialsCents / 100)}`,
    `Installation Labor ($0 Tax): ${fmtUSD(totals.laborCents / 100)}`,
    `LA District Parts Tax (9.50%): ${fmtUSD(totals.taxCents / 100)}`,
    `Total Customer Quote: ${fmtUSD(totals.totalCents / 100)}`,
    '------------------------------------------------------------',
    'Estimate worksheet only — confirm CDTFA Reg 1521 fixture vs.',
    'materials classification with your CPA.',
    'Built by YouRadius.com · Joe, Solutions & QA Developer'
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `YouRadius-${activeTrade.toLowerCase()}-${tierLabel.toLowerCase()}-quote.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderBagDrawer() {
  renderBagDrawerUI(bagState, {
    emptyMessage: 'Your bag is empty. Add the $39 72-hour Sheet & Quote Audit or a trade tool to get started.',
    onRemove: (itemId) => {
      bagState = removeItemFromBag(bagState, itemId);
      renderBagDrawer();
      syncCheckoutFromBag();
    }
  });
}

function syncCheckoutFromBag() {
  if (bagState.items.length === 0) {
    selectPackage(EMPTY_BAG_LABEL, 0, false);
    return;
  }
  const label = bagState.items.length === 1
    ? (bagState.items[0].quantity > 1 ? `${bagState.items[0].name} × ${bagState.items[0].quantity}` : bagState.items[0].name)
    : `${bagState.itemCount} items in bag`;
  selectPackage(label, bagState.subtotalCents, false);
}

function selectPackage(name, priceCentsInput, shouldScroll = false) {
  const priceCents = Number.isSafeInteger(priceCentsInput) && priceCentsInput >= 0
    ? priceCentsInput
    : parseDollarsToCents(priceCentsInput);
  currentPackage = {
    name,
    priceCents: Number.isSafeInteger(priceCents) && priceCents >= 0 ? priceCents : 0
  };
  setNodeText('bagItemName', name);
  updateBagDisplay();
  if (shouldScroll) {
    openCommercePanel('sec-bag');
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateCheckoutForm(showErrors = false) {
  const submitBtn = document.getElementById('checkoutSubmitBtn');
  const statusEl = document.getElementById('checkoutStatus');
  const nameEl = document.getElementById('checkoutName');
  const emailEl = document.getElementById('checkoutEmail');
  const name = nameEl ? nameEl.value.trim() : '';
  const email = emailEl ? emailEl.value.trim() : '';
  const hasItems = bagState.items.length > 0 && currentPackage.priceCents > 0;
  const nameOk = name.length > 0;
  const emailOk = isValidEmail(email);
  const ready = hasItems && nameOk && emailOk;

  if (submitBtn) submitBtn.disabled = !ready;

  if (showErrors || checkoutTouched) {
    if (!hasItems) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Add the $39 audit or a trade tool to your bag before continuing.');
    } else if (!nameOk) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Enter your name to continue.');
    } else if (!emailOk) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Enter a valid delivery email address to continue.');
    } else {
      if (statusEl) statusEl.classList.remove('is-error');
      setNodeText('checkoutStatus', '');
    }
  }
  return { ready, hasItems, nameOk, emailOk, name, email };
}

function updateBagDisplay() {
  const applyCreditEl = document.getElementById('applyCredit');
  const applyCredit = applyCreditEl ? Boolean(applyCreditEl.checked) : false;
  const isEligible = currentPackage.priceCents > AUDIT_PRICE_CENTS && applyCredit;
  const settlement = applyAuditCreditOutsideQuote(currentPackage.priceCents, AUDIT_PRICE_CENTS, isEligible);
  setNodeText('bagSubtotal', fmtUSD(settlement.quoteTotalCents / 100));
  setNodeText('bagCredit', settlement.auditCreditAppliedCents > 0 ? '-' + fmtUSD(settlement.auditCreditAppliedCents / 100) : '$0.00');
  setNodeText('bagTotal', fmtUSD(settlement.netInvoiceCents / 100));
  const ctaLabel = settlement.netInvoiceCents === 0
    ? 'Continue to $39 Audit'
    : (currentPackage.priceCents === AUDIT_PRICE_CENTS && settlement.netInvoiceCents === AUDIT_PRICE_CENTS)
      ? 'Continue to $39 Audit'
      : `Continue to Order — ${fmtUSD(settlement.netInvoiceCents / 100)}`;
  setNodeText('checkoutSubmitBtn', ctaLabel);
  validateCheckoutForm(false);
}

function renderAuditNoteBanner() {
  const host = document.getElementById('auditTermsNote');
  if (!host) return;
  const badge = document.createElement('strong');
  badge.textContent = '$39 · 72-hour turnaround: ';
  const body = document.createElement('span');
  body.textContent = '100% 30-day credit applies only to eligible standalone Calc/LogOps tools or toolboxes (evaluated outside quote math).';
  host.replaceChildren(badge, body);
}

function bindStrictCspListeners() {
  document.querySelectorAll('.seg-btn[data-trade]').forEach((btn) => {
    btn.addEventListener('click', () => setTrade(btn, btn.getAttribute('data-trade'), true));
  });

  document.querySelectorAll('.footer-link').forEach((link) => {
    link.addEventListener('click', (event) => {
      const href = link.getAttribute('href');
      if (!href || !routeConfigs[normalizeRoutePath(href)]) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      applyRoutePreset(href, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.querySelectorAll('#yrMobileMenu a').forEach((link) => {
    link.addEventListener('click', (event) => {
      const href = link.getAttribute('href');
      if (!href || !routeConfigs[normalizeRoutePath(href)]) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      closeMobileMenu();
      applyRoutePreset(href, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  bindMobileMenuToggle();

  document.querySelectorAll('tr[data-quote-trade]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target && event.target.closest('details')) return;
      const trade = row.getAttribute('data-quote-trade');
      const segBtn = document.querySelector(`.seg-btn[data-trade="${trade}"]`);
      if (segBtn) {
        activeMult = 1.0;
        setTier('std');
        setTrade(segBtn, trade, true);
        scrollToSection('sec-hero', false);
      }
    });
  });

  const tradeSelect = document.getElementById('tradeSelect');
  if (tradeSelect) {
    tradeSelect.addEventListener('change', () => {
      const trade = tradeSelect.value;
      savePortalContext({ trade });
      const segBtn = document.querySelector(`.seg-btn[data-trade="${trade}"]`);
      if (segBtn) setTrade(segBtn, trade, false);
      const item = CATALOG_ITEMS.find((i) => i.trade === trade);
      if (item) setPdpFromItem(item);
    });
  }

  const tierStd = document.getElementById('tierStd');
  const tierPro = document.getElementById('tierPro');
  const tierPrem = document.getElementById('tierPrem');
  if (tierStd) tierStd.addEventListener('click', () => setTier('std'));
  if (tierPro) tierPro.addEventListener('click', () => setTier('pro'));
  if (tierPrem) tierPrem.addEventListener('click', () => setTier('prem'));

  const partsInput = document.getElementById('partsInput');
  const laborInput = document.getElementById('laborInput');
  if (partsInput) partsInput.addEventListener('input', recalcQuote);
  if (laborInput) laborInput.addEventListener('input', recalcQuote);

  const pdfModal = document.getElementById('pdfModal');
  if (pdfModal) {
    pdfModal.addEventListener('click', (event) => {
      if (event.target === pdfModal) closePdfModal();
    });
  }
  const closePdfBtn = document.getElementById('closePdfBtn');
  if (closePdfBtn) closePdfBtn.addEventListener('click', closePdfModal);
  const printPdfBtn = document.getElementById('printPdfBtn');
  if (printPdfBtn) printPdfBtn.addEventListener('click', () => window.print());
  const downloadPdfBtn = document.getElementById('downloadPdfBtn');
  if (downloadPdfBtn) downloadPdfBtn.addEventListener('click', downloadQuoteSummary);
  const previewPdfBtn = document.getElementById('previewPdfBtn');
  if (previewPdfBtn) previewPdfBtn.addEventListener('click', openPdfModal);

  const closeCommercePanelBtn = document.getElementById('closeCommercePanelBtn');
  if (closeCommercePanelBtn) closeCommercePanelBtn.addEventListener('click', closeCommercePanel);

  const togglePortalPreviewBtn = document.getElementById('togglePortalPreviewBtn');
  if (togglePortalPreviewBtn) {
    togglePortalPreviewBtn.addEventListener('click', () => {
      const expanded = togglePortalPreviewBtn.getAttribute('aria-expanded') === 'true';
      setPortalPreviewOpen(!expanded);
    });
  }

  document.querySelectorAll('[data-open-checkout]').forEach((el) => {
    el.addEventListener('click', (event) => {
      event.preventDefault();
      openCommercePanel('checkoutName');
    });
  });

  document.querySelectorAll('[data-open-portal-preview]').forEach((el) => {
    el.addEventListener('click', (event) => {
      event.preventDefault();
      setPortalPreviewOpen(true);
      scrollToSection('sec-account', false);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closePdfModal();
      closeBagDrawer();
      closeMobileMenu();
    }
  });

  bindBagDrawerShell({
    onOpen: () => {
      renderBagDrawer();
      openBagDrawer();
    },
    onClose: closeBagDrawer,
    onReset: () => {
      bagState = createEmptyBag();
      renderBagDrawer();
      syncCheckoutFromBag();
    },
    onCheckout: () => {
      syncCheckoutFromBag();
      closeBagDrawer();
      openCommercePanel('checkoutName');
    }
  });

  const applyCredit = document.getElementById('applyCredit');
  if (applyCredit) {
    applyCredit.addEventListener('change', () => {
      savePortalContext({ auditCreditActive: applyCredit.checked });
      updateBagDisplay();
    });
  }

  const checkoutName = document.getElementById('checkoutName');
  const checkoutEmail = document.getElementById('checkoutEmail');
  [checkoutName, checkoutEmail].forEach((inputEl) => {
    if (!inputEl) return;
    inputEl.addEventListener('input', () => {
      checkoutTouched = true;
      validateCheckoutForm(true);
    });
  });

  const checkoutForm = document.querySelector('.checkout-form');
  if (checkoutForm) {
    checkoutForm.addEventListener('submit', (event) => {
      event.preventDefault();
      checkoutTouched = true;
      const check = validateCheckoutForm(true);
      if (!check.ready) {
        if (!check.nameOk && checkoutName) checkoutName.focus();
        else if (!check.emailOk && checkoutEmail) checkoutEmail.focus();
        return;
      }
      const statusEl = document.getElementById('checkoutStatus');
      if (statusEl) statusEl.classList.remove('is-error');
      const selectedTrade = tradeSelect ? tradeSelect.value : activeTrade;
      const creditChecked = Boolean(document.getElementById('applyCredit')?.checked);
      savePortalContext({ trade: selectedTrade, auditCreditActive: creditChecked });
      const totalText = document.getElementById('bagTotal')?.textContent || '$39.00';
      setNodeText(
        'checkoutStatus',
        `Staging preview order saved for ${check.name} (${check.email}) — ${totalText} (${currentPackage.name}). No live charge until Stripe keys are connected.`
      );
    });
  }

  document.querySelectorAll('[data-add-audit]').forEach((el) => {
    el.addEventListener('click', () => {
      bagState = addItemToBag(bagState, AUDIT_ITEM);
      renderBagDrawer();
      syncCheckoutFromBag();
      openCommercePanel('checkoutName');
    });
  });

  const addToBagBtn = document.getElementById('addToBagBtn');
  if (addToBagBtn) {
    addToBagBtn.addEventListener('click', () => {
      const item = activePdpItem || CATALOG_ITEMS[0];
      bagState = addItemToBag(bagState, {
        id: item.id,
        name: item.title,
        priceCents: item.priceCents
      });
      renderBagDrawer();
      syncCheckoutFromBag();
      openCommercePanel('sec-bag');
    });
  }

  const resetBagBtn = document.getElementById('resetBagBtn');
  if (resetBagBtn) {
    resetBagBtn.addEventListener('click', () => {
      bagState = addItemToBag(createEmptyBag(), AUDIT_ITEM);
      renderBagDrawer();
      syncCheckoutFromBag();
      openCommercePanel('checkoutName');
    });
  }

  const filterMap = [
    ['filterAll', 'all', null],
    ['filterHvac', 'hvac', '/hvac'],
    ['filterElec', 'electrical', '/electrical'],
    ['filterPlumb', 'plumbing', '/plumbing'],
    ['filterPkg', 'packages', null]
  ];
  filterMap.forEach(([id, key, route]) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => {
        if (route) {
          applyRoutePreset(route, true);
        } else {
          setFilterState(key);
          if (key === 'packages') {
            setPdpFromItem(CATALOG_ITEMS[3]);
          }
        }
      });
    }
  });

  window.addEventListener('popstate', () => {
    const path = normalizeRoutePath(window.location.pathname);
    applyRoutePreset(routeConfigs[path] ? path : '/', false);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindStrictCspListeners();
  renderAuditNoteBanner();
  const canvas = document.getElementById('yrCanvas');
  const attrRoute = canvas ? canvas.getAttribute('data-initial-route') : null;
  const normalizedPath = normalizeRoutePath(window.location.pathname);
  const initialRoute = routeConfigs[normalizedPath]
    ? normalizedPath
    : (attrRoute && routeConfigs[normalizeRoutePath(attrRoute)] ? normalizeRoutePath(attrRoute) : '/');
  applyRoutePreset(initialRoute, false);
  renderBagDrawer();
  syncCheckoutFromBag();
  if (window.location.hash === '#sec-bag' || window.location.hash === '#sec-pdp') {
    openCommercePanel(window.location.hash === '#sec-bag' ? 'checkoutName' : 'sec-pdp');
  }
});
