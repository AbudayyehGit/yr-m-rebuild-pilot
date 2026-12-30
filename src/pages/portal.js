import {
  AI_ENABLED,
  SCHEMA_VERSION,
  DEFAULT_TAX_BPS,
  DEFAULT_AUDIT_PRICE_CENTS,
  FOUNDER_CREDIT_CENTS,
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
  fetchServerSession,
  getPortalAuthHeaders,
  getPortalSession,
  isPortalUnlocked,
  lockPortalSession,
  setPortalAccountPassword,
  unlockPortalSession,
  readPortalContext,
  savePortalContext,
  buildAuthGateCard
} from '../modules/auth-gate.js';
import {
  loadCartState,
  clearCartState,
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
  scrubFormulaCell,
  getSafeCheckoutUrl,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindCartDrawerShell
} from '../modules/dom-helpers.js';
import { readSwitchState, writeSwitchState } from '../modules/ergonomic-controls.js';
import { mountShopWorkbench } from '../modules/shop-workbench.js';
import '../modules/num-formatter.js';

const fmtUSD = fmtUSDCents;
let portalWorkbenchHandle = null;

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
let serverOrders = [];
let serverBuildSlotLocked = false;
let activeAccountEmail = '';
let activeReceiptOrderId = '';
let activeReceiptSessionId = '';
let liveServerReceiptOrder = null;

function getMergedOrders() {
  const byId = new Map();
  for (const localOrder of loadOrders()) {
    if (localOrder && localOrder.orderId) {
      byId.set(localOrder.orderId, localOrder);
    }
  }
  for (const srvOrder of serverOrders) {
    if (srvOrder && srvOrder.orderId) {
      const prev = byId.get(srvOrder.orderId) || {};
      byId.set(srvOrder.orderId, { ...prev, ...srvOrder });
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0)
  );
}

async function downloadOrderHandoffZip(orderId, sessionId, triggerBtn) {
  if (!orderId) return;
  if (triggerBtn) triggerBtn.disabled = true;
  try {
    const headers = getPortalAuthHeaders();
    if (sessionId) {
      headers['x-stripe-session-id'] = sessionId;
    }
    const res = await fetch(`/api/handoff-zip?orderId=${encodeURIComponent(orderId)}`, {
      credentials: 'same-origin',
      headers
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const msg = (errJson && errJson.error && errJson.error.message) || 'Handoff bundle is not ready yet.';
      setNodeText('portalPostPayStatus', msg);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trueshopcalc-${orderId.toLowerCase()}-handoff.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNodeText('portalPostPayStatus', `Handoff bundle downloaded for ${orderId}.`);
  } catch (_err) {
    setNodeText('portalPostPayStatus', 'Unable to download handoff bundle.');
  } finally {
    if (triggerBtn) triggerBtn.disabled = false;
  }
}

async function syncServerOrders() {
  try {
    const res = await fetch('/api/orders', {
      method: 'GET',
      credentials: 'same-origin',
      headers: getPortalAuthHeaders()
    });
    if (!res.ok) return;
    const json = await res.json().catch(() => null);
    if (json && json.ok && json.data) {
      serverOrders = Array.isArray(json.data.orders) ? json.data.orders : [];
      serverBuildSlotLocked = Boolean(json.data.buildSlotLocked);
      if (json.data.eligibleAudit) {
        portalContext = savePortalContext({ auditCreditActive: true });
        syncWithin30Switch(true);
        renderContextStrip();
        updateCreditChecker();
      }
      renderOrdersTable();
    }
  } catch (_err) {
    // Keep local preview orders visible
  }
}

function renderCartDrawer() {
  renderCartDrawerUI(cartState, {
    emptyMessage: `${CART_UI_STRINGS.emptyCartText}. Add the standalone $99.00 Sheet & Quote Audit (limit 1) or select a tool in the Catalog ($129.00–$199.00).`,
    applyFounderCredit: Boolean(portalContext.auditCreditActive),
    onToggleCredit: (nextChecked) => {
      portalContext = savePortalContext({ auditCreditActive: nextChecked });
      syncWithin30Switch(nextChecked);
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
  const orders = getMergedOrders();
  const locked = serverBuildSlotLocked || hasActiveBuildSlot(orders);

  if (slotStatus) {
    slotStatus.textContent = locked
      ? 'Build Slot: 1 Active (Locked)'
      : 'Build Slot: Open';
  }
  if (!host) return;

  if (orders.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'tsc-col-label';
    td.textContent = 'No orders recorded for this account yet.';
    tr.appendChild(td);
    host.replaceChildren(tr);
    return;
  }

  const rows = orders.map((order) => {
    const tr = document.createElement('tr');
    const orderStatus = order.status || order.state || 'pending_payment';
    const dueCents = Number.isSafeInteger(order.milestone1Cents)
      ? order.milestone1Cents
      : (Number.isSafeInteger(order.dueTodayCents) ? order.dueTodayCents : 0);
    const balCents = Number.isSafeInteger(order.balanceDueCents) ? order.balanceDueCents : 0;

    const idTd = document.createElement('td');
    idTd.className = 'tsc-sku-mono';
    idTd.textContent = order.orderId;

    const skuTd = document.createElement('td');
    const skuSpan = document.createElement('span');
    skuSpan.className = 'tsc-sku-mono';
    skuSpan.textContent = order.sku;
    skuTd.appendChild(skuSpan);

    const shopTd = document.createElement('td');
    shopTd.textContent = order.shopName || order.buyerEmail || order.contactEmail || '—';

    const stateTd = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = 'status-pill';
    pill.textContent = orderStatus;
    stateTd.appendChild(pill);

    const dueTd = document.createElement('td');
    dueTd.className = 'tsc-col-num tsc-tabular-nums';
    dueTd.textContent = fmtUSD(dueCents);

    const actionTd = document.createElement('td');
    const isBuild = typeof order.sku === 'string' && order.sku.startsWith('TSC-BLD-');
    const m2Url = getSafeCheckoutUrl(order.milestone2PaymentUrl);
    if (isBuild && orderStatus === CHECKOUT_STATES.HANDED_OFF && balCents === 0) {
      const zipBtn = document.createElement('button');
      zipBtn.type = 'button';
      zipBtn.setAttribute('data-btn', 'cta');
      zipBtn.textContent = 'Download .zip';
      zipBtn.addEventListener('click', () => downloadOrderHandoffZip(order.orderId, order.stripeSessionId || activeReceiptSessionId, zipBtn));
      actionTd.appendChild(zipBtn);
    } else if (order.milestone2Status === 'ACTION_REQUIRED' && m2Url) {
      const payLink = document.createElement('a');
      payLink.href = m2Url;
      payLink.rel = 'noopener noreferrer';
      payLink.setAttribute('data-btn', 'cta');
      payLink.textContent = 'Pay Balance';
      actionTd.appendChild(payLink);
    } else if (order.stripeSessionId) {
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.setAttribute('data-btn', 'nav');
      viewBtn.textContent = 'View Receipt';
      viewBtn.addEventListener('click', () => {
        const card = document.getElementById('portalReceiptCard');
        applyReceiptView(order, order.stripeSessionId, order.sku);
        if (card) {
          card.hidden = false;
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
      actionTd.appendChild(viewBtn);
    } else {
      actionTd.textContent = '—';
    }

    tr.append(idTd, skuTd, shopTd, stateTd, dueTd, actionTd);
    return tr;
  });

  host.replaceChildren(...rows);
}

function applyReceiptView(order, sessionId, querySku) {
  const ssotItem = getCatalogItemBySku((order && order.sku) || querySku || AUDIT_ITEM.sku) || AUDIT_ITEM;
  const subtotalCents = order
    ? (Number.isSafeInteger(order.subtotalCents) ? order.subtotalCents : ssotItem.amountCents)
    : ssotItem.amountCents;
  const creditAppliedCents = order && Number.isSafeInteger(order.creditAppliedCents) ? order.creditAppliedCents : 0;
  const dueTodayCents = order
    ? (Number.isSafeInteger(order.milestone1Cents) ? order.milestone1Cents : (Number.isSafeInteger(order.dueTodayCents) ? order.dueTodayCents : ssotItem.depositCents))
    : ssotItem.depositCents;
  const balanceDueCents = order && Number.isSafeInteger(order.balanceDueCents) ? order.balanceDueCents : ssotItem.balanceCents;
  const stateLabel = order
    ? (order.status || order.state || CHECKOUT_STATES.PAID)
    : CHECKOUT_STATES.PAID;
  const needsSheet = !order || (!order.attachmentName && stateLabel !== CHECKOUT_STATES.HANDED_OFF);
  const milestone2Status = (order && (order.milestone2Status || order.milestone_2_status)) || 'NONE';
  const m2Url = getSafeCheckoutUrl(order && (order.milestone2PaymentUrl || order.milestone_2_payment_url));

  activeReceiptOrderId = (order && order.orderId) || '';
  activeReceiptSessionId = sessionId || '';
  setNodeText('portalReceiptSku', (order && order.sku) || ssotItem.sku);
  setNodeText('portalReceiptStatus', stateLabel);
  setNodeText('portalReceiptMeta', `Session: ${sessionId}${activeReceiptOrderId ? ` · Order ${activeReceiptOrderId}` : ''}`);
  setNodeText('portalReceiptSubtotal', fmtUSD(subtotalCents));
  setNodeText('portalReceiptCredit', creditAppliedCents > 0 ? `-${fmtUSD(creditAppliedCents)}` : fmtUSD(0));
  setNodeText('portalReceiptDueToday', fmtUSD(dueTodayCents));
  setNodeText('portalReceiptBalance', fmtUSD(balanceDueCents));

  const m2Btn = document.getElementById('portalCompleteM2Btn');
  if (m2Btn) {
    if (milestone2Status === 'ACTION_REQUIRED' && m2Url) {
      m2Btn.setAttribute('href', m2Url);
      m2Btn.hidden = false;
    } else {
      m2Btn.removeAttribute('href');
      m2Btn.hidden = true;
    }
  }

  const zipBtn = document.getElementById('portalDownloadZipBtn');
  if (zipBtn) {
    const canDownload = Boolean(
      activeReceiptOrderId
      && String((order && order.sku) || '').startsWith('TSC-BLD-')
      && stateLabel === CHECKOUT_STATES.HANDED_OFF
      && balanceDueCents === 0
    );
    zipBtn.hidden = !canDownload;
  }

  const uploadWrap = document.getElementById('portalReceiptUploadWrap');
  if (uploadWrap) {
    uploadWrap.hidden = !needsSheet;
  }
  if (order && order.attachmentName) {
    setNodeText('portalPostPayStatus', `Sheet attached: ${order.attachmentName}`);
  } else {
    setNodeText('portalPostPayStatus', '');
  }
}

async function hydrateServerReceipt(sessionId, querySku) {
  try {
    const res = await fetch(`/api/checkout-status?session_id=${encodeURIComponent(sessionId)}`, {
      credentials: 'same-origin',
      headers: getPortalAuthHeaders()
    });
    if (!res.ok) return;
    const json = await res.json().catch(() => null);
    if (json && json.ok && json.data && json.data.order) {
      liveServerReceiptOrder = json.data.order;
      applyReceiptView(liveServerReceiptOrder, sessionId, querySku);
    }
  } catch (_err) {
    // Keep local preview receipt visible
  }
}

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

  if (params.get('checkout') === 'success') {
    cartState = clearCartState();
    renderCartDrawer();
  }

  const orders = getMergedOrders();
  let order = liveServerReceiptOrder && liveServerReceiptOrder.stripeSessionId === sessionId
    ? liveServerReceiptOrder
    : orders.find((o) => o && o.stripeSessionId === sessionId);
  if (!order && querySku) {
    order = orders.find((o) => o && o.sku === querySku);
  }

  applyReceiptView(order, sessionId, querySku);
  card.hidden = false;

  if (!liveServerReceiptOrder || liveServerReceiptOrder.stripeSessionId !== sessionId) {
    hydrateServerReceipt(sessionId, querySku);
  }
}

async function persistServerIntake(orderId, payload) {
  if (!orderId) return null;
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getPortalAuthHeaders()
      },
      body: JSON.stringify({
        action: 'save_intake',
        orderId,
        ...payload
      })
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json && json.ok && json.data && json.data.order) {
      return json.data.order;
    }
  } catch (_err) {
    // Keep local preview update intact
  }
  return null;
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
  const session = getPortalSession();
  const emailLabel = activeAccountEmail || (session && session.email) || 'Signed Out';
  const tradeLabel = portalContext.trade === 'all' ? 'All Trades' : portalContext.trade;
  const scopeLabel = portalContext.quoteScope || DEFAULT_TRADE_SCOPES[portalContext.trade] || DEFAULT_TRADE_SCOPES.all;
  const creditLabel = portalContext.auditCreditActive ? '$49.00 Founder Credit (Tools Only)' : 'Not Applied';
  setNodeText('portalCtxEmail', emailLabel);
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
    totalTd.className = 'tsc-col-num';
    const totalCell = document.createElement('span');
    totalCell.className = 'tsc-accounting-cell';
    const totalVal = document.createElement('span');
    totalVal.className = 'tsc-num-pos';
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

function getSelectedPortalPackageKey() {
  const pkgEl = document.getElementById('portalPackageSelect');
  if (!pkgEl) return 'flagship';
  if (pkgEl.tagName === 'SELECT') return pkgEl.value || 'flagship';
  const checkedBtn = pkgEl.querySelector('[role="radio"][aria-checked="true"]');
  return (checkedBtn && checkedBtn.dataset.value) || pkgEl.dataset.value || 'flagship';
}

function setSelectedPortalPackageKey(nextKey) {
  const pkgEl = document.getElementById('portalPackageSelect');
  if (!pkgEl) return;
  if (pkgEl.tagName === 'SELECT') {
    pkgEl.value = nextKey;
    return;
  }
  pkgEl.dataset.value = nextKey;
  pkgEl.querySelectorAll('[role="radio"]').forEach((btn) => {
    const active = btn.dataset.value === nextKey;
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
    btn.tabIndex = active ? 0 : -1;
    btn.classList.toggle('is-active', active);
  });
}

function syncWithin30Switch(checked) {
  const toggle = document.getElementById('portalWithin30Days');
  if (!toggle) return;
  writeSwitchState(toggle, checked);
  const badgeEl = toggle.querySelector('.tsc-toggle-card__badge');
  if (badgeEl) {
    const pkgKey = getSelectedPortalPackageKey();
    const pkg = CREDIT_ESTIMATES[pkgKey] || CREDIT_ESTIMATES.flagship;
    if (!pkg.eligible) {
      badgeEl.textContent = 'Tools only';
      badgeEl.classList.remove('is-positive');
    } else {
      badgeEl.textContent = checked ? '-$49.00' : '$0.00';
      badgeEl.classList.toggle('is-positive', checked);
    }
  }
}

function updateCreditChecker() {
  const pkgKey = getSelectedPortalPackageKey();
  const toggle = document.getElementById('portalWithin30Days');
  const addBtn = document.getElementById('portalAddPkgBtn');
  const pkg = CREDIT_ESTIMATES[pkgKey] || CREDIT_ESTIMATES.flagship;
  const applyCredit = Boolean(toggle && readSwitchState(toggle) && pkg.eligible);
  syncWithin30Switch(Boolean(toggle && readSwitchState(toggle)));
  const settlement = applyAuditCreditOutsideQuote(pkg.priceCents, FOUNDER_CREDIT_CENTS, applyCredit);

  setNodeText('portalQuoteTotal', fmtUSD(settlement.quoteTotalCents));
  setNodeText('portalCreditApplied', settlement.auditCreditAppliedCents > 0 ? `-${fmtUSD(settlement.auditCreditAppliedCents)}` : '$0.00');
  setNodeText('portalNetInvoice', fmtUSD(settlement.netInvoiceCents));
  setNodeText(
    'portalCreditStatus',
    !pkg.eligible
      ? 'Tools Only · No Credit'
      : settlement.auditCreditAppliedCents > 0
        ? `Founder Credit · -${fmtUSD(FOUNDER_CREDIT_CENTS)} (30 days)`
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
  syncWithin30Switch(Boolean(portalContext.auditCreditActive));
  syncFilterButtons();
  renderContextStrip();
  renderQuotes();
  renderOrdersTable();
  renderReceiptCard();
  updateCreditChecker();
  if (portalWorkbenchHandle && ['HVAC', 'Electrical', 'Plumbing'].includes(portalContext.trade)) {
    portalWorkbenchHandle.setTrade(portalContext.trade);
  }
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
      const pkg = CREDIT_ESTIMATES[getSelectedPortalPackageKey()] || CREDIT_ESTIMATES.flagship;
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
  if (pkgSelect) {
    if (pkgSelect.tagName === 'SELECT') {
      pkgSelect.addEventListener('change', updateCreditChecker);
    } else {
      const radios = Array.from(pkgSelect.querySelectorAll('[role="radio"]'));
      radios.forEach((btn, idx) => {
        btn.addEventListener('click', () => {
          setSelectedPortalPackageKey(btn.dataset.value || 'flagship');
          updateCreditChecker();
        });
        btn.addEventListener('keydown', (event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            event.preventDefault();
            const nextBtn = radios[(idx + 1) % radios.length];
            setSelectedPortalPackageKey(nextBtn.dataset.value || 'flagship');
            nextBtn.focus({ preventScroll: true });
            updateCreditChecker();
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            event.preventDefault();
            const prevBtn = radios[(idx - 1 + radios.length) % radios.length];
            setSelectedPortalPackageKey(prevBtn.dataset.value || 'flagship');
            prevBtn.focus({ preventScroll: true });
            updateCreditChecker();
          }
        });
      });
    }
  }
  if (within30) {
    const isSwitch = within30.getAttribute('role') === 'switch';
    within30.addEventListener(isSwitch ? 'click' : 'change', () => {
      const nextFlag = isSwitch ? !readSwitchState(within30) : Boolean(within30.checked);
      syncWithin30Switch(nextFlag);
      portalContext = savePortalContext({ auditCreditActive: nextFlag });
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
    postPayFile.addEventListener('change', async () => {
      const file = postPayFile.files && postPayFile.files[0];
      if (!file) return;
      const safeFile = scrubFormulaCell(file.name, 120);
      if (activeReceiptOrderId) {
        updateOrder(activeReceiptOrderId, { attachmentName: safeFile });
        const srvOrder = await persistServerIntake(activeReceiptOrderId, { attachmentName: safeFile });
        if (srvOrder) {
          liveServerReceiptOrder = srvOrder;
          applyReceiptView(srvOrder, activeReceiptSessionId, srvOrder.sku);
        }
        await syncServerOrders();
        renderOrdersTable();
      }
      setNodeText('portalPostPayStatus', `Sheet attached: ${safeFile}`);
    });
  }

  const intakeSaveBtn = document.getElementById('portalIntakeSaveBtn');
  if (intakeSaveBtn) {
    intakeSaveBtn.addEventListener('click', async () => {
      const tradeEl = document.getElementById('portalIntakeTrade');
      const trucksEl = document.getElementById('portalIntakeTrucks');
      const notesEl = document.getElementById('portalIntakeNotes');
      const intake = {
        trade: scrubFormulaCell(tradeEl ? tradeEl.value : '', 40),
        trucks: scrubFormulaCell(trucksEl ? trucksEl.value : '', 24),
        notes: scrubFormulaCell(notesEl ? notesEl.value : '', 160)
      };
      if (activeReceiptOrderId) {
        updateOrder(activeReceiptOrderId, { intake });
        const srvOrder = await persistServerIntake(activeReceiptOrderId, { intake });
        if (srvOrder) {
          liveServerReceiptOrder = srvOrder;
        }
        await syncServerOrders();
        renderOrdersTable();
      }
      setNodeText('portalPostPayStatus', `Intake saved${intake.trade ? ` (${intake.trade})` : ''}.`);
    });
  }

  const downloadZipBtn = document.getElementById('portalDownloadZipBtn');
  if (downloadZipBtn) {
    downloadZipBtn.addEventListener('click', () => {
      downloadOrderHandoffZip(activeReceiptOrderId, activeReceiptSessionId, downloadZipBtn);
    });
  }

  const setPwdForm = document.getElementById('portalSetPasswordForm');
  if (setPwdForm) {
    setPwdForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const inputEl = document.getElementById('portalNewPassword');
      const saveBtn = document.getElementById('portalSavePasswordBtn');
      const statusEl = document.getElementById('portalPasswordSetupStatus');
      const pwd = inputEl ? inputEl.value : '';
      if (pwd.length < 8) {
        if (statusEl) statusEl.classList.add('is-error');
        setNodeText('portalPasswordSetupStatus', 'Choose a password of at least 8 characters.');
        if (inputEl) inputEl.focus();
        return;
      }
      if (saveBtn) saveBtn.disabled = true;
      const result = await setPortalAccountPassword(pwd);
      if (saveBtn) saveBtn.disabled = false;
      if (!result.ok) {
        if (statusEl) statusEl.classList.add('is-error');
        setNodeText('portalPasswordSetupStatus', result.error);
        return;
      }
      if (statusEl) statusEl.classList.remove('is-error');
      setNodeText('portalPasswordSetupStatus', 'Client Portal password saved.');
      if (inputEl) inputEl.value = '';
      const cardEl = document.getElementById('portalPasswordSetupCard');
      if (cardEl) cardEl.hidden = true;
    });
  }

  ['lockPortalBtn', 'navLockPortalBtn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (isPortalUnlocked() || activeAccountEmail) {
        activeAccountEmail = '';
        serverOrders = [];
        serverBuildSlotLocked = false;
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
  const canvas = document.getElementById('tscPortalCanvas');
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

async function showPortalContent(session) {
  destroyPortalGateCard();
  if (session && session.email) {
    activeAccountEmail = session.email;
  }
  if (session && session.trade) {
    applyPortalContext({
      trade: session.trade,
      quoteScope: session.quoteScope,
      auditCreditActive: session.auditCreditActive
    }, true);
  } else {
    renderContextStrip();
  }
  const gateHost = document.getElementById('portalGateScreen');
  if (gateHost) {
    gateHost.hidden = true;
    gateHost.replaceChildren();
  }
  setCanvasLockedState(false);
  const workbenchHost = document.getElementById('tscWorkbenchHost');
  if (workbenchHost) {
    const params = new URLSearchParams(window.location.search);
    if (portalWorkbenchHandle) {
      portalWorkbenchHandle.destroy();
      portalWorkbenchHandle = null;
    }
    portalWorkbenchHandle = mountShopWorkbench({
      hostEl: workbenchHost,
      defaultTool: params.get('tool') || 'quote',
      defaultTrade: ['HVAC', 'Electrical', 'Plumbing'].includes(portalContext.trade) ? portalContext.trade : 'HVAC',
      routeLabel: 'Client Portal'
    });
  }
  await syncServerOrders();
  renderReceiptCard();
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

document.addEventListener('DOMContentLoaded', async () => {
  bindListeners();
  renderCartDrawer();
  applyPortalContext(portalContext, false);

  const srvSession = await fetchServerSession();
  const adminLink = document.getElementById('portalAdminLink');
  if (adminLink) {
    adminLink.hidden = !srvSession.isAdmin;
  }

  const pwdSetupCard = document.getElementById('portalPasswordSetupCard');
  if (srvSession && srvSession.buyerEmail) {
    const synced = unlockPortalSession(srvSession.buyerEmail, 'server', portalContext);
    if (pwdSetupCard) {
      pwdSetupCard.hidden = Boolean(srvSession.buyerRegistered);
    }
    await showPortalContent(synced);
  } else {
    if (isPortalUnlocked()) {
      lockPortalSession();
    }
    if (pwdSetupCard) {
      pwdSetupCard.hidden = true;
    }
    showPortalGate();
  }
});
