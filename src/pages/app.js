// YouRadius.com — Landing & Trade Hub Route Controller
// AI_ENABLED = false | Live interactive tools live exclusively on /catalog

import {
  DEFAULT_TAX_BPS,
  AUDIT_ITEM,
  computeTaxCents,
  applyAuditCreditOutsideQuote,
  createEmptyBag,
  addItemToBag,
  removeItemFromBag,
  computeBuildBundleSummary
} from '../core/core-engine.js';
import { TOOL_CATALOG } from '../data/catalog-data.js';
import {
  loadBagState,
  openBagDrawer,
  closeBagDrawer,
  renderBagDrawer as renderBagDrawerUI
} from '../modules/bag-ui.js';
import { readPortalContext, savePortalContext } from '../modules/auth-gate.js';
import {
  fmtUSDCents,
  fmtAccountingCents,
  setNodeText,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindBagDrawerShell
} from '../modules/dom-helpers.js';
import '../modules/num-formatter.js';

const routeConfigs = {
  '/': {
    defaultTrade: 'HVAC',
    sampleTitle: 'LA HVAC Sample Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621
  },
  '/la': {
    defaultTrade: 'HVAC',
    sampleTitle: 'LA County Reg 1521 Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621
  },
  '/hvac': {
    defaultTrade: 'HVAC',
    sampleTitle: 'LA HVAC Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621
  },
  '/electrical': {
    defaultTrade: 'Electrical',
    sampleTitle: 'LA Electrical Proposal — Good',
    samplePartsCents: 192000,
    sampleLaborCents: 169000
  },
  '/plumbing': {
    defaultTrade: 'Plumbing',
    sampleTitle: 'LA Plumbing Proposal — Good',
    samplePartsCents: 164000,
    sampleLaborCents: 210151
  }
};

function computeSampleTotals(cfg) {
  const taxCents = computeTaxCents(cfg.samplePartsCents, DEFAULT_TAX_BPS);
  const subtotalCents = cfg.samplePartsCents + cfg.sampleLaborCents;
  return {
    partsCents: cfg.samplePartsCents,
    laborCents: cfg.sampleLaborCents,
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents
  };
}

const FEATURED_TOOL_IDS = [
  'tool-01-pricebook-quoter',
  'tool-02-job-costing-margin',
  'tool-03-dispatch-capacity',
  'tool-07-cdtfa-1521-split'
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
    meta.className = 'pkg-rank-badge';
    meta.textContent = `Rank #${tool.rank} · ${tool.tier} · ${fmtUSDCents(tool.priceCents)}`;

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

let lastPdfOpener = null;

function openSamplePdfModal() {
  const cfg = getActiveConfig();
  const totals = computeSampleTotals(cfg);
  lastPdfOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  setNodeText('pdfTitle', cfg.sampleTitle);
  setNodeText('pdfParts', fmtAccountingCents(totals.partsCents));
  setNodeText('pdfLabor', fmtAccountingCents(totals.laborCents));
  setNodeText('pdfSubtotal', fmtAccountingCents(totals.subtotalCents));
  setNodeText('pdfTax', fmtAccountingCents(totals.taxCents));
  setNodeText('pdfTotal', fmtAccountingCents(totals.totalCents));
  const modal = document.getElementById('pdfModal');
  if (modal) modal.classList.add('open');
  const closeBtn = document.getElementById('closePdfBtn');
  if (closeBtn) closeBtn.focus();
}

function closePdfModal() {
  const modal = document.getElementById('pdfModal');
  if (!modal || !modal.classList.contains('open')) return;
  modal.classList.remove('open');
  if (lastPdfOpener) {
    lastPdfOpener.focus();
    lastPdfOpener = null;
  }
}

function downloadSampleSummary() {
  const cfg = getActiveConfig();
  const totals = computeSampleTotals(cfg);
  const taxPct = (DEFAULT_TAX_BPS / 100).toFixed(2);
  const lines = [
    'YouRadius.com — Sample Estimate & Tax Worksheet',
    `FORM: YR-INV-1521 | RATE: ${taxPct}% LA PARTS | LABOR TAX: $0.00`,
    '------------------------------------------------------------',
    `Proposal: ${cfg.sampleTitle}`,
    `Parts & Equipment (Taxable): ${fmtUSDCents(totals.partsCents)}`,
    `Installation Labor ($0 Tax): ${fmtUSDCents(totals.laborCents)}`,
    `Subtotal (Parts + Labor): ${fmtUSDCents(totals.subtotalCents)}`,
    `LA District Parts Tax (${taxPct}%): ${fmtUSDCents(totals.taxCents)}`,
    `Total Customer Quote: ${fmtUSDCents(totals.totalCents)}`,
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
  const applyCreditEl = document.getElementById('applyCredit');
  const applyCredit = applyCreditEl ? Boolean(applyCreditEl.checked) : readPortalContext().auditCreditActive;
  renderBagDrawerUI(bagState, {
    emptyMessage: 'Your bag is empty. Add the standalone $49.00 Sheet & Quote Audit or select a tool in the Catalog ($129.00–$199.00).',
    applyFounderCredit: applyCredit,
    onToggleCredit: (nextChecked) => {
      if (applyCreditEl) applyCreditEl.checked = nextChecked;
      renderBagDrawer();
      updateCheckoutSummary();
    },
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
  const applyCreditEl = document.getElementById('applyCredit');
  const applyCredit = Boolean(applyCreditEl ? applyCreditEl.checked : readPortalContext().auditCreditActive);
  const bundle = computeBuildBundleSummary(bagState.items, { applyFounderCredit: applyCredit });
  const eligibleCredit = bundle.toolCount > 0 && applyCredit;
  const settlement = applyAuditCreditOutsideQuote(
    bundle.afterDiscountTotalCents,
    eligibleCredit ? bundle.auditCreditCents : 0,
    eligibleCredit
  );

  const label = bagState.items.length === 0
    ? 'No items in bag yet'
    : bundle.toolCount > 0
      ? `${bundle.toolCount} tool${bundle.toolCount === 1 ? '' : 's'}${bundle.auditCount > 0 ? ` + ${bundle.auditCount} Audit` : ''}`
      : `${bundle.auditCount} × Sheet & Quote Audit`;

  setNodeText('bagItemName', label);
  setNodeText('bagSubtotal', fmtAccountingCents(bundle.rawGrandTotalCents));

  const discRow = document.getElementById('bagMultiDiscountRow');
  const discLabel = document.getElementById('bagMultiDiscountLabel');
  const discVal = document.getElementById('bagMultiDiscount');
  if (discRow && discVal) {
    if (bundle.multiToolDiscountCents > 0) {
      discRow.hidden = false;
      if (discLabel) discLabel.textContent = `Multi-Tool Discount (${bundle.discountBps / 100}%)`;
      discVal.textContent = `(${fmtAccountingCents(bundle.multiToolDiscountCents)})`;
      discVal.className = 'yr-num-neg';
    } else {
      discRow.hidden = true;
      discVal.textContent = '0.00';
      discVal.className = 'yr-num-pos';
    }
  }

  const bagCreditEl = document.getElementById('bagCredit');
  if (bagCreditEl) {
    if (settlement.auditCreditAppliedCents > 0) {
      bagCreditEl.textContent = `(${fmtAccountingCents(settlement.auditCreditAppliedCents)})`;
      bagCreditEl.className = 'yr-num-neg';
    } else {
      bagCreditEl.textContent = '0.00';
      bagCreditEl.className = 'yr-num-pos';
    }
  }
  setNodeText('bagTotal', fmtAccountingCents(settlement.netInvoiceCents));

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
      : 'Continue to $49.00 Audit';
  }

  if (showErrors || checkoutTouched) {
    if (!hasItems) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Add the $49.00 Sheet & Quote Audit or select tools in /catalog before continuing.');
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
      renderBagDrawer();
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
      const rawTotal = document.getElementById('bagTotal')?.textContent || '49.00';
      const totalText = rawTotal.startsWith('$') ? rawTotal : `$${rawTotal}`;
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
  const applyCreditEl = document.getElementById('applyCredit');
  if (applyCreditEl) {
    applyCreditEl.checked = readPortalContext().auditCreditActive;
  }
  renderBagDrawer();
  updateCheckoutSummary();

  if (window.location.hash === '#sec-bag') {
    openCheckoutPanel(true);
  }
});
