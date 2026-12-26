import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  divRoundHalfUp,
  validateQuoteInputs,
  calculateQuote,
  applyAuditCreditOutsideQuote
} from '/src/core-engine.js';

const fmtUSD = (val) => val.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

const TAX_BPS = DEFAULT_TAX_BPS;
const AUDIT_PRICE_CENTS = DEFAULT_AUDIT_PRICE_CENTS;
const DEFAULT_TOOLBOX_PRICE_CENTS = 59500;

const routeConfigs = {
  '/': {
    routeTag: 'Los Angeles Trade Quote Builder',
    headline: 'Turn shop spreadsheets into field quote tools.',
    subhead: 'AI stays off by default — built on exact, step-by-step math for 3–10 truck Los Angeles HVAC, electrical, and plumbing shops. Lock in CDTFA Reg 1521 parts-only tax and unlimited tech seats.',
    defaultTrade: 'HVAC',
    pdpEyebrow: 'PDP · LA HVAC Rules · CDTFA Reg 1521',
    pdpTitle: 'LA HVAC Quote Calculator',
    pdpDesc: 'DIY Custom Quote Builder for tonnage sizing, Good/Better/Best options, permit fees, and LA district parts-only tax.',
    pdpSample: '$2,706.81'
  },
  '/la': {
    routeTag: 'Greater LA Hub · CDTFA Reg 1521 · 9.50% District Tax',
    headline: 'Los Angeles trade quote tools built from your exact sheet.',
    subhead: 'AI stays off by default — built on exact, step-by-step math for 3–10 truck HVAC, electrical, and plumbing shops across Los Angeles County with zero per-seat SaaS rent.',
    defaultTrade: 'HVAC',
    pdpEyebrow: 'PDP · Los Angeles County Tax Rules',
    pdpTitle: 'LA Multi-Trade Quote Engine',
    pdpDesc: 'Locks in LA County 9.50% parts-only tax, $0 installation labor tax, and your exact markup tiers across every truck.',
    pdpSample: '$2,706.81'
  },
  '/hvac': {
    routeTag: 'LA HVAC Route · Heat Pump & Changeout Math',
    headline: 'Turn HVAC pricing sheets into fast field quote tools.',
    subhead: 'AI stays off by default — built on exact, step-by-step math for 3–10 truck LA HVAC shops: tonnage sizing, Good/Better/Best equipment tiers, permit fees, and CDTFA Reg 1521 parts-only tax.',
    defaultTrade: 'HVAC',
    pdpEyebrow: 'PDP · LA HVAC Rules · CDTFA Reg 1521',
    pdpTitle: 'LA HVAC Quote Calculator',
    pdpDesc: 'DIY Custom Quote Builder for tonnage sizing, Good/Better/Best options, permit fees, and LA district parts-only tax.',
    pdpSample: '$2,706.81'
  },
  '/electrical': {
    routeTag: 'LA Electrical Route · Panel & EV Charger Math',
    headline: 'Turn electrical bid sheets into exact field quote tools.',
    subhead: 'AI stays off by default — built on exact, step-by-step math for 3–10 truck LA electrical contractors: 200A panel upgrades, EV charger circuits, wire markups, and CDTFA Reg 1521 parts-only tax.',
    defaultTrade: 'Electrical',
    pdpEyebrow: 'PDP · LA Electrical Rules · CDTFA Reg 1521',
    pdpTitle: 'LA Electrical Quote Calculator',
    pdpDesc: 'Deterministic panel upgrade, subpanel, and EV circuit estimator with LA parts-only tax and protected labor margins.',
    pdpSample: '$3,792.40'
  },
  '/plumbing': {
    routeTag: 'LA Plumbing Route · Repipe & Water Heater Math',
    headline: 'Turn plumbing rate sheets into exact field quote tools.',
    subhead: 'AI stays off by default — built on exact, step-by-step math for 3–10 truck LA plumbing shops: PEX repipes, tankless water heaters, sewer lateral bids, and CDTFA Reg 1521 parts-only tax.',
    defaultTrade: 'Plumbing',
    pdpEyebrow: 'PDP · LA Plumbing Rules · CDTFA Reg 1521',
    pdpTitle: 'LA Plumbing Quote Calculator',
    pdpDesc: 'Exact fixture-count repipe and tankless water heater quote builder with Reg 1521 parts-only tax and Good/Better/Best tiers.',
    pdpSample: '$3,897.31'
  }
};

const CANONICAL_NAV = [
  { label: 'Home', href: '/' },
  { label: 'LA', href: '/la' },
  { label: 'HVAC', href: '/hvac' },
  { label: 'Electrical', href: '/electrical' },
  { label: 'Plumbing', href: '/plumbing' }
];

const tradeBases = {
  HVAC: { id: 'hvac-std', trade: 'hvac', label: 'HVAC Equipment & Labor', parts: 1480, labor: 1086.21 },
  Electrical: { id: 'elec-std', trade: 'electrical', label: 'Electrical Panel & Circuit Labor', parts: 1920, labor: 1690.0 },
  Plumbing: { id: 'plumb-std', trade: 'plumbing', label: 'Plumbing Repipe & Heater Labor', parts: 1640, labor: 2101.51 }
};

let activeTrade = 'HVAC';
let activeMult = 1.0;
let currentPackage = { name: '72h Sheet & Quote Audit', priceCents: AUDIT_PRICE_CENTS };

function setNodeText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function toCentsRoundHalfUp(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return NaN;
  }
  const scaled = amount * 100;
  const q = Math.trunc(scaled);
  const r = scaled - q;
  if (r >= 0.5) return q + 1;
  if (r <= -0.5) return q - 1;
  return q;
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
    toCentsRoundHalfUp(initBase.parts),
    toCentsRoundHalfUp(initBase.labor)
  );
  const initResult = calculateQuote(initState, null);
  return initResult.ok ? initResult.state : null;
})();

function normalizeRoutePath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath.length === 0) return '/';
  const trimmed = rawPath.replace(/\/+$/, '');
  return trimmed.length === 0 ? '/' : trimmed;
}

function syncCanonicalNav(activePath) {
  const nav = document.getElementById('yrActionBar');
  if (!nav) return;
  const list = nav.querySelector('.yr-nav-list');
  if (!list) return;
  const normalizedActive = normalizeRoutePath(activePath);
  const items = CANONICAL_NAV.map((entry) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.setAttribute('href', entry.href);
    a.textContent = entry.label;
    if (normalizeRoutePath(entry.href) === normalizedActive) {
      a.setAttribute('aria-current', 'page');
    }
    li.appendChild(a);
    return li;
  });
  list.replaceChildren(...items);
}

function applyRoutePreset(routePath, pushUrl = false) {
  const normalizedRoute = normalizeRoutePath(routePath);
  const cfg = routeConfigs[normalizedRoute] || routeConfigs['/'];
  setNodeText('heroRouteTag', cfg.routeTag);
  setNodeText('heroHeadline', cfg.headline);
  setNodeText('heroSubhead', cfg.subhead);
  setNodeText('pdpEyebrow', cfg.pdpEyebrow);
  setNodeText('pdpTitle', cfg.pdpTitle);
  setNodeText('pdpDesc', cfg.pdpDesc);
  setNodeText('pdpSample', cfg.pdpSample);
  syncCanonicalNav(normalizedRoute);
  const tradeBtn = document.querySelector(`.seg-btn[data-trade="${cfg.defaultTrade}"]`);
  if (tradeBtn) setTrade(tradeBtn, cfg.defaultTrade);
  const tradeSelect = document.getElementById('tradeSelect');
  if (tradeSelect && ['HVAC', 'Electrical', 'Plumbing'].includes(cfg.defaultTrade)) {
    tradeSelect.value = cfg.defaultTrade;
  }
  if (pushUrl && window.history && window.location.protocol.startsWith('http')) {
    try {
      window.history.replaceState({}, '', normalizedRoute);
    } catch (_err) {
      // Ignore history restriction in embedded frames
    }
  }
}

function computeCurrentQuoteTotals() {
  const partsInput = document.getElementById('partsInput');
  const laborInput = document.getElementById('laborInput');
  const rawParts = partsInput ? Number(partsInput.value) : NaN;
  const rawLabor = laborInput ? Number(laborInput.value) : NaN;
  const partsCents = toCentsRoundHalfUp(rawParts);
  const laborCents = toCentsRoundHalfUp(rawLabor);
  const candidate = buildQuoteState(activeTrade, partsCents, laborCents);
  const validation = validateQuoteInputs(candidate);
  const result = validation.valid
    ? calculateQuote(candidate, lastValidQuoteState)
    : calculateQuote(candidate, lastValidQuoteState);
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

function setTrade(btn, trade) {
  activeTrade = trade;
  if (btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
  }
  btn.classList.add('active');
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
  const tierLabel = activeMult === 1.25 ? 'Pro' : activeMult === 1.55 ? 'Premier' : 'Standard';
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

function filterTools(btn, countLabel) {
  document.querySelectorAll('#sec-search .filter-pill').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  setNodeText('resultCount', countLabel);
}

function selectPackage(name, priceCentsInput) {
  const priceCents = Number.isSafeInteger(priceCentsInput) && priceCentsInput >= 0
    ? priceCentsInput
    : toCentsRoundHalfUp(Number(priceCentsInput) || 0);
  currentPackage = {
    name,
    priceCents: Number.isSafeInteger(priceCents) && priceCents >= 0 ? priceCents : AUDIT_PRICE_CENTS
  };
  setNodeText('bagItemName', name);
  updateBagDisplay();
}

function updateBagDisplay() {
  const applyCreditEl = document.getElementById('applyCredit');
  const applyCredit = applyCreditEl ? Boolean(applyCreditEl.checked) : false;
  const isEligible = currentPackage.priceCents > AUDIT_PRICE_CENTS && applyCredit;
  const settlement = applyAuditCreditOutsideQuote(currentPackage.priceCents, AUDIT_PRICE_CENTS, isEligible);
  setNodeText('bagSubtotal', fmtUSD(settlement.quoteTotalCents / 100));
  setNodeText('bagCredit', settlement.auditCreditAppliedCents > 0 ? '-' + fmtUSD(settlement.auditCreditAppliedCents / 100) : '$0.00');
  setNodeText('bagTotal', fmtUSD(settlement.netInvoiceCents / 100));
  setNodeText('checkoutSubmitBtn', `Stage Preview Order — ${fmtUSD(settlement.netInvoiceCents / 100)}`);
}

function renderAuditNoteBanner() {
  const host = document.getElementById('auditTermsNote');
  if (!host) return;
  const badge = document.createElement('strong');
  badge.textContent = '$39 · 72-hour turnaround: ';
  const body = document.createElement('span');
  body.textContent = '100% credited within 30 days toward standalone Calc/LogOps tools or toolboxes (evaluated outside quote math).';
  host.replaceChildren(badge, body);
}

function bindStrictCspListeners() {
  document.querySelectorAll('.seg-btn[data-trade]').forEach((btn) => {
    btn.addEventListener('click', () => setTrade(btn, btn.getAttribute('data-trade')));
  });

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
  const previewPdfBtn = document.getElementById('previewPdfBtn');
  if (previewPdfBtn) previewPdfBtn.addEventListener('click', openPdfModal);

  const applyCredit = document.getElementById('applyCredit');
  if (applyCredit) applyCredit.addEventListener('change', updateBagDisplay);

  const checkoutForm = document.querySelector('.checkout-form');
  if (checkoutForm) {
    checkoutForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const totalText = document.getElementById('bagTotal')?.textContent || '$39.00';
      setNodeText('checkoutStatus', `Order staged for ${totalText}`);
    });
  }

  document.querySelectorAll('[data-audit-cta]').forEach((el) => {
    el.addEventListener('click', () => selectPackage('72h Sheet & Quote Audit', AUDIT_PRICE_CENTS));
  });

  const addToBagBtn = document.getElementById('addToBagBtn');
  if (addToBagBtn) {
    addToBagBtn.addEventListener('click', () => {
      const title = document.getElementById('pdpTitle')?.textContent || 'LA HVAC Quote Calculator';
      selectPackage(title, DEFAULT_TOOLBOX_PRICE_CENTS);
    });
  }

  const resetBagBtn = document.getElementById('resetBagBtn');
  if (resetBagBtn) {
    resetBagBtn.addEventListener('click', () => selectPackage('72h Sheet & Quote Audit', AUDIT_PRICE_CENTS));
  }

  const filterMap = [
    ['filterAll', '4 of 4', null],
    ['filterHvac', '1 of 4', '/hvac'],
    ['filterElec', '1 of 4', '/electrical'],
    ['filterPlumb', '1 of 4', '/plumbing'],
    ['filterPkg', '4 of 4', null]
  ];
  filterMap.forEach(([id, label, route]) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => {
        filterTools(btn, label);
        if (route) applyRoutePreset(route, true);
      });
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindStrictCspListeners();
  renderAuditNoteBanner();
  const canvas = document.getElementById('yrCanvas');
  const attrRoute = canvas ? canvas.getAttribute('data-initial-route') : null;
  const normalizedPath = normalizeRoutePath(window.location.pathname);
  const initialRoute = attrRoute || window.__INITIAL_ROUTE__ || (routeConfigs[normalizedPath] ? normalizedPath : '/');
  applyRoutePreset(initialRoute, false);
  updateBagDisplay();
});
