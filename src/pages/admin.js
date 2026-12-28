import { CHECKOUT_STATES, createEmptyCart, removeItemFromCart } from '../core/core-engine.js';
import {
  getPortalSession,
  isPortalUnlocked,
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
  setNodeText,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindCartDrawerShell
} from '../modules/dom-helpers.js';

let cartState = loadCartState();
let activeGate = null;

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
  const orders = loadOrders();
  const slotLocked = hasActiveBuildSlot(orders);
  const paidCount = orders.filter(
    (o) => o && (o.state === CHECKOUT_STATES.PAID || o.state === CHECKOUT_STATES.AWAITING_SHEET)
  ).length;
  const reviewCount = orders.filter(
    (o) => o && o.state === CHECKOUT_STATES.RECONCILIATION_REVIEW
  ).length;

  setNodeText('adminBuildSlotBadge', slotLocked ? 'Build Slot: 1 Active (Locked)' : 'Build Slot: Open');
  setNodeText('adminOrderCount', String(orders.length));
  setNodeText('adminPaidCount', String(paidCount));
  setNodeText('adminReviewCount', String(reviewCount));

  if (!body) return;
  if (orders.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 8;
    td.className = 'yr-col-label';
    td.textContent = 'No orders recorded yet.';
    tr.appendChild(td);
    body.replaceChildren(tr);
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
    const pill = document.createElement('span');
    pill.className = 'status-pill';
    pill.textContent = order.state;
    stateTd.appendChild(pill);

    const creditTd = document.createElement('td');
    creditTd.textContent = order.creditRedeemed || order.creditAppliedCents > 0
      ? `Redeemed (${fmtUSDCents(order.creditAppliedCents)})`
      : 'None';

    const paidTd = document.createElement('td');
    paidTd.className = 'yr-col-num yr-tabular-nums';
    paidTd.textContent = fmtUSDCents(order.dueTodayCents);

    const balTd = document.createElement('td');
    balTd.className = 'yr-col-num yr-tabular-nums';
    balTd.textContent = fmtUSDCents(order.balanceDueCents);

    const actTd = document.createElement('td');
    const isBuild = typeof order.sku === 'string' && order.sku.startsWith('YR-BLD-');
    if (isBuild && order.balanceDueCents > 0) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-btn', order.milestone2Invoiced ? 'nav' : 'cta');
      btn.disabled = Boolean(order.milestone2Invoiced);
      btn.textContent = order.milestone2Invoiced
        ? 'M2 Invoiced'
        : `Invoice ${fmtUSDCents(order.balanceDueCents)}`;
      btn.addEventListener('click', () => {
        updateOrder(order.orderId, { milestone2Invoiced: true });
        setNodeText(
          'adminActionStatus',
          `Milestone 2 invoice queued for ${order.orderId} (${order.sku}) — ${fmtUSDCents(order.balanceDueCents)}.`
        );
        renderAdminQueue();
      });
      actTd.appendChild(btn);
    } else {
      actTd.textContent = '—';
    }

    tr.append(idTd, skuTd, shopTd, stateTd, creditTd, paidTd, balTd, actTd);
    return tr;
  });

  body.replaceChildren(...rows);
}

function showAdminContent() {
  if (activeGate) {
    activeGate.destroy();
    activeGate = null;
  }
  const gateHost = document.getElementById('adminGateScreen');
  if (gateHost) {
    gateHost.hidden = true;
    gateHost.replaceChildren();
  }
  const canvas = document.getElementById('yrAdminCanvas');
  if (canvas) {
    canvas.hidden = false;
    canvas.classList.remove('is-locked');
    canvas.removeAttribute('aria-hidden');
  }
  renderAdminQueue();
}

function showAdminGate() {
  if (activeGate) {
    activeGate.destroy();
    activeGate = null;
  }
  const gateHost = document.getElementById('adminGateScreen');
  if (!gateHost) return;
  const card = buildAuthGateCard({
    headingText: 'Verify access to /admin',
    cancelLabel: 'Back',
    initialContext: readPortalContext(),
    onCancel: () => {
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
    },
    onAuthenticated: () => showAdminContent()
  });
  activeGate = card;
  gateHost.replaceChildren(card.element);
  gateHost.hidden = false;
  card.focusInitial();
}

document.addEventListener('DOMContentLoaded', () => {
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
  renderCartDrawer();
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeCartDrawer();
      closeMobileMenu();
    }
  });
  if (isPortalUnlocked() && getPortalSession()) {
    showAdminContent();
  } else {
    showAdminGate();
  }
});
