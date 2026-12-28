// YouRadius.com — Landing & Trade Hub Route Controller
// AI_ENABLED = false | Live interactive tools live exclusively on /catalog

import {
  DEFAULT_AUDIT_PRICE_CENTS,
  AUDIT_ITEM,
  applyAuditCreditOutsideQuote,
  createEmptyBag,
  addItemToBag,
  removeItemFromBag,
  computeBuildBundleSummary
} from '../core/core-engine.js';
import {
  TOOL_CATALOG,
  TOOL_PACK_3_PRICE_CENTS,
  TOOL_PACK_5_PRICE_CENTS,
  TOOL_FULL_SUITE_PRICE_CENTS
} from '../data/catalog-data.js';
import {
  loadBagState,
  openBagDrawer,
  closeBagDrawer,
  renderBagDrawer as renderBagDrawerUI
} from '../modules/bag-ui.js';
import { savePortalContext } from '../modules/auth-gate.js';
import {
  fmtUSDCents,
  setNodeText,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindBagDrawerShell
} from '../modules/dom-helpers.js';

const routeConfigs = {
  '/': {
    title: 'YouRadius.com — Deterministic Trade Quote Tools',
    routeTag: 'Los Angeles Trade Tool Catalog',
    headline: 'Turn shop spreadsheets into field quote tools.',
    subhead: 'All 16 deterministic browser tools live in one catalog for 3–10 truck LA HVAC, electrical, and plumbing shops—CDTFA Reg 1521 parts-only tax, $0 labor tax, and unlimited tech seats.',
    catalogHref: '/catalog',
    catalogCta: 'Browse All 16 Live Tools',
    hubCardTag: 'Single Interactive Catalog',
    hubCardTitle: 'Try all 16 tools in one place.',
    hubCardBody: 'Every calculator is sealed inside its own retail preview card in the Tool Catalog—click "Try this tool." to run it live, check "Add to build", and unlock pack pricing automatically.',
    defaultTrade: 'HVAC',
    sampleTitle: 'LA HVAC Sample Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621,
    sampleTaxCents: 14060,
    sampleTotalCents: 270681,
    plate: {
      src: '/assets/aistudio/fleet-hero_3a6dc279.jpg',
      alt: 'Eight white service vans parked outside a Los Angeles contractor shop',
      caption: '3–10 truck shops using YouRadius.com browser tools without per-seat fees'
    }
  },
  '/la': {
    title: 'Los Angeles Trade Quote Tools — YouRadius.com',
    routeTag: 'Greater LA Hub · CDTFA Reg 1521 · 9.50% District Tax',
    headline: 'Los Angeles trade tools built from your exact sheet.',
    subhead: 'Locks in LA County 9.50% parts-only tax, $0 installation labor tax, and Custom/LA permit modules across every truck tablet.',
    catalogHref: '/catalog?tier=custom',
    catalogCta: 'Open Custom & LA Modules',
    hubCardTag: 'CA / LA MEP Modules',
    hubCardTitle: 'Test the 6 Custom & LA modules in the catalog.',
    hubCardBody: 'Includes CDTFA Reg 1521 Lump-Sum Split, Permit/Title 24/HERS Tracker, Change Order & T&M Builder, Truck Stock Par-Level Sheet, Field Takeoff Pack, and Sub Bid Matrix.',
    defaultTrade: 'HVAC',
    sampleTitle: 'LA County Reg 1521 Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621,
    sampleTaxCents: 14060,
    sampleTotalCents: 270681,
    plate: {
      src: '/assets/aistudio/materials-tools_826a8d1b.jpg',
      alt: 'Graph-paper clipboard, brass ball valve, copper elbows, clamp meter, and tape measure on a wooden shop bench',
      caption: 'LA County parts vs. labor takeoff desk aligned to Reg 1521'
    }
  },
  '/hvac': {
    title: 'LA HVAC Quote Tools — YouRadius.com',
    routeTag: 'LA HVAC Hub · Heat Pump, Manual J & Static Pressure',
    headline: 'Turn HVAC pricing sheets into fast field tools.',
    subhead: 'Run Manual J load sizing, Duct Static Pressure & CFM checks, Title 24 / HERS tracking, and Good-Better-Best quotes inside the unified Tool Catalog.',
    catalogHref: '/catalog?trade=HVAC',
    catalogCta: 'Open HVAC Tools in Catalog',
    hubCardTag: 'HVAC Trade Shelf',
    hubCardTitle: 'Try every HVAC calculator in the catalog.',
    hubCardBody: 'Standalone HVAC tools run $249–$299 founding each, or bundle any 3 for $695, 5 for $1,095, or all 16 tools for $1,595.',
    defaultTrade: 'HVAC',
    sampleTitle: 'LA HVAC Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621,
    sampleTaxCents: 14060,
    sampleTotalCents: 270681,
    plate: {
      src: '/assets/aistudio/hvac-unit_b3d0996a.jpg',
      alt: 'Technician servicing a rooftop HVAC unit with manifold gauges overlooking Los Angeles',
      caption: 'Rooftop heat pump changeout & Manual J sizing workflow'
    }
  },
  '/electrical': {
    title: 'LA Electrical Quote Tools — YouRadius.com',
    routeTag: 'LA Electrical Hub · Panel Loads & Conduit Fill',
    headline: 'Turn electrical bid sheets into exact field tools.',
    subhead: 'Run NEC-aligned 200A/400A panel load calculations, conduit fill & voltage drop checks, and Title 24 permit tracking inside the unified Tool Catalog.',
    catalogHref: '/catalog?trade=Electrical',
    catalogCta: 'Open Electrical Tools in Catalog',
    hubCardTag: 'Electrical Trade Shelf',
    hubCardTitle: 'Try every Electrical calculator in the catalog.',
    hubCardBody: 'Standalone Electrical tools run $229–$249 founding each, or bundle any 3 for $695, 5 for $1,095, or all 16 tools for $1,595.',
    defaultTrade: 'Electrical',
    sampleTitle: 'LA Electrical Proposal — Good',
    samplePartsCents: 192000,
    sampleLaborCents: 169000,
    sampleTaxCents: 18240,
    sampleTotalCents: 379240,
    plate: {
      src: '/assets/aistudio/electrical-panel_be12eb7e.jpg',
      alt: 'Open 200A main electrical breaker panel with digital clamp meter in a shop',
      caption: '200A main panel upgrade & NEC Chapter 9 conduit fill workflow'
    }
  },
  '/plumbing': {
    title: 'LA Plumbing Quote Tools — YouRadius.com',
    routeTag: 'LA Plumbing Hub · Water Heater, Gas BTU & Repipe',
    headline: 'Turn plumbing rate sheets into exact field tools.',
    subhead: 'Size tankless water heaters, Schedule 40 gas lines, and hydronic pipe velocity/head loss inside the unified Tool Catalog.',
    catalogHref: '/catalog?trade=Plumbing',
    catalogCta: 'Open Plumbing Tools in Catalog',
    hubCardTag: 'Plumbing Trade Shelf',
    hubCardTitle: 'Try every Plumbing calculator in the catalog.',
    hubCardBody: 'Standalone Plumbing tools run $229–$249 founding each, or bundle any 3 for $695, 5 for $1,095, or all 16 tools for $1,595.',
    defaultTrade: 'Plumbing',
    sampleTitle: 'LA Plumbing Proposal — Good',
    samplePartsCents: 164000,
    sampleLaborCents: 210151,
    sampleTaxCents: 15580,
    sampleTotalCents: 389731,
    plate: {
      src: '/assets/aistudio/plumbing-copper_38da8156.jpg',
      alt: 'Tankless water heater with copper manifold piping and pipe wrench on wood workbench',
      caption: 'Tankless gas line BTU sizing & PEX repipe head loss workflow'
    }
  }
};

const FEATURED_TOOL_IDS = [
  'tool-01-pricebook-quoter',
  'tool-02-job-costing-margin',
  'tool-05-manual-j-load',
  'tool-06-panel-load-upgrade'
];

let bagState = loadBagState();
let activeRouteKey = '/';
let checkoutTouched = false;

function normalizeRoutePath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath.length === 0) return '/';
  const cleaned = rawPath.split('?')[0].split('#')[0];
  const trimmed = cleaned.replace(/\/+$/, '');
  return trimmed.length === 0 ? '/' : trimmed;
}

function getActiveConfig() {
  return routeConfigs[activeRouteKey] || routeConfigs['/'];
}

function renderFeaturedDirectoryLinks() {
  const host = document.getElementById('featuredCatalogLinks');
  if (!host) return;
  const featured = FEATURED_TOOL_IDS
    .map((id) => TOOL_CATALOG.find((t) => t.id === id))
    .filter(Boolean);

  const cards = featured.map((tool) => {
    const card = document.createElement('article');
    card.className = 'hub-tool-link-card';

    const fig = document.createElement('figure');
    fig.className = 'pkg-figure';
    const frame = document.createElement('div');
    frame.className = 'pkg-figure-frame';
    const img = document.createElement('img');
    img.src = tool.image;
    img.alt = tool.imageAlt;
    img.className = 'pkg-figure-img';
    img.loading = 'lazy';
    img.decoding = 'async';
    frame.appendChild(img);
    const cap = document.createElement('figcaption');
    cap.className = 'pkg-figure-cap';
    cap.textContent = tool.caption;
    fig.append(frame, cap);

    const body = document.createElement('div');
    body.className = 'hub-tool-link-body';

    const meta = document.createElement('span');
    meta.className = 'pkg-meta-text';
    meta.textContent = `#${tool.rank} · ${tool.tierGroup} · ${fmtUSDCents(tool.foundingPriceCents)}`;

    const title = document.createElement('h3');
    title.className = 'hub-tool-link-title';
    title.textContent = tool.name;

    const cta = document.createElement('a');
    cta.href = `/catalog?tool=${encodeURIComponent(tool.id)}`;
    cta.setAttribute('data-btn', 'nav');
    cta.textContent = 'Open in Catalog';

    body.append(meta, title, cta);
    card.append(fig, body);
    return card;
  });

  host.replaceChildren(...cards);
}

function openSamplePdfModal() {
  const cfg = getActiveConfig();
  setNodeText('pdfTitle', cfg.sampleTitle);
  setNodeText('pdfParts', fmtUSDCents(cfg.samplePartsCents));
  setNodeText('pdfLabor', fmtUSDCents(cfg.sampleLaborCents));
  setNodeText('pdfTax', fmtUSDCents(cfg.sampleTaxCents));
  setNodeText('pdfTotal', fmtUSDCents(cfg.sampleTotalCents));
  const modal = document.getElementById('pdfModal');
  if (modal) modal.classList.add('open');
}

function closePdfModal() {
  const modal = document.getElementById('pdfModal');
  if (modal) modal.classList.remove('open');
}

function downloadSampleSummary() {
  const cfg = getActiveConfig();
  const lines = [
    'YouRadius.com — Sample Estimate & Tax Worksheet',
    'FORM: YR-INV-1521 | RATE: 9.50% LA PARTS | LABOR TAX: $0.00',
    '------------------------------------------------------------',
    `Proposal: ${cfg.sampleTitle}`,
    `Parts & Equipment (Taxable): ${fmtUSDCents(cfg.samplePartsCents)}`,
    `Installation Labor ($0 Tax): ${fmtUSDCents(cfg.sampleLaborCents)}`,
    `LA District Parts Tax (9.50%): ${fmtUSDCents(cfg.sampleTaxCents)}`,
    `Total Customer Quote: ${fmtUSDCents(cfg.sampleTotalCents)}`,
    '------------------------------------------------------------',
    'Static sample worksheet — open /catalog to run all 16 live tools.',
    'Confirm CDTFA Reg 1521 fixture vs. materials treatment with your CPA.',
    'Built by YouRadius.com · Joe, Solutions & QA Developer'
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `YouRadius-sample-${cfg.defaultTrade.toLowerCase()}-quote.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderBagDrawer() {
  renderBagDrawerUI(bagState, {
    emptyMessage: 'Your Build Bag is empty. Add the $49 48-Hour Sheet & Quote Audit or select tools inside the Catalog.',
    onRemove: (itemId) => {
      bagState = removeItemFromBag(bagState, itemId);
      renderBagDrawer();
      updateCheckoutSummary();
    }
  });
}

function openCheckoutPanel(focusName = false) {
  const panel = document.getElementById('sec-bag-panel');
  if (panel) {
    panel.hidden = false;
    panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  if (focusName) {
    const nameEl = document.getElementById('checkoutName');
    if (nameEl) window.setTimeout(() => nameEl.focus({ preventScroll: true }), 120);
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function updateCheckoutSummary(showErrors = false) {
  const bundle = bagState.bundle || computeBuildBundleSummary(bagState.items);
  const applyCreditEl = document.getElementById('applyCredit');
  const applyCredit = Boolean(applyCreditEl && applyCreditEl.checked && bundle.toolCount > 0);
  const settlement = applyAuditCreditOutsideQuote(
    bundle.grandTotalCents,
    DEFAULT_AUDIT_PRICE_CENTS,
    applyCredit
  );

  const label = bagState.items.length === 0
    ? 'No items in bag yet'
    : bundle.toolCount > 0
      ? `${bundle.toolCount} tool${bundle.toolCount === 1 ? '' : 's'} · ${bundle.bundleLabel}${bundle.auditCount > 0 ? ' + Audit' : ''}`
      : `${bundle.auditCount} × 48-Hour Sheet & Quote Audit`;

  setNodeText('bagItemName', label);
  setNodeText('bagSubtotal', fmtUSDCents(settlement.quoteTotalCents));
  setNodeText('bagCredit', settlement.auditCreditAppliedCents > 0 ? `-${fmtUSDCents(settlement.auditCreditAppliedCents)}` : '$0.00');
  setNodeText('bagTotal', fmtUSDCents(settlement.netInvoiceCents));

  const submitBtn = document.getElementById('checkoutSubmitBtn');
  const statusEl = document.getElementById('checkoutStatus');
  const nameEl = document.getElementById('checkoutName');
  const emailEl = document.getElementById('checkoutEmail');
  const name = nameEl ? nameEl.value.trim() : '';
  const email = emailEl ? emailEl.value.trim() : '';
  const hasItems = bagState.items.length > 0 && settlement.quoteTotalCents > 0;
  const nameOk = name.length > 0;
  const emailOk = isValidEmail(email);

  if (submitBtn) {
    submitBtn.disabled = !(hasItems && nameOk && emailOk);
    submitBtn.textContent = hasItems
      ? `Continue to Order — ${fmtUSDCents(settlement.netInvoiceCents)}`
      : 'Continue to $49 Audit';
  }

  if (showErrors || checkoutTouched) {
    if (!hasItems) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Add the $49 audit or select tools in /catalog before continuing.');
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
}

function bindListeners() {
  bindMobileMenuToggle();

  bindBagDrawerShell({
    onOpen: () => {
      renderBagDrawer();
      openBagDrawer();
    },
    onClose: closeBagDrawer,
    onReset: () => {
      bagState = createEmptyBag();
      renderBagDrawer();
      updateCheckoutSummary();
    },
    onCheckout: () => {
      closeBagDrawer();
      updateCheckoutSummary();
      openCheckoutPanel(true);
    }
  });

  document.querySelectorAll('[data-add-audit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      bagState = addItemToBag(bagState, AUDIT_ITEM);
      renderBagDrawer();
      updateCheckoutSummary();
      openCheckoutPanel(true);
    });
  });

  document.querySelectorAll('[data-add-pack]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pack = btn.getAttribute('data-add-pack');
      if (pack === '3') {
        bagState = addItemToBag(bagState, { id: 'pack-3-tool', name: '3-Tool Pack Voucher', priceCents: TOOL_PACK_3_PRICE_CENTS });
      } else if (pack === '5') {
        bagState = addItemToBag(bagState, { id: 'pack-5-tool', name: '5-Tool Pack Voucher', priceCents: TOOL_PACK_5_PRICE_CENTS });
      } else if (pack === '16') {
        bagState = addItemToBag(bagState, { id: 'pack-full-suite', name: 'Full 16-Tool Suite', priceCents: TOOL_FULL_SUITE_PRICE_CENTS });
      }
      renderBagDrawer();
      updateCheckoutSummary();
      openCheckoutPanel(true);
    });
  });

  const closeCheckoutPanelBtn = document.getElementById('closeCheckoutPanelBtn');
  if (closeCheckoutPanelBtn) {
    closeCheckoutPanelBtn.addEventListener('click', () => {
      const panel = document.getElementById('sec-bag-panel');
      if (panel) panel.hidden = true;
    });
  }

  const previewPdfBtn = document.getElementById('previewPdfBtn');
  if (previewPdfBtn) previewPdfBtn.addEventListener('click', openSamplePdfModal);
  const closePdfBtn = document.getElementById('closePdfBtn');
  if (closePdfBtn) closePdfBtn.addEventListener('click', closePdfModal);
  const printPdfBtn = document.getElementById('printPdfBtn');
  if (printPdfBtn) printPdfBtn.addEventListener('click', () => window.print());
  const downloadPdfBtn = document.getElementById('downloadPdfBtn');
  if (downloadPdfBtn) downloadPdfBtn.addEventListener('click', downloadSampleSummary);
  const pdfModal = document.getElementById('pdfModal');
  if (pdfModal) {
    pdfModal.addEventListener('click', (event) => {
      if (event.target === pdfModal) closePdfModal();
    });
  }

  const applyCredit = document.getElementById('applyCredit');
  if (applyCredit) {
    applyCredit.addEventListener('change', () => {
      savePortalContext({ auditCreditActive: applyCredit.checked });
      updateCheckoutSummary();
    });
  }

  const checkoutName = document.getElementById('checkoutName');
  const checkoutEmail = document.getElementById('checkoutEmail');
  [checkoutName, checkoutEmail].forEach((inputEl) => {
    if (!inputEl) return;
    inputEl.addEventListener('input', () => {
      checkoutTouched = true;
      updateCheckoutSummary(true);
    });
  });

  const checkoutForm = document.querySelector('.checkout-form');
  if (checkoutForm) {
    checkoutForm.addEventListener('submit', (event) => {
      event.preventDefault();
      checkoutTouched = true;
      updateCheckoutSummary(true);
      const name = checkoutName ? checkoutName.value.trim() : '';
      const email = checkoutEmail ? checkoutEmail.value.trim() : '';
      if (!bagState.items.length || !name || !isValidEmail(email)) return;
      const totalText = document.getElementById('bagTotal')?.textContent || '$49.00';
      const statusEl = document.getElementById('checkoutStatus');
      if (statusEl) statusEl.classList.remove('is-error');
      setNodeText(
        'checkoutStatus',
        `Staging preview order saved for ${name} (${email}) — ${totalText}. No live charge until Stripe keys are connected.`
      );
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closePdfModal();
      closeBagDrawer();
      closeMobileMenu();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('yrCanvas');
  const attrRoute = canvas ? canvas.getAttribute('data-initial-route') : '/';
  const normalizedPath = normalizeRoutePath(window.location.pathname);
  activeRouteKey = routeConfigs[normalizedPath]
    ? normalizedPath
    : (routeConfigs[normalizeRoutePath(attrRoute)] ? normalizeRoutePath(attrRoute) : '/');

  renderFeaturedDirectoryLinks();
  bindListeners();
  renderBagDrawer();
  updateCheckoutSummary();

  if (window.location.hash === '#sec-bag') {
    openCheckoutPanel(true);
  }
});
