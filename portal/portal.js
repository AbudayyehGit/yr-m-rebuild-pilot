import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  AUDIT_ITEM,
  calculateQuote,
  applyAuditCreditOutsideQuote,
  createEmptyBag,
  addItemToBag,
  removeItemFromBag
} from '/src/core-engine.js';
import {
  DEFAULT_TRADE_SCOPES,
  getPortalSession,
  isPortalUnlocked,
  lockPortalSession,
  readPortalContext,
  savePortalContext,
  buildAuthGateCard
} from '/auth-gate.js';
import {
  loadBagState,
  openBagDrawer,
  closeBagDrawer,
  renderBagDrawer as renderBagDrawerUI
} from '/bag-ui.js';

const fmtUSD = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

const PACKAGES = {
  audit: { id: AUDIT_ITEM.id, name: AUDIT_ITEM.name, priceCents: DEFAULT_AUDIT_PRICE_CENTS, eligible: false },
  single: { id: 'pkg-single-tool', name: 'Single Trade Quote Tool', priceCents: 59500, eligible: true },
  shop: { id: 'cat-shop', name: 'Multi-Trade Shop Build', priceCents: 119500, eligible: true }
};

const PORTAL_QUOTES = [
  {
    id: 'Q-882',
    trade: 'HVAC',
    scope: 'HVAC 4-Ton Heat Pump Changeout',
    materialsCents: 148000,
    laborCents: 108621
  },
  {
    id: 'Q-889',
    trade: 'Electrical',
    scope: 'Electrical 200A Main Panel Upgrade',
    materialsCents: 192000,
    laborCents: 169000
  },
  {
    id: 'Q-893',
    trade: 'Plumbing',
    scope: 'Plumbing 2-Bath PEX Repipe Estimate',
    materialsCents: 164000,
    laborCents: 210151
  }
];

function computePortalQuote(entry) {
  const res = calculateQuote({
    schema: SCHEMA_VERSION,
    aiEnabled: AI_ENABLED,
    currency: 'USD',
    taxBps: DEFAULT_TAX_BPS,
    rateCards: [
      {
        id: `rc-${entry.id.toLowerCase()}`,
        trade: entry.trade.toLowerCase(),
        label: entry.scope,
        laborRateCentsPerHour: entry.laborCents,
        dispatchFeeCents: 0
      }
    ],
    lineItems: [
      {
        id: `li-${entry.id.toLowerCase()}`,
        rateCardId: `rc-${entry.id.toLowerCase()}`,
        laborMinutes: 60,
        materialsCents: entry.materialsCents
      }
    ]
  });
  return res.ok ? res.totals : null;
}

function resolveInitialContext() {
  const stored = readPortalContext();
  const params = new URLSearchParams(window.location.search);
  const tradeParam = params.get('trade');
  const scopeParam = params.get('scope');
  const creditParam = params.get('credit');

  const patch = {};
  if (tradeParam && ['HVAC', 'Electrical', 'Plumbing', 'all'].includes(tradeParam)) {
    patch.trade = tradeParam;
  }
  if (scopeParam && scopeParam.trim()) {
    patch.quoteScope = scopeParam.trim().slice(0, 80);
  }
  if (creditParam === '1' || creditParam === 'true') {
    patch.auditCreditActive = true;
  } else if (creditParam === '0' || creditParam === 'false') {
    patch.auditCreditActive = false;
  }

  if (Object.keys(patch).length > 0) {
    return savePortalContext(patch);
  }
  const session = getPortalSession();
  if (session && session.trade) {
    return {
      trade: session.trade,
      quoteScope: session.quoteScope || stored.quoteScope,
      auditCreditActive: typeof session.auditCreditActive === 'boolean' ? session.auditCreditActive : stored.auditCreditActive
    };
  }
  return stored;
}

let bagState = loadBagState();
let portalContext = resolveInitialContext();
let activeFilter = portalContext.trade || 'all';

function setNodeText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function closeMobileMenu() {
  const menu = document.getElementById('yrMobileMenu');
  const toggle = document.getElementById('navMenuToggle');
  if (menu) menu.hidden = true;
  if (toggle) toggle.setAttribute('aria-expanded', 'false');
}

function renderBagDrawer() {
  renderBagDrawerUI(bagState, {
    emptyMessage: 'Your bag is empty. Add the $39 72h Sheet & Quote Audit or an eligible package to get started.',
    onRemove: (itemId) => {
      bagState = removeItemFromBag(bagState, itemId);
      renderBagDrawer();
    }
  });
}

function openPdfModal(entry, totals) {
  setNodeText('pdfTitle', `${entry.id} — ${entry.scope}`);
  setNodeText('pdfParts', fmtUSD(totals.materialsCents));
  setNodeText('pdfLabor', fmtUSD(totals.laborCents));
  setNodeText('pdfTax', fmtUSD(totals.taxCents));
  setNodeText('pdfTotal', fmtUSD(totals.totalCents));
  const modal = document.getElementById('pdfModal');
  if (modal) modal.classList.add('open');
}

function closePdfModal() {
  const modal = document.getElementById('pdfModal');
  if (modal) modal.classList.remove('open');
}

function syncFilterButtons() {
  document.querySelectorAll('[data-portal-filter]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-portal-filter') === activeFilter);
  });
}

function renderContextStrip() {
  const tradeLabel = portalContext.trade === 'all' ? 'All Trades' : portalContext.trade;
  const scopeLabel = portalContext.quoteScope || DEFAULT_TRADE_SCOPES[portalContext.trade] || DEFAULT_TRADE_SCOPES.all;
  const creditLabel = portalContext.auditCreditActive ? '$39.00 Eligible (30d Window)' : 'Not Applied';
  setNodeText('portalCtxTrade', tradeLabel);
  setNodeText('portalCtxScope', scopeLabel);
  setNodeText('portalCtxCredit', creditLabel);
}

function renderQuotes() {
  const body = document.getElementById('portalQuoteBody');
  if (!body) return;
  const visible = activeFilter === 'all'
    ? PORTAL_QUOTES
    : PORTAL_QUOTES.filter((q) => q.trade === activeFilter);

  const rows = visible.map((entry) => {
    const totals = computePortalQuote(entry);
    const scopeText = (portalContext.trade !== 'all' && entry.trade === portalContext.trade && portalContext.quoteScope)
      ? portalContext.quoteScope
      : entry.scope;
    const tr = document.createElement('tr');

    const idTd = document.createElement('td');
    idTd.textContent = entry.id;

    const scopeTd = document.createElement('td');
    scopeTd.textContent = scopeText;
    if (totals) {
      const details = document.createElement('details');
      details.className = 'quote-breakdown';
      const summary = document.createElement('summary');
      summary.textContent = 'Breakdown';
      const line = document.createElement('div');
      line.className = 'quote-breakdown-line';
      line.textContent = `Parts: ${fmtUSD(totals.materialsCents)} · Labor: ${fmtUSD(totals.laborCents)} · Tax (9.50%): ${fmtUSD(totals.taxCents)}`;
      details.append(summary, line);
      scopeTd.appendChild(details);
    }

    const statusTd = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = 'status-pill';
    pill.textContent = 'Verified Reg 1521';
    statusTd.appendChild(pill);

    const totalTd = document.createElement('td');
    totalTd.textContent = totals ? fmtUSD(totals.totalCents) : '—';

    const actionTd = document.createElement('td');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary btn-sm';
    btn.textContent = 'Preview PDF';
    btn.addEventListener('click', () => {
      if (totals) openPdfModal({ ...entry, scope: scopeText }, totals);
    });
    actionTd.appendChild(btn);

    tr.append(idTd, scopeTd, statusTd, totalTd, actionTd);
    return tr;
  });

  body.replaceChildren(...rows);
  setNodeText('portalQuoteCount', `${visible.length} of ${PORTAL_QUOTES.length}`);
}

function updateCreditChecker() {
  const select = document.getElementById('portalPackageSelect');
  const toggle = document.getElementById('portalWithin30Days');
  const pkg = PACKAGES[select ? select.value : 'single'] || PACKAGES.single;
  const applyCredit = Boolean(toggle && toggle.checked && pkg.eligible);
  const settlement = applyAuditCreditOutsideQuote(pkg.priceCents, DEFAULT_AUDIT_PRICE_CENTS, applyCredit);

  setNodeText('portalQuoteTotal', fmtUSD(settlement.quoteTotalCents));
  setNodeText('portalCreditApplied', settlement.auditCreditAppliedCents > 0 ? `-${fmtUSD(settlement.auditCreditAppliedCents)}` : '$0.00');
  setNodeText('portalNetInvoice', fmtUSD(settlement.netInvoiceCents));
  setNodeText('portalCreditStatus', settlement.auditCreditAppliedCents > 0 ? 'Eligible · $39 Credit' : 'No Credit Applied');
}

function applyPortalContext(nextCtx, persist = false) {
  portalContext = persist ? savePortalContext(nextCtx) : { ...portalContext, ...nextCtx };
  activeFilter = portalContext.trade || 'all';
  const toggle = document.getElementById('portalWithin30Days');
  if (toggle) toggle.checked = Boolean(portalContext.auditCreditActive);
  syncFilterButtons();
  renderContextStrip();
  renderQuotes();
  updateCreditChecker();
}

function bindListeners() {
  const navMenuToggle = document.getElementById('navMenuToggle');
  if (navMenuToggle) {
    navMenuToggle.addEventListener('click', () => {
      const menu = document.getElementById('yrMobileMenu');
      if (!menu) return;
      const open = menu.hidden;
      menu.hidden = !open;
      navMenuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  const bagTriggerBtn = document.getElementById('bagTriggerBtn');
  if (bagTriggerBtn) {
    bagTriggerBtn.addEventListener('click', () => {
      const drawer = document.getElementById('yrBagDrawer');
      if (drawer && !drawer.hidden) {
        closeBagDrawer();
      } else {
        renderBagDrawer();
        openBagDrawer();
      }
    });
  }

  const bagCloseBtn = document.getElementById('bagCloseBtn');
  if (bagCloseBtn) bagCloseBtn.addEventListener('click', closeBagDrawer);
  const bagBackdrop = document.getElementById('yrBagBackdrop');
  if (bagBackdrop) bagBackdrop.addEventListener('click', closeBagDrawer);
  const bagResetBtn = document.getElementById('bagResetBtn');
  if (bagResetBtn) {
    bagResetBtn.addEventListener('click', () => {
      bagState = createEmptyBag();
      renderBagDrawer();
    });
  }

  document.querySelectorAll('[data-add-audit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      bagState = addItemToBag(bagState, AUDIT_ITEM);
      renderBagDrawer();
      openBagDrawer();
    });
  });

  const portalAddPkgBtn = document.getElementById('portalAddPkgBtn');
  if (portalAddPkgBtn) {
    portalAddPkgBtn.addEventListener('click', () => {
      const select = document.getElementById('portalPackageSelect');
      const pkg = PACKAGES[select ? select.value : 'single'] || PACKAGES.single;
      bagState = addItemToBag(bagState, {
        id: pkg.id,
        name: pkg.name,
        priceCents: pkg.priceCents,
        creditWindowDays: pkg.id === AUDIT_ITEM.id ? AUDIT_ITEM.creditWindowDays : 0
      });
      renderBagDrawer();
      openBagDrawer();
    });
  }

  const pkgSelect = document.getElementById('portalPackageSelect');
  const within30 = document.getElementById('portalWithin30Days');
  if (pkgSelect) pkgSelect.addEventListener('change', updateCreditChecker);
  if (within30) {
    within30.addEventListener('change', () => {
      portalContext = savePortalContext({ auditCreditActive: within30.checked });
      renderContextStrip();
      updateCreditChecker();
    });
  }

  document.querySelectorAll('[data-portal-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTrade = btn.getAttribute('data-portal-filter') || 'all';
      applyPortalContext({ trade: nextTrade }, true);
    });
  });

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

  ['lockPortalBtn', 'navLockPortalBtn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (isPortalUnlocked()) {
        lockPortalSession();
        showPortalGate();
      } else if (activePortalGateCard) {
        activePortalGateCard.focusInitial();
      }
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closePdfModal();
      closeBagDrawer();
      closeMobileMenu();
    }
  });
}

let activePortalGateCard = null;

function destroyPortalGateCard() {
  if (activePortalGateCard) {
    activePortalGateCard.destroy();
    activePortalGateCard = null;
  }
}

function setCanvasLockedState(locked) {
  const canvas = document.getElementById('yrPortalCanvas');
  if (!canvas) return;
  canvas.hidden = false;
  canvas.classList.toggle('is-locked', locked);
  if (locked) {
    canvas.setAttribute('aria-hidden', 'true');
  } else {
    canvas.removeAttribute('aria-hidden');
  }
  if ('inert' in canvas) {
    canvas.inert = locked;
  }
}

function showPortalContent(session) {
  destroyPortalGateCard();
  if (session && session.trade) {
    applyPortalContext({
      trade: session.trade,
      quoteScope: session.quoteScope,
      auditCreditActive: session.auditCreditActive
    }, true);
  }
  const gateHost = document.getElementById('portalGateScreen');
  if (gateHost) {
    gateHost.hidden = true;
    gateHost.replaceChildren();
  }
  setCanvasLockedState(false);
}

function showPortalGate() {
  destroyPortalGateCard();
  const gateHost = document.getElementById('portalGateScreen');
  if (!gateHost) return;
  closeBagDrawer();
  closePdfModal();
  setCanvasLockedState(true);

  const cardHandle = buildAuthGateCard({
    headingText: 'Verify access to /portal',
    cancelLabel: 'Back to Home',
    initialContext: portalContext,
    onContextChange: (previewCtx) => {
      applyPortalContext(previewCtx, false);
    },
    onCancel: () => {
      window.location.assign('/');
    },
    onAuthenticated: (session) => {
      showPortalContent(session);
    }
  });
  activePortalGateCard = cardHandle;
  gateHost.replaceChildren(cardHandle.element);
  gateHost.hidden = false;
  cardHandle.focusInitial();
}

document.addEventListener('DOMContentLoaded', () => {
  bindListeners();
  renderBagDrawer();
  applyPortalContext(portalContext, false);
  if (isPortalUnlocked()) {
    showPortalContent(getPortalSession());
  } else {
    showPortalGate();
  }
});
