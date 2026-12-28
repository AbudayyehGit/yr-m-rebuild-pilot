import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  PRICING_TIERS,
  CART_UI_STRINGS,
  AUDIT_ITEM,
  CHECKOUT_STATES,
  calculateQuote,
  applyAuditCreditOutsideQuote,
  createEmptyCart,
  addItemToCart,
  removeItemFromCart
} from '../core/core-engine.js';
import { TOOL_CATALOG, getCatalogItemBySku } from '../data/catalog-data.js';
import {
  DEFAULT_TRADE_SCOPES,
  getPortalSession,
  isPortalUnlocked,
  lockPortalSession,
  readPortalContext,
  savePortalContext,
  buildAuthGateCard
} from '../modules/auth-gate.js';
import {
  loadCartState,
  openCartDrawer,
  closeCartDrawer,
  renderCartDrawer as renderCartDrawerUI,
  loadOrders,
  updateOrder,
  hasActiveBuildSlot
} from '../modules/cart-ui.js';
import {
  fmtUSDCents,
  fmtAccountingCents,
  setNodeText,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindCartDrawerShell
} from '../modules/dom-helpers.js';
import '../modules/num-formatter.js';

const fmtUSD = fmtUSDCents;

function buildTierEstimate(tierKey, fallbackId, name) {
  const tier = PRICING_TIERS[tierKey];
  const sampleTool = TOOL_CATALOG.find((tool) => tool.tierKey === tierKey);
  const amountCents = tier.priceCents;
  return {
    id: sampleTool ? sampleTool.id : fallbackId,
    sku: sampleTool ? sampleTool.sku : fallbackId,
    name,
    priceCents: amountCents,
    eligible: true,
    label: `${tier.label} — ${fmtUSD(amountCents)}`
  };
}

const CREDIT_ESTIMATES = {
  audit: {
    id: AUDIT_ITEM.id,
    sku: AUDIT_ITEM.sku,
    name: AUDIT_ITEM.name,
    priceCents: DEFAULT_AUDIT_PRICE_CENTS,
    eligible: false,
    label: `${fmtUSD(DEFAULT_AUDIT_PRICE_CENTS)} ${AUDIT_ITEM.name}`
  },
  field: buildTierEstimate('field', 'tier-field', 'Field & Calc Tool'),
  trade: buildTierEstimate('trade', 'tier-trade', 'Trade & Compliance Tool'),
  flagship: buildTierEstimate('flagship', 'tier-flagship', 'Flagship Tool')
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

let cartState = loadCartState();
let portalContext = resolveInitialContext();
let activeFilter = portalContext.trade || 'all';

function renderCartDrawer() {
  renderCartDrawerUI(cartState, {
    emptyMessage: `${CART_UI_STRINGS.emptyCartText}. Add the standalone $99.00 Sheet & Quote Audit (limit 1) or select a tool in the Catalog ($129.00–$199.00).`,
    applyFounderCredit: Boolean(portalContext.auditCreditActive),
    onToggleCredit: (nextChecked) => {
      portalContext = savePortalContext({ auditCreditActive: nextChecked });
      const toggle = document.getElementById('portalWithin30Days');
      if (toggle) toggle.checked = nextChecked;
      renderContextStrip();
      updateCreditChecker();
      renderCartDrawer();
    },
    onRemove: (itemId) => {
      cartState = removeItemFromCart(cartState, itemId);
      renderCartDrawer();
    }
  });
}

function renderOrdersTable() {
  const host = document.getElementById('portalOrdersBody');
  const slotStatus = document.getElementById('portalBuildSlotStatus');
  const orders = loadOrders();

  if (slotStatus) {
    slotStatus.textContent = hasActiveBuildSlot(orders)
      ? 'Build Slot: 1 Active (Locked)'
      : 'Build Slot: Open';
  }
  if (!host) return;

  if (orders.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'yr-col-label';
    td.textContent = 'No orders recorded in this browser yet.';
    tr.appendChild(td);
    host.replaceChildren(tr);
    return;
  }

  const rows = orders.map((order) => {
    const tr = document.createElement('tr');

    const idTd = document.createElement('td');
    idTd.className = 'yr-sku-mono';
    idTd.textContent = order.orderId;

    const skuTd = document.createElement('td');
    const skuSpan = document.createElement('span');
    skuSpan.className = 'yr-sku-mono';
    skuSpan.textContent = order.sku;
    skuTd.appendChild(skuSpan);

    const shopTd = document.createElement('td');
    shopTd.textContent = order.shopName || order.contactEmail;

    const stateTd = document.createElement('td');
    stateTd.textContent = order.state;

    const dueTd = document.createElement('td');
    dueTd.className = 'yr-col-num yr-tabular-nums';
    dueTd.textContent = fmtUSD(order.dueTodayCents);

    tr.append(idTd, skuTd, shopTd, stateTd, dueTd);
    return tr;
  });

  host.replaceChildren(...rows);
}

let activeReceiptOrderId = '';

function renderReceiptCard() {
  const card = document.getElementById('portalReceiptCard');
  if (!card) return;
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get('session_id');
  const querySku = params.get('sku');
  if (!sessionId) {
    card.hidden = true;
    return;
  }

  const orders = loadOrders();
  let order = orders.find((o) => o && o.stripeSessionId === sessionId);
  if (!order && querySku) {
    order = orders.find((o) => o && o.sku === querySku);
  }
  const ssotItem = getCatalogItemBySku((order && order.sku) || querySku || AUDIT_ITEM.sku) || AUDIT_ITEM;

  const subtotalCents = order ? order.subtotalCents : ssotItem.amountCents;
  const creditAppliedCents = order ? order.creditAppliedCents : 0;
  const dueTodayCents = order ? order.dueTodayCents : ssotItem.depositCents;
  const balanceDueCents = order ? order.balanceDueCents : ssotItem.balanceCents;
  const needsSheet = !order || !order.attachmentName;
  const stateLabel = order
    ? (order.state === CHECKOUT_STATES.PENDING_PAYMENT
      ? (needsSheet && ssotItem.sku === AUDIT_ITEM.sku ? CHECKOUT_STATES.AWAITING_SHEET : CHECKOUT_STATES.PAID)
      : order.state)
    : CHECKOUT_STATES.PAID;

  activeReceiptOrderId = order ? order.orderId : '';
  setNodeText('portalReceiptSku', (order && order.sku) || ssotItem.sku);
  setNodeText('portalReceiptStatus', stateLabel);
  setNodeText('portalReceiptMeta', `Session: ${sessionId}${order ? ` · Order ${order.orderId}` : ''}`);
  setNodeText('portalReceiptSubtotal', fmtUSD(subtotalCents));
  setNodeText('portalReceiptCredit', creditAppliedCents > 0 ? `-${fmtUSD(creditAppliedCents)}` : fmtUSD(0));
  setNodeText('portalReceiptDueToday', fmtUSD(dueTodayCents));
  setNodeText('portalReceiptBalance', fmtUSD(balanceDueCents));

  const uploadWrap = document.getElementById('portalReceiptUploadWrap');
  if (uploadWrap) {
    uploadWrap.hidden = !needsSheet;
  }
  if (order && order.attachmentName) {
    setNodeText('portalPostPayStatus', `Sheet attached: ${order.attachmentName}`);
  }
  card.hidden = false;
}

let lastPdfOpener = null;

function openPdfModal(entry, totals) {
  lastPdfOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  setNodeText('pdfTitle', `${entry.id} — ${entry.scope}`);
  setNodeText('pdfParts', fmtAccountingCents(totals.materialsCents));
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

function syncFilterButtons() {
  document.querySelectorAll('[data-portal-filter]').forEach((btn) => {
    const active = btn.getAttribute('data-portal-filter') === activeFilter;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function renderContextStrip() {
  const tradeLabel = portalContext.trade === 'all' ? 'All Trades' : portalContext.trade;
  const scopeLabel = portalContext.quoteScope || DEFAULT_TRADE_SCOPES[portalContext.trade] || DEFAULT_TRADE_SCOPES.all;
  const creditLabel = portalContext.auditCreditActive ? '$49.00 Founder Credit (Tools Only)' : 'Not Applied';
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
      line.textContent = `Parts: ${fmtUSD(totals.materialsCents)} · Labor: ${fmtUSD(totals.laborCents)} · Tax (${(DEFAULT_TAX_BPS / 100).toFixed(2)}%): ${fmtUSD(totals.taxCents)}`;
      details.append(summary, line);
      scopeTd.appendChild(details);
    }

    const statusTd = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = 'status-pill';
    pill.textContent = 'Est. Reg 1521 (9.5%)';
    statusTd.appendChild(pill);

    const totalTd = document.createElement('td');
    totalTd.className = 'yr-col-num';
    const totalCell = document.createElement('span');
    totalCell.className = 'yr-accounting-cell';
    const totalVal = document.createElement('span');
    totalVal.className = 'yr-num-pos';
    totalVal.textContent = totals ? fmtAccountingCents(totals.totalCents) : '—';
    totalCell.appendChild(totalVal);
    totalTd.appendChild(totalCell);

    const actionTd = document.createElement('td');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-btn', 'nav');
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
  const addBtn = document.getElementById('portalAddPkgBtn');
  const pkg = CREDIT_ESTIMATES[select ? select.value : 'flagship'] || CREDIT_ESTIMATES.flagship;
  const applyCredit = Boolean(toggle && toggle.checked && pkg.eligible);
  const settlement = applyAuditCreditOutsideQuote(pkg.priceCents, DEFAULT_AUDIT_PRICE_CENTS, applyCredit);

  setNodeText('portalQuoteTotal', fmtUSD(settlement.quoteTotalCents));
  setNodeText('portalCreditApplied', settlement.auditCreditAppliedCents > 0 ? `-${fmtUSD(settlement.auditCreditAppliedCents)}` : '$0.00');
  setNodeText('portalNetInvoice', fmtUSD(settlement.netInvoiceCents));
  setNodeText(
    'portalCreditStatus',
    !pkg.eligible
      ? 'Tools Only · No Credit'
      : settlement.auditCreditAppliedCents > 0
        ? 'Audit Credit · -$99.00 (30 days)'
        : 'No Credit Applied'
  );
  if (addBtn) {
    addBtn.setAttribute('data-sku', pkg.sku);
    addBtn.textContent = pkg.id === AUDIT_ITEM.id ? `${CART_UI_STRINGS.addToCartCta} — ${fmtUSD(DEFAULT_AUDIT_PRICE_CENTS)} Audit` : 'Select Tool in Catalog';
  }
}

function applyPortalContext(nextCtx, persist = false) {
  portalContext = persist ? savePortalContext(nextCtx) : { ...portalContext, ...nextCtx };
  activeFilter = portalContext.trade || 'all';
  const toggle = document.getElementById('portalWithin30Days');
  if (toggle) toggle.checked = Boolean(portalContext.auditCreditActive);
  syncFilterButtons();
  renderContextStrip();
  renderQuotes();
  renderOrdersTable();
  renderReceiptCard();
  updateCreditChecker();
}

function bindListeners() {
  bindMobileMenuToggle();

  bindCartDrawerShell({
    onOpen: () => {
      renderCartDrawer();
      openCartDrawer();
    },
    onClose: closeCartDrawer,
    onReset: () => {
      cartState = createEmptyCart();
      renderCartDrawer();
    }
  });

  document.querySelectorAll('[data-sku]:not(#portalAddPkgBtn)').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = getCatalogItemBySku(btn.getAttribute('data-sku'));
      if (!item) return;
      cartState = addItemToCart(cartState, item);
      renderCartDrawer();
      openCartDrawer();
    });
  });

  const portalAddPkgBtn = document.getElementById('portalAddPkgBtn');
  if (portalAddPkgBtn) {
    portalAddPkgBtn.addEventListener('click', () => {
      const select = document.getElementById('portalPackageSelect');
      const pkg = CREDIT_ESTIMATES[select ? select.value : 'flagship'] || CREDIT_ESTIMATES.flagship;
      if (pkg.id === AUDIT_ITEM.id) {
        const item = getCatalogItemBySku(pkg.sku) || AUDIT_ITEM;
        cartState = addItemToCart(cartState, item);
        renderCartDrawer();
        openCartDrawer();
      } else {
        window.location.assign('/catalog');
      }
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
      renderCartDrawer();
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

  const postPayFile = document.getElementById('portalPostPayFile');
  if (postPayFile) {
    postPayFile.addEventListener('change', () => {
      const file = postPayFile.files && postPayFile.files[0];
      if (!file) return;
      if (activeReceiptOrderId) {
        updateOrder(activeReceiptOrderId, {
          attachmentName: file.name,
          state: CHECKOUT_STATES.PAID
        });
        renderOrdersTable();
        setNodeText('portalReceiptStatus', CHECKOUT_STATES.PAID);
      }
      setNodeText('portalPostPayStatus', `Uploaded: ${file.name} — Order marked paid.`);
    });
  }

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
      closeCartDrawer();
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
  canvas.hidden = locked;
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
  closeCartDrawer();
  closePdfModal();
  setCanvasLockedState(true);

  const cardHandle = buildAuthGateCard({
    headingText: 'Verify access to /portal',
    cancelLabel: 'Back',
    initialContext: portalContext,
    onContextChange: (previewCtx) => {
      applyPortalContext(previewCtx, false);
    },
    onCancel: () => {
      try {
        if (document.referrer) {
          const refUrl = new URL(document.referrer);
          if (refUrl.origin === window.location.origin && refUrl.pathname.replace(/\/+$/, '') !== '/portal') {
            window.location.assign(refUrl.href);
            return;
          }
        }
      } catch (_err) {
        // Fall through to home
      }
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
  renderCartDrawer();
  applyPortalContext(portalContext, false);
  if (isPortalUnlocked()) {
    showPortalContent(getPortalSession());
  } else {
    showPortalGate();
  }
});
