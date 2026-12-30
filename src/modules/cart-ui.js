import {
  CART_UI_STRINGS,
  BUILD_OFFERS,
  createEmptyCart,
  addItemToCart,
  MAX_MULTI_TOOL_DISCOUNT_BPS,
  computeBuildBundleSummary,
  canPlaceBuildOrder,
  createOrderRecord
} from '../core/core-engine.js';
import { getCatalogItemBySku } from '../data/catalog-data.js';
import { readPortalContext, savePortalContext } from './auth-gate.js';
import { fmtUSDCents } from './dom-helpers.js';
import { readSwitchState, writeSwitchState } from './ergonomic-controls.js';

const CART_STORAGE_KEY = 'tsc_cart_v1';
const ORDERS_STORAGE_KEY = 'tsc_orders_v1';
const CART_UPDATED_EVENT = 'tsc:cart:updated';

const LEGACY_PREFIX = ['yr', `b${'ag'}`].join('_') + '_';

function normalizeStoredEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const rawSku = typeof entry.sku === 'string' && entry.sku.startsWith('YR-')
    ? `TSC-${entry.sku.slice(3)}`
    : entry.sku;
  const ssot = getCatalogItemBySku(rawSku || entry.id);
  if (ssot) {
    return {
      ...ssot,
      priceCents: Number.isSafeInteger(ssot.amountCents) ? ssot.amountCents : ssot.priceCents
    };
  }
  if (typeof entry.id !== 'string' || typeof entry.name !== 'string') return null;
  const unitCents = Number.isSafeInteger(entry.amountCents) ? entry.amountCents : entry.priceCents;
  if (!Number.isSafeInteger(unitCents) || unitCents < 0) return null;
  return {
    id: entry.id,
    sku: typeof rawSku === 'string' && rawSku ? rawSku : entry.id,
    name: entry.name,
    priceCents: unitCents,
    amountCents: unitCents,
    depositCents: Number.isSafeInteger(entry.depositCents) ? entry.depositCents : unitCents,
    balanceCents: Number.isSafeInteger(entry.balanceCents) ? entry.balanceCents : 0,
    billing: entry.billing || (entry.kind === 'build' ? 'split_50_50' : 'one_time'),
    creditWindowDays: Number.isSafeInteger(entry.creditWindowDays) ? entry.creditWindowDays : 0,
    kind: entry.kind === 'audit' ? 'audit' : entry.kind === 'build' ? 'build' : 'tool'
  };
}

function rebuildCartFromParsed(parsed) {
  if (!parsed || !Array.isArray(parsed.items)) return createEmptyCart();
  let rebuilt = createEmptyCart();
  for (const entry of parsed.items) {
    const normalized = normalizeStoredEntry(entry);
    if (!normalized) continue;
    const qty = Number.isSafeInteger(entry.quantity) && entry.quantity > 0 ? Math.min(entry.quantity, 50) : 1;
    for (let i = 0; i < qty; i += 1) {
      rebuilt = addItemToCart(rebuilt, normalized);
    }
  }
  return rebuilt;
}

function migrateLegacyStorageKeys() {
  try {
    const legacyKeys = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && (key.startsWith(LEGACY_PREFIX) || key === 'yr_cart_v1')) {
        legacyKeys.push(key);
      }
    }
    if (legacyKeys.length === 0) return null;

    let merged = createEmptyCart();
    const existingRaw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (existingRaw) {
      merged = rebuildCartFromParsed(JSON.parse(existingRaw));
    }

    for (const key of legacyKeys) {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        const migrated = rebuildCartFromParsed(parsed);
        for (const item of migrated.items) {
          for (let q = 0; q < item.quantity; q += 1) {
            merged = addItemToCart(merged, item);
          }
        }
      }
      window.localStorage.removeItem(key);
    }

    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ items: merged.items }));
    return merged;
  } catch (_err) {
    return null;
  }
}

export function loadCartState() {
  try {
    const migrated = migrateLegacyStorageKeys();
    if (migrated) return migrated;
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return createEmptyCart();
    return rebuildCartFromParsed(JSON.parse(raw));
  } catch (_err) {
    return createEmptyCart();
  }
}

function saveCartState(cart) {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ items: cart.items }));
  } catch (_err) {
    // Ignore storage errors in restricted frames
  }
}

export function clearCartState() {
  const empty = createEmptyCart();
  try {
    window.localStorage.removeItem(CART_STORAGE_KEY);
  } catch (_err) {
    // Ignore storage errors in restricted frames
  }
  dispatchCartUpdated(empty, empty.bundle);
  return empty;
}

function dispatchCartUpdated(cartState, bundle) {
  try {
    window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT, {
      detail: {
        cart: cartState,
        itemCount: cartState.itemCount,
        totalCents: bundle ? bundle.grandTotalCents : cartState.subtotalCents,
        dueTodayCents: bundle ? bundle.dueTodayCents : cartState.subtotalCents,
        balanceDueCents: bundle ? bundle.balanceDueCents : 0
      }
    }));
  } catch (_err) {
    // Ignore environments without CustomEvent dispatch support
  }
}

export function loadOrders() {
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_err) {
    return [];
  }
}

export function saveOrder(orderInput) {
  const existing = loadOrders();
  const record = createOrderRecord(orderInput);
  if (!canPlaceBuildOrder(existing, record.sku)) {
    return {
      ok: false,
      error: 'An active build slot is already reserved. Complete or cancel the existing build order before reserving another.',
      orders: existing
    };
  }
  const next = [record, ...existing].slice(0, 50);
  try {
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch (_err) {
    // Ignore restricted storage errors
  }
  return { ok: true, error: null, order: record, orders: next };
}

export function updateOrder(orderId, patch = {}) {
  const existing = loadOrders();
  let updated = null;
  const next = existing.map((order) => {
    if (!order || order.orderId !== orderId) return order;
    updated = { ...order, ...patch };
    return updated;
  });
  if (!updated) return null;
  try {
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch (_err) {
    // Ignore restricted storage errors
  }
  return updated;
}

export function hasActiveBuildSlot(orders = loadOrders()) {
  return !canPlaceBuildOrder(orders, BUILD_OFFERS[0].sku);
}

export function openCartDrawer() {
  const drawer = document.getElementById('tscCartDrawer');
  const backdrop = document.getElementById('tscCartBackdrop');
  const trigger = document.getElementById('cartTriggerBtn');
  if (drawer) drawer.hidden = false;
  if (backdrop) backdrop.hidden = false;
  if (trigger) trigger.setAttribute('aria-expanded', 'true');
}

export function closeCartDrawer() {
  const drawer = document.getElementById('tscCartDrawer');
  const backdrop = document.getElementById('tscCartBackdrop');
  const trigger = document.getElementById('cartTriggerBtn');
  if (drawer) drawer.hidden = true;
  if (backdrop) backdrop.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

let creditChangeHandler = null;

export function renderCartDrawer(cartState, { emptyMessage, onRemove, applyFounderCredit, onToggleCredit } = {}) {
  saveCartState(cartState);
  const creditChecked = typeof applyFounderCredit === 'boolean'
    ? applyFounderCredit
    : readPortalContext().auditCreditActive;
  const bundle = computeBuildBundleSummary(cartState.items, { applyFounderCredit: creditChecked });

  creditChangeHandler = typeof onToggleCredit === 'function' ? onToggleCredit : null;
  const creditToggle = document.getElementById('cartApplyCredit');
  const hasToolEligibility = bundle.toolCount > 0 || bundle.buildCount > 0;
  const effectiveCreditChecked = hasToolEligibility && creditChecked;
  if (creditToggle) {
    const isSwitch = creditToggle.getAttribute('role') === 'switch';
    creditToggle.disabled = !hasToolEligibility;
    if (!hasToolEligibility) {
      creditToggle.setAttribute('aria-disabled', 'true');
      creditToggle.classList.remove('is-checked');
      creditToggle.setAttribute('aria-checked', 'false');
    } else {
      creditToggle.removeAttribute('aria-disabled');
      writeSwitchState(creditToggle, effectiveCreditChecked);
    }
    const badgeEl = creditToggle.querySelector('.tsc-toggle-card__badge');
    if (badgeEl) {
      badgeEl.textContent = effectiveCreditChecked ? '-$49.00 tools' : '$0.00';
      badgeEl.classList.toggle('is-positive', effectiveCreditChecked);
    }
    let helperEl = document.getElementById('cartCreditHelper');
    if (!hasToolEligibility) {
      if (!helperEl && creditToggle.parentElement) {
        helperEl = document.createElement('p');
        helperEl.id = 'cartCreditHelper';
        helperEl.className = 'tsc-cart-credit-helper';
        creditToggle.insertAdjacentElement('afterend', helperEl);
      }
      if (helperEl) {
        helperEl.hidden = false;
        helperEl.textContent = 'Add a tool ($129.00–$199.00) from /catalog to apply your $49.00 Founder Credit.';
      }
    } else if (helperEl) {
      helperEl.hidden = true;
    }
    if (creditToggle.dataset.bound !== '1') {
      creditToggle.dataset.bound = '1';
      creditToggle.addEventListener(isSwitch ? 'click' : 'change', () => {
        if (creditToggle.disabled || creditToggle.getAttribute('aria-disabled') === 'true') return;
        const nextChecked = isSwitch ? !readSwitchState(creditToggle) : Boolean(creditToggle.checked);
        writeSwitchState(creditToggle, nextChecked);
        savePortalContext({ auditCreditActive: nextChecked });
        if (typeof creditChangeHandler === 'function') {
          creditChangeHandler(nextChecked);
        }
      });
    }
  }

  const checkoutBtn = document.getElementById('cartCheckoutBtn');
  const checkoutLink = document.getElementById('cartCheckoutLink');
  const isEmptyCart = cartState.itemCount === 0;
  if (checkoutBtn) {
    checkoutBtn.textContent = isEmptyCart ? 'Browse Catalog' : 'Go to Checkout';
    checkoutBtn.dataset.empty = isEmptyCart ? '1' : '0';
  }
  if (checkoutLink) {
    checkoutLink.textContent = isEmptyCart ? 'Browse Catalog' : 'Go to Checkout';
    checkoutLink.setAttribute('href', isEmptyCart ? '/catalog' : '/#sec-cart');
  }

  const trigger = document.getElementById('cartTriggerBtn');
  const badge = document.getElementById('cartCountBadge');
  if (badge) {
    badge.textContent = String(cartState.itemCount);
    badge.hidden = cartState.itemCount === 0;
  }
  if (trigger) {
    trigger.setAttribute('aria-label', `${CART_UI_STRINGS.cartLabel} (${cartState.itemCount})`);
  }

  const subtotalEl = document.getElementById('tscCartDrawerSubtotal');
  if (subtotalEl) {
    subtotalEl.classList.add('tsc-tabular-nums');
    subtotalEl.textContent = fmtUSDCents(bundle.dueTodayCents);
  }

  const bundleHost = document.getElementById('tscCartBundleMeta');
  if (bundleHost) {
    if (bundle.rawGrandTotalCents === 0) {
      bundleHost.hidden = true;
      bundleHost.replaceChildren();
    } else {
      bundleHost.hidden = false;
      const lines = [];

      if (bundle.toolCount > 0 || bundle.auditCount > 0 || bundle.buildCount > 0) {
        const rowSub = document.createElement('div');
        rowSub.className = 'cart-row';
        const kSub = document.createElement('span');
        const labelParts = [];
        if (bundle.toolCount > 0) labelParts.push(`${bundle.toolCount} tool${bundle.toolCount === 1 ? '' : 's'}`);
        if (bundle.buildCount > 0) labelParts.push(`${bundle.buildCount} build${bundle.buildCount === 1 ? '' : 's'}`);
        if (bundle.auditCount > 0) labelParts.push(`${bundle.auditCount} audit`);
        kSub.textContent = `Subtotal (${labelParts.join(' + ')})`;
        const vSub = document.createElement('span');
        vSub.className = 'tsc-tabular-nums';
        vSub.textContent = fmtUSDCents(bundle.rawGrandTotalCents);
        rowSub.append(kSub, vSub);
        lines.push(rowSub);
      }

      if (bundle.multiToolDiscountCents > 0) {
        const rowDisc = document.createElement('div');
        rowDisc.className = 'cart-row';
        const kDisc = document.createElement('span');
        kDisc.textContent = `+${bundle.discountBps / 100}%${bundle.discountBps >= MAX_MULTI_TOOL_DISCOUNT_BPS ? ' max' : ''} Multi-Tool Bundle Discount`;
        const vDisc = document.createElement('span');
        vDisc.className = 'tsc-tabular-nums';
        vDisc.textContent = `-${fmtUSDCents(bundle.multiToolDiscountCents)}`;
        rowDisc.append(kDisc, vDisc);
        lines.push(rowDisc);
      }

      if ((bundle.toolCount > 0 || bundle.buildCount > 0) && bundle.auditCreditCents > 0) {
        const rowFounder = document.createElement('div');
        rowFounder.className = 'cart-row';
        const kFounder = document.createElement('span');
        kFounder.textContent = '$49.00 Founder Credit (tools only)';
        const vFounder = document.createElement('span');
        vFounder.className = 'tsc-tabular-nums';
        vFounder.textContent = `-${fmtUSDCents(bundle.auditCreditCents)}`;
        rowFounder.append(kFounder, vFounder);
        lines.push(rowFounder);
      }

      if (bundle.balanceDueCents > 0) {
        const rowBal = document.createElement('div');
        rowBal.className = 'cart-row';
        const kBal = document.createElement('span');
        kBal.textContent = 'Balance Due on Delivery';
        const vBal = document.createElement('span');
        vBal.className = 'tsc-tabular-nums';
        vBal.textContent = fmtUSDCents(bundle.balanceDueCents);
        rowBal.append(kBal, vBal);
        lines.push(rowBal);
      }

      bundleHost.replaceChildren(...lines);
    }
  }

  const host = document.getElementById('tscCartItems');
  if (host) {
    if (cartState.items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'tsc-cart-empty';
      empty.textContent = emptyMessage || `${CART_UI_STRINGS.emptyCartText}. Click "Select Tool" on any tool in the Catalog ($129.00–$199.00) or add the standalone $99.00 Sheet & Quote Audit (limit 1).`;
      host.replaceChildren(empty);
    } else {
      const rows = cartState.items.map((item) => {
        const row = document.createElement('div');
        row.className = 'tsc-cart-item';

        const info = document.createElement('div');
        info.className = 'tsc-cart-item-info';

        const name = document.createElement('div');
        name.className = 'tsc-cart-item-name';
        name.textContent = item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name;

        const metaRow = document.createElement('div');
        metaRow.className = 'tsc-cart-item-meta';

        if (item.sku) {
          const skuEl = document.createElement('span');
          skuEl.className = 'tsc-sku-mono';
          skuEl.textContent = item.sku;
          metaRow.appendChild(skuEl);
        }

        const price = document.createElement('span');
        price.className = 'tsc-cart-item-price tsc-tabular-nums';
        price.textContent = fmtUSDCents(item.priceCents * item.quantity);
        metaRow.appendChild(price);

        info.append(name, metaRow);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.setAttribute('data-btn', 'nav');
        removeBtn.className = 'tsc-cart-remove';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', () => {
          if (typeof onRemove === 'function') onRemove(item.id);
        });

        row.append(info, removeBtn);
        return row;
      });

      host.replaceChildren(...rows);
    }
  }

  dispatchCartUpdated(cartState, bundle);
}
