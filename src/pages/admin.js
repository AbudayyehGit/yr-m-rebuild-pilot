import { AUDIT_ITEM, CHECKOUT_STATES, createEmptyCart, removeItemFromCart } from '../core/core-engine.js';
import {
  clearAdminSessionToken,
  fetchServerSession,
  getAdminAuthHeaders,
  logoutAdminSession,
  readPortalContext,
  savePortalContext,
  setAdminSessionToken
} from '../modules/auth-gate.js';
import {
  loadCartState,
  openCartDrawer,
  closeCartDrawer,
  renderCartDrawer as renderCartDrawerUI
} from '../modules/cart-ui.js';
import {
  fmtUSDCents,
  setNodeText,
  getSafeCheckoutUrl,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindCartDrawerShell,
  syncRobotsAndCanonicalMeta
} from '../modules/dom-helpers.js';
import { mountShopWorkbench } from '../modules/shop-workbench.js';

let cartState = loadCartState();
let serverQueueOrders = [];
let serverQueueMeta = { buildSlotLocked: false, counts: { total: 0, paid: 0, review: 0 } };
let currentSessionInfo = { stripeSandboxMode: false };
const inFlightOrderIds = new Set();
let adminWorkbenchHandle = null;

function navigateBackFromAdmin() {
  try {
    if (document.referrer) {
      const refUrl = new URL(document.referrer);
      if (refUrl.origin === window.location.origin && refUrl.pathname.replace(/\/+$/, '') !== '/admin') {
        window.location.assign(refUrl.href);
        return;
      }
    }
  } catch (_err) {
    // Fall through to home
  }
  window.location.assign('/');
}

function showFallbackPaymentUrl(url) {
  const safeUrl = getSafeCheckoutUrl(url);
  const wrap = document.getElementById('adminFallbackUrlWrap');
  const input = document.getElementById('adminFallbackUrlInput');
  if (!wrap || !input) return;
  if (!safeUrl) {
    wrap.hidden = true;
    input.value = '';
    return;
  }
  input.value = safeUrl;
  wrap.hidden = false;
}

function resetAdminWorkspaceDom() {
  serverQueueOrders = [];
  serverQueueMeta = { buildSlotLocked: false, counts: { total: 0, paid: 0, review: 0 } };
  const body = document.getElementById('adminOrdersBody');
  if (body) body.replaceChildren();
  setNodeText('adminBuildSlotBadge', 'Build Slot: Open');
  setNodeText('adminOrderCount', '0');
  setNodeText('adminPaidCount', '0');
  setNodeText('adminReviewCount', '0');
  setNodeText('adminActionStatus', '');
  showFallbackPaymentUrl('');
  const demoResultEl = document.getElementById('adminSandboxResult');
  const demoStepsEl = document.getElementById('adminSandboxSteps');
  const demoStripeLink = document.getElementById('adminSandboxStripeLink');
  const demoZipBtn = document.getElementById('adminSandboxDownloadZipBtn');
  if (demoStepsEl) demoStepsEl.replaceChildren();
  if (demoResultEl) demoResultEl.hidden = true;
  if (demoStripeLink) {
    demoStripeLink.href = '#';
    demoStripeLink.hidden = true;
  }
  if (demoZipBtn) demoZipBtn.hidden = true;
  if (adminWorkbenchHandle) {
    adminWorkbenchHandle.destroy();
    adminWorkbenchHandle = null;
  }
  const workbenchHost = document.getElementById('tscWorkbenchHost');
  if (workbenchHost) workbenchHost.replaceChildren();
}

function syncSandboxModeUi(sessionInfo = currentSessionInfo) {
  if (sessionInfo && typeof sessionInfo === 'object') {
    currentSessionInfo = { ...currentSessionInfo, ...sessionInfo };
  }
  const isSandbox = currentSessionInfo.stripeSandboxMode === true;
  const badge = document.getElementById('adminStripeModeBadge');
  const note = document.getElementById('adminSandboxNote');
  const runDemoBtn = document.getElementById('adminRunSandboxDemoBtn');
  const clearDemoBtn = document.getElementById('adminClearDemoQueueBtn');
  const hasDemoOrders = serverQueueOrders.some((order) => Boolean(order && order.isDemo));

  if (badge) {
    badge.textContent = isSandbox ? 'Stripe Sandbox (sk_test_)' : 'Live Billing Guard Active';
    badge.classList.toggle('status-pill--warn', !isSandbox);
  }
  if (note) {
    note.textContent = isSandbox
      ? 'Sandbox test key active: runs real Stripe Sandbox API calls (Customer → Audit → Checkout Session → Milestone 1 Deposit + Credit → Milestone 2 Capture → Handoff .zip).'
      : 'Live Stripe billing is active, so automated Stripe Sandbox test charges are paused to prevent live charges. Load Sample Orders to test queue & handoff controls without charging Stripe, or switch to a sk_test_... key to run live API sandbox cycles.';
  }
  if (runDemoBtn) {
    runDemoBtn.disabled = !isSandbox;
    runDemoBtn.textContent = isSandbox ? 'Run Full Sandbox Cycle' : 'Sandbox Key Required (sk_test_)';
  }
  if (clearDemoBtn) {
    clearDemoBtn.hidden = !hasDemoOrders;
  }
}

async function handleUnauthorizedResponse() {
  clearAdminSessionToken();
  resetAdminWorkspaceDom();
  const info = await fetchServerSession();
  showAdminGate(info, 'Admin session expired or could not be verified. Sign in again to continue.');
}

async function fetchAdminQueue() {
  try {
    const res = await fetch('/api/orders?scope=all', {
      method: 'GET',
      credentials: 'same-origin',
      headers: getAdminAuthHeaders()
    });
    const json = await res.json().catch(() => null);
    if (res.status === 401 || res.status === 403) {
      return { ok: false, unauthorized: true };
    }
    if (res.ok && json && json.ok && json.data) {
      serverQueueOrders = Array.isArray(json.data.orders) ? json.data.orders : [];
      serverQueueMeta = {
        buildSlotLocked: Boolean(json.data.buildSlotLocked),
        counts: json.data.counts || { total: serverQueueOrders.length, paid: 0, review: 0 }
      };
      renderAdminQueue();
      syncSandboxModeUi();
      return { ok: true };
    }
    setNodeText('adminActionStatus', (json && json.error && json.error.message) || 'Unable to load server order queue.');
    return { ok: false, unauthorized: false };
  } catch (_err) {
    setNodeText('adminActionStatus', 'Unable to load server order queue.');
    return { ok: false, unauthorized: false };
  }
}

async function refreshAdminQueueOrLock() {
  const result = await fetchAdminQueue();
  if (result.unauthorized) {
    await handleUnauthorizedResponse();
    return false;
  }
  return result.ok;
}

async function runOrderAction(orderId, action, triggerBtn, successMsg) {
  if (!orderId || inFlightOrderIds.has(orderId)) return;
  inFlightOrderIds.add(orderId);
  if (triggerBtn) triggerBtn.disabled = true;
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders()
      },
      body: JSON.stringify({ orderId, action })
    });
    if (res.status === 401 || res.status === 403) {
      await handleUnauthorizedResponse();
      return;
    }
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || !json.ok) {
      const msg = (json && json.error && json.error.message) || 'Admin action failed.';
      setNodeText('adminActionStatus', msg);
      return;
    }
    setNodeText('adminActionStatus', successMsg);
    await refreshAdminQueueOrLock();
  } catch (_err) {
    setNodeText('adminActionStatus', 'Network error while updating order.');
  } finally {
    inFlightOrderIds.delete(orderId);
    renderAdminQueue();
  }
}

async function runQueueSeedAction(action, triggerBtn, successMsg) {
  if (triggerBtn) triggerBtn.disabled = true;
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders()
      },
      body: JSON.stringify({ action })
    });
    if (res.status === 401 || res.status === 403) {
      await handleUnauthorizedResponse();
      return;
    }
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || !json.ok) {
      setNodeText('adminActionStatus', (json && json.error && json.error.message) || 'Queue sample action failed.');
      return;
    }
    setNodeText('adminActionStatus', successMsg);
    await refreshAdminQueueOrLock();
  } catch (_err) {
    setNodeText('adminActionStatus', 'Network error while updating sample queue orders.');
  } finally {
    if (triggerBtn) triggerBtn.disabled = false;
  }
}

async function handleCaptureMilestone2(order, triggerBtn) {
  if (!order || inFlightOrderIds.has(order.orderId)) return;
  inFlightOrderIds.add(order.orderId);
  triggerBtn.disabled = true;
  triggerBtn.textContent = 'Capturing...';
  try {
    const res = await fetch('/api/charge-milestone-2', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders()
      },
      body: JSON.stringify({ orderId: order.orderId })
    });
    if (res.status === 401 || res.status === 403) {
      await handleUnauthorizedResponse();
      return;
    }
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || !json.ok) {
      const msg = (json && json.error && json.error.message) || 'Milestone 2 capture could not be completed.';
      setNodeText('adminActionStatus', msg);
      return;
    }
    const status = json.status || (json.data && json.data.status);
    if (status === 'succeeded') {
      showFallbackPaymentUrl('');
      setNodeText('adminActionStatus', `Milestone 2 captured for ${order.orderId}. Handoff .zip unlocked.`);
    } else if (status === 'action_required') {
      const paymentUrl = json.paymentUrl || (json.data && json.data.paymentUrl) || '';
      showFallbackPaymentUrl(paymentUrl);
      setNodeText('adminActionStatus', `Action required for ${order.orderId}. Copy the fallback payment URL below for the buyer.`);
    }
    await refreshAdminQueueOrLock();
  } catch (_err) {
    setNodeText('adminActionStatus', 'Network error while capturing Milestone 2.');
  } finally {
    inFlightOrderIds.delete(order.orderId);
    renderAdminQueue();
  }
}

async function handlePreviewHandoffZip(order, triggerBtn) {
  if (!order) return;
  triggerBtn.disabled = true;
  try {
    const res = await fetch(`/api/handoff-zip?orderId=${encodeURIComponent(order.orderId)}`, {
      credentials: 'same-origin',
      headers: getAdminAuthHeaders()
    });
    if (res.status === 401 || res.status === 403) {
      await handleUnauthorizedResponse();
      return;
    }
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      setNodeText('adminActionStatus', (errJson && errJson.error && errJson.error.message) || 'Handoff .zip unavailable.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trueshopcalc-${order.orderId.toLowerCase()}-handoff.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNodeText('adminActionStatus', `Downloaded handoff preview for ${order.orderId}.`);
  } catch (_err) {
    setNodeText('adminActionStatus', 'Unable to preview handoff .zip.');
  } finally {
    triggerBtn.disabled = false;
  }
}

function renderCartDrawer() {
  renderCartDrawerUI(cartState, {
    applyFounderCredit: Boolean(readPortalContext().auditCreditActive),
    onToggleCredit: (nextChecked) => {
      savePortalContext({ auditCreditActive: nextChecked });
      renderCartDrawer();
    },
    onRemove: (itemId) => {
      cartState = removeItemFromCart(cartState, itemId);
      renderCartDrawer();
    }
  });
}

function renderAdminQueue() {
  const body = document.getElementById('adminOrdersBody');
  const params = new URLSearchParams(window.location.search);
  if (params.get('view') === 'pm') {
    setNodeText('adminViewTag', 'Admin · PM View (?view=pm)');
  }

  setNodeText('adminBuildSlotBadge', serverQueueMeta.buildSlotLocked ? 'Build Slot: 1 Active (Locked)' : 'Build Slot: Open');
  setNodeText('adminOrderCount', String(serverQueueMeta.counts.total));
  setNodeText('adminPaidCount', String(serverQueueMeta.counts.paid));
  setNodeText('adminReviewCount', String(serverQueueMeta.counts.review));

  if (!body) return;
  if (serverQueueOrders.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 9;
    td.className = 'tsc-col-label';
    td.textContent = 'No server orders recorded yet. Complete a Stripe checkout or click Load Sample Orders below.';
    tr.appendChild(td);
    body.replaceChildren(tr);
    return;
  }

  const rows = serverQueueOrders.map((order) => {
    const tr = document.createElement('tr');
    const orderStatus = order.status || order.state || 'pending_payment';
    const isBuild = typeof order.sku === 'string' && order.sku.startsWith('TSC-BLD-');
    const isAudit = order.sku === AUDIT_ITEM.sku;

    const idTd = document.createElement('td');
    idTd.className = 'tsc-sku-mono';
    idTd.textContent = order.orderId;

    const skuTd = document.createElement('td');
    const skuSpan = document.createElement('span');
    skuSpan.className = 'tsc-sku-mono';
    skuSpan.textContent = order.sku;
    skuTd.appendChild(skuSpan);

    const piTd = document.createElement('td');
    piTd.className = 'tsc-sku-mono';
    piTd.textContent = order.stripePaymentIntentId || order.stripeSessionId || '—';

    const shopTd = document.createElement('td');
    shopTd.textContent = [order.shopName, order.buyerEmail].filter(Boolean).join(' · ') || '—';

    const stateTd = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = 'status-pill';
    pill.textContent = orderStatus;
    stateTd.appendChild(pill);

    const creditTd = document.createElement('td');
    if (isAudit) {
      const ext = order.creditExtendedDays > 0 ? ` (+${order.creditExtendedDays}d)` : '';
      creditTd.textContent = `${order.creditStatus || 'ACTIVE'}${ext}`;
    } else if (order.creditAppliedCents > 0) {
      creditTd.textContent = `Applied (${fmtUSDCents(order.creditAppliedCents)})`;
    } else {
      creditTd.textContent = 'None';
    }

    const paidTd = document.createElement('td');
    paidTd.className = 'tsc-col-num tsc-tabular-nums';
    paidTd.textContent = fmtUSDCents(order.milestone1Cents || order.dueTodayCents || 0);

    const balTd = document.createElement('td');
    balTd.className = 'tsc-col-num tsc-tabular-nums';
    balTd.textContent = fmtUSDCents(order.balanceDueCents || 0);

    const actTd = document.createElement('td');
    const btnWrap = document.createElement('div');
    btnWrap.className = 'cta-row';

    if (isBuild && orderStatus === CHECKOUT_STATES.READY_FOR_HANDOFF && order.balanceDueCents > 0) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-btn', 'cta');
      btn.disabled = inFlightOrderIds.has(order.orderId);
      btn.textContent = 'Capture Milestone 2 & Unlock Handoff';
      btn.addEventListener('click', () => handleCaptureMilestone2(order, btn));
      btnWrap.appendChild(btn);
    } else if (isBuild && orderStatus === CHECKOUT_STATES.HANDED_OFF && order.balanceDueCents === 0) {
      const zipBtn = document.createElement('button');
      zipBtn.type = 'button';
      zipBtn.setAttribute('data-btn', 'nav');
      zipBtn.textContent = 'Preview Handoff .zip';
      zipBtn.addEventListener('click', () => handlePreviewHandoffZip(order, zipBtn));
      btnWrap.appendChild(zipBtn);
    } else if (isBuild && orderStatus !== CHECKOUT_STATES.HANDED_OFF && orderStatus !== CHECKOUT_STATES.REFUNDED) {
      const readyBtn = document.createElement('button');
      readyBtn.type = 'button';
      readyBtn.setAttribute('data-btn', 'nav');
      readyBtn.disabled = inFlightOrderIds.has(order.orderId);
      readyBtn.textContent = 'Mark Ready';
      readyBtn.addEventListener('click', () => runOrderAction(
        order.orderId,
        'mark_ready',
        readyBtn,
        `Order ${order.orderId} marked READY_FOR_HANDOFF.`
      ));
      btnWrap.appendChild(readyBtn);
    }

    if (isBuild && order.milestone2PaymentUrl) {
      const urlBtn = document.createElement('button');
      urlBtn.type = 'button';
      urlBtn.setAttribute('data-btn', 'nav');
      urlBtn.textContent = 'Show Payment URL';
      urlBtn.addEventListener('click', () => showFallbackPaymentUrl(order.milestone2PaymentUrl));
      btnWrap.appendChild(urlBtn);
    }

    if (isAudit) {
      const extBtn = document.createElement('button');
      extBtn.type = 'button';
      extBtn.setAttribute('data-btn', 'nav');
      extBtn.disabled = inFlightOrderIds.has(order.orderId);
      extBtn.textContent = '+14d Credit';
      extBtn.addEventListener('click', () => runOrderAction(
        order.orderId,
        'extend_audit_credit',
        extBtn,
        `Extended Audit credit window for ${order.orderId} by +14 days.`
      ));
      btnWrap.appendChild(extBtn);

      if (orderStatus !== 'DELIVERED') {
        const delivBtn = document.createElement('button');
        delivBtn.type = 'button';
        delivBtn.setAttribute('data-btn', 'nav');
        delivBtn.disabled = inFlightOrderIds.has(order.orderId);
        delivBtn.textContent = 'Mark Delivered';
        delivBtn.addEventListener('click', () => runOrderAction(
          order.orderId,
          'mark_delivered',
          delivBtn,
          `Audit ${order.orderId} marked DELIVERED.`
        ));
        btnWrap.appendChild(delivBtn);
      }
    }

    if (btnWrap.childNodes.length > 0) {
      actTd.appendChild(btnWrap);
    } else {
      actTd.textContent = '—';
    }

    tr.append(idTd, skuTd, piTd, shopTd, stateTd, creditTd, paidTd, balTd, actTd);
    return tr;
  });

  body.replaceChildren(...rows);
}

async function showAdminContent() {
  syncRobotsAndCanonicalMeta({ isPmView: true });
  const result = await fetchAdminQueue();
  if (result.unauthorized) {
    clearAdminSessionToken();
    const info = await fetchServerSession();
    showAdminGate(info, 'Session verification could not be confirmed. Please sign in again.');
    return false;
  }
  const gateHost = document.getElementById('adminGateScreen');
  if (gateHost) {
    gateHost.hidden = true;
    gateHost.replaceChildren();
  }
  const canvas = document.getElementById('tscAdminCanvas');
  if (canvas) {
    canvas.hidden = false;
    canvas.classList.remove('is-locked');
    canvas.removeAttribute('aria-hidden');
  }
  const workbenchHost = document.getElementById('tscWorkbenchHost');
  if (workbenchHost) {
    const params = new URLSearchParams(window.location.search);
    const isPm = params.get('view') === 'pm';
    if (adminWorkbenchHandle) {
      adminWorkbenchHandle.destroy();
      adminWorkbenchHandle = null;
    }
    adminWorkbenchHandle = mountShopWorkbench({
      hostEl: workbenchHost,
      defaultTool: params.get('tool') || (isPm ? 'dispatch' : 'quote'),
      defaultTrade: 'HVAC',
      routeLabel: isPm ? 'Admin PM Queue (?view=pm)' : 'Admin Operations'
    });
  }
  syncSandboxModeUi();
  return true;
}

function showAdminGate(sessionInfo, noticeMessage = '') {
  syncRobotsAndCanonicalMeta({ isPmView: true });
  if (sessionInfo && typeof sessionInfo === 'object') {
    currentSessionInfo = { ...currentSessionInfo, ...sessionInfo };
  }
  const gateHost = document.getElementById('adminGateScreen');
  const canvas = document.getElementById('tscAdminCanvas');
  if (canvas) {
    canvas.hidden = true;
    canvas.classList.add('is-locked');
    canvas.setAttribute('aria-hidden', 'true');
  }
  if (!gateHost) return;

  const needsSetup = Boolean(!sessionInfo.adminSecretConfigured && !sessionInfo.adminClaimed);

  const wrapper = document.createElement('div');
  wrapper.className = 'portal-gate-scrim-inner';

  const card = document.createElement('div');
  card.className = 'modal-card auth-gate-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'adminGateTitle');

  const eyebrow = document.createElement('div');
  eyebrow.className = 'sec-tag';
  eyebrow.textContent = needsSetup ? 'First-Run Admin Setup' : 'Server-Verified Admin Access';

  const title = document.createElement('h3');
  title.id = 'adminGateTitle';
  title.textContent = needsSetup ? 'Set Admin Password for /admin' : 'Sign in to /admin';

  const desc = document.createElement('p');
  desc.className = 'auth-gate-desc';
  desc.textContent = needsSetup
    ? 'No environment admin password is configured yet. Set a password (8+ characters) to claim /admin in this runtime.'
    : 'Enter your configured admin password or token to unlock the build queue and Milestone 2 billing.';

  const form = document.createElement('form');
  form.className = 'auth-gate-form';
  form.setAttribute('novalidate', 'novalidate');

  const fieldGroup = document.createElement('div');
  fieldGroup.className = 'field-group';
  const label = document.createElement('label');
  label.setAttribute('for', 'adminGatePassword');
  label.textContent = needsSetup ? 'Choose Admin Password (8+ characters)' : 'Admin Password / Token';
  const input = document.createElement('input');
  input.id = 'adminGatePassword';
  input.type = 'password';
  input.autocomplete = needsSetup ? 'new-password' : 'current-password';
  input.placeholder = needsSetup ? 'Enter at least 8 characters' : 'Enter admin password';
  fieldGroup.append(label, input);

  const errorEl = document.createElement('p');
  errorEl.className = 'auth-error';
  errorEl.setAttribute('role', 'alert');
  const initialNotice = noticeMessage || (sessionInfo && sessionInfo.setupNotice) || '';
  if (initialNotice) {
    errorEl.textContent = initialNotice;
    errorEl.hidden = false;
  } else {
    errorEl.hidden = true;
  }

  const actions = document.createElement('div');
  actions.className = 'auth-gate-actions';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.setAttribute('data-btn', 'nav');
  backBtn.textContent = 'Back';
  backBtn.addEventListener('click', navigateBackFromAdmin);

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.setAttribute('data-btn', 'cta');
  submitBtn.textContent = needsSetup ? 'Claim & Open /admin' : 'Verify & Open /admin';

  actions.append(backBtn, submitBtn);
  form.append(fieldGroup, errorEl, actions);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = input.value.trim();
    if (!password) {
      errorEl.textContent = 'Enter a password to continue.';
      errorEl.hidden = false;
      input.focus();
      return;
    }
    if (needsSetup && password.length < 8) {
      errorEl.textContent = 'Choose an admin password of at least 8 characters.';
      errorEl.hidden = false;
      input.focus();
      return;
    }
    errorEl.hidden = true;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Verifying...';
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify(needsSetup
          ? { action: 'admin_claim', password }
          : { action: 'admin_login', secret: password })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || !json.ok) {
        errorEl.textContent = (json && json.error && json.error.message) || 'Invalid admin credentials.';
        errorEl.hidden = false;
        input.focus();
        return;
      }
      if (json.data && json.data.adminToken) {
        setAdminSessionToken(json.data.adminToken);
      }
      const opened = await showAdminContent();
      if (opened) {
        const refreshed = await fetchServerSession();
        syncSandboxModeUi(refreshed);
      }
    } catch (_err) {
      errorEl.textContent = 'Unable to verify admin session right now.';
      errorEl.hidden = false;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = needsSetup ? 'Claim & Open /admin' : 'Verify & Open /admin';
    }
  });

  card.append(eyebrow, title, desc, form);
  wrapper.appendChild(card);
  gateHost.replaceChildren(wrapper);
  gateHost.hidden = false;
  input.focus();
}

document.addEventListener('DOMContentLoaded', async () => {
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

  const refreshBtn = document.getElementById('adminRefreshBtn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      setNodeText('adminActionStatus', '');
      refreshAdminQueueOrLock();
    });
  }

  const lockBtn = document.getElementById('adminLockBtn');
  if (lockBtn) {
    lockBtn.addEventListener('click', async () => {
      await logoutAdminSession();
      resetAdminWorkspaceDom();
      const info = await fetchServerSession();
      showAdminGate(info);
    });
  }

  const copyBtn = document.getElementById('adminCopyFallbackBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const input = document.getElementById('adminFallbackUrlInput');
      if (!input || !input.value) return;
      try {
        await navigator.clipboard.writeText(input.value);
        setNodeText('adminActionStatus', 'Fallback payment URL copied to clipboard.');
      } catch (_err) {
        input.select();
        setNodeText('adminActionStatus', 'Select and copy the fallback payment URL above.');
      }
    });
  }

  const seedDemoBtn = document.getElementById('adminSeedDemoQueueBtn');
  if (seedDemoBtn) {
    seedDemoBtn.addEventListener('click', () => runQueueSeedAction(
      'seed_demo_orders',
      seedDemoBtn,
      'Loaded 3 sample queue orders (Audit, Active Build, and Handed Off Build with downloadable handoff .zip).'
    ));
  }

  const clearDemoBtn = document.getElementById('adminClearDemoQueueBtn');
  if (clearDemoBtn) {
    clearDemoBtn.addEventListener('click', () => runQueueSeedAction(
      'clear_demo_orders',
      clearDemoBtn,
      'Cleared sample queue orders.'
    ));
  }

  let lastSandboxBuildOrder = null;
  const runDemoBtn = document.getElementById('adminRunSandboxDemoBtn');
  const demoResultEl = document.getElementById('adminSandboxResult');
  const demoStepsEl = document.getElementById('adminSandboxSteps');
  const demoStripeLink = document.getElementById('adminSandboxStripeLink');
  const demoZipBtn = document.getElementById('adminSandboxDownloadZipBtn');

  if (demoZipBtn) {
    demoZipBtn.addEventListener('click', () => {
      if (lastSandboxBuildOrder) {
        handlePreviewHandoffZip(lastSandboxBuildOrder, demoZipBtn);
      }
    });
  }

  if (runDemoBtn) {
    runDemoBtn.addEventListener('click', async () => {
      runDemoBtn.disabled = true;
      runDemoBtn.textContent = 'Running Stripe Sandbox Cycle...';
      setNodeText('adminActionStatus', 'Executing full-cycle Stripe Sandbox checkout & Milestone 2 capture...');
      try {
        const res = await fetch('/api/sandbox-demo', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...getAdminAuthHeaders()
          },
          body: JSON.stringify({})
        });
        const json = await res.json().catch(() => null);
        if (res.status === 401 || (res.status === 403 && !(json && json.error && json.error.code === 'SANDBOX_ONLY'))) {
          await handleUnauthorizedResponse();
          return;
        }
        const steps = (json && json.data && Array.isArray(json.data.steps)) ? json.data.steps : [];
        if (demoStepsEl && steps.length > 0) {
          const items = steps.map((s) => {
            const li = document.createElement('li');
            li.className = 'sandbox-step-row';
            const titleEl = document.createElement('strong');
            titleEl.textContent = `${s.step}. ${s.label}`;
            const metaEl = document.createElement('span');
            metaEl.className = 'tsc-sku-mono';
            const amt = typeof s.amountCents === 'number' ? ` · ${fmtUSDCents(s.amountCents)}` : '';
            metaEl.textContent = [s.stripeId || '', amt ? amt.slice(3) : '', s.detail || ''].filter(Boolean).join(' · ');
            li.append(titleEl, metaEl);
            return li;
          });
          demoStepsEl.replaceChildren(...items);
          if (demoResultEl) demoResultEl.hidden = false;
        }
        if (!res.ok || !json || !json.ok) {
          const msg = (json && json.error && json.error.message) || 'Sandbox checkout cycle failed.';
          setNodeText('adminActionStatus', msg);
          return;
        }
        lastSandboxBuildOrder = json.data.buildOrder || null;
        const safeStripeUrl = getSafeCheckoutUrl(json.data.checkoutUrl || '');
        if (demoStripeLink) {
          if (safeStripeUrl) {
            demoStripeLink.href = safeStripeUrl;
            demoStripeLink.hidden = false;
          } else {
            demoStripeLink.hidden = true;
          }
        }
        if (demoZipBtn) {
          demoZipBtn.hidden = !lastSandboxBuildOrder;
        }
        setNodeText(
          'adminActionStatus',
          `Full Stripe Sandbox cycle succeeded: Audit ${json.data.auditOrder.orderId} + Build ${json.data.buildOrder.orderId} settled and handoff .zip verified.`
        );
        await refreshAdminQueueOrLock();
      } catch (_err) {
        setNodeText('adminActionStatus', 'Network error while running Stripe Sandbox demonstration.');
      } finally {
        syncSandboxModeUi();
      }
    });
  }

  renderCartDrawer();
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeCartDrawer();
      closeMobileMenu();
    }
  });

  syncRobotsAndCanonicalMeta({ isPmView: true });
  const sessionInfo = await fetchServerSession();
  syncSandboxModeUi(sessionInfo);
  if (sessionInfo.isAdmin) {
    await showAdminContent();
  } else {
    showAdminGate(sessionInfo);
  }
});
