import { createEmptyBag, addItemToBag, computeBuildBundleSummary } from '../core/core-engine.js';
import { readPortalContext, savePortalContext } from './auth-gate.js';
import { fmtUSDCents } from './dom-helpers.js';

export const BAG_STORAGE_KEY = 'yr_bag_v1';

const formatBagUSD = fmtUSDCents;

export function loadBagState() {
  try {
    const raw = window.localStorage.getItem(BAG_STORAGE_KEY);
    if (!raw) return createEmptyBag();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return createEmptyBag();
    let rebuilt = createEmptyBag();
    for (const entry of parsed.items) {
      if (!entry || typeof entry.id !== 'string' || typeof entry.name !== 'string') continue;
      if (!Number.isSafeInteger(entry.priceCents) || entry.priceCents < 0) continue;
      const qty = Number.isSafeInteger(entry.quantity) && entry.quantity > 0 ? Math.min(entry.quantity, 50) : 1;
      for (let i = 0; i < qty; i += 1) {
        rebuilt = addItemToBag(rebuilt, {
          id: entry.id,
          name: entry.name,
          priceCents: entry.priceCents,
          creditWindowDays: Number.isSafeInteger(entry.creditWindowDays) ? entry.creditWindowDays : 0,
          kind: entry.kind === 'audit' ? 'audit' : 'tool'
        });
      }
    }
    return rebuilt;
  } catch (_err) {
    return createEmptyBag();
  }
}

export function saveBagState(bag) {
  try {
    window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify({ items: bag.items }));
  } catch (_err) {
    // Ignore storage errors in restricted frames
  }
}

export function openBagDrawer() {
  const drawer = document.getElementById('yrBagDrawer');
  const backdrop = document.getElementById('yrBagBackdrop');
  const trigger = document.getElementById('bagTriggerBtn');
  if (drawer) drawer.hidden = false;
  if (backdrop) backdrop.hidden = false;
  if (trigger) trigger.setAttribute('aria-expanded', 'true');
}

export function closeBagDrawer() {
  const drawer = document.getElementById('yrBagDrawer');
  const backdrop = document.getElementById('yrBagBackdrop');
  const trigger = document.getElementById('bagTriggerBtn');
  if (drawer) drawer.hidden = true;
  if (backdrop) backdrop.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

let creditChangeHandler = null;

export function renderBagDrawer(bagState, { emptyMessage, onRemove, applyFounderCredit, onToggleCredit } = {}) {
  saveBagState(bagState);
  const creditChecked = typeof applyFounderCredit === 'boolean'
    ? applyFounderCredit
    : readPortalContext().auditCreditActive;
  const bundle = computeBuildBundleSummary(bagState.items, { applyFounderCredit: creditChecked });

  creditChangeHandler = typeof onToggleCredit === 'function' ? onToggleCredit : null;
  const creditCheckbox = document.getElementById('bagApplyCredit');
  if (creditCheckbox) {
    creditCheckbox.checked = creditChecked;
    if (creditCheckbox.dataset.bound !== '1') {
      creditCheckbox.dataset.bound = '1';
      creditCheckbox.addEventListener('change', () => {
        const nextChecked = Boolean(creditCheckbox.checked);
        savePortalContext({ auditCreditActive: nextChecked });
        if (typeof creditChangeHandler === 'function') {
          creditChangeHandler(nextChecked);
        }
      });
    }
  }

  const trigger = document.getElementById('bagTriggerBtn');
  const badge = document.getElementById('bagCountBadge');
  if (badge) {
    badge.textContent = String(bagState.itemCount);
    badge.hidden = bagState.itemCount === 0;
  }
  if (trigger) {
    trigger.setAttribute('aria-label', `Bag (${bagState.itemCount})`);
  }

  const subtotalEl = document.getElementById('yrBagDrawerSubtotal');
  if (subtotalEl) {
    subtotalEl.textContent = formatBagUSD(bundle.grandTotalCents);
  }

  const bundleHost = document.getElementById('yrBagBundleMeta');
  if (bundleHost) {
    if (bundle.rawGrandTotalCents === 0) {
      bundleHost.hidden = true;
      bundleHost.replaceChildren();
    } else {
      bundleHost.hidden = false;
      const lines = [];

      if (bundle.toolCount > 0 || bundle.auditCount > 0) {
        const rowSub = document.createElement('div');
        rowSub.className = 'bag-row';
        const kSub = document.createElement('span');
        kSub.textContent = bundle.auditCount > 0 && bundle.toolCount > 0
          ? `Purchase Subtotal (${bundle.toolCount} tools + audit)`
          : bundle.toolCount > 0
            ? `Tools Selected (${bundle.toolCount})`
            : `Sheet & Quote Audit (${bundle.auditCount})`;
        const vSub = document.createElement('span');
        vSub.textContent = formatBagUSD(bundle.rawGrandTotalCents);
        rowSub.append(kSub, vSub);
        lines.push(rowSub);
      }

      if (bundle.multiToolDiscountCents > 0) {
        const rowDisc = document.createElement('div');
        rowDisc.className = 'bag-row';
        const kDisc = document.createElement('span');
        kDisc.textContent = `Multi-tool discount (${bundle.discountBps / 100}% off total)`;
        const vDisc = document.createElement('span');
        vDisc.textContent = `-${formatBagUSD(bundle.multiToolDiscountCents)}`;
        rowDisc.append(kDisc, vDisc);
        lines.push(rowDisc);
      }

      if (bundle.toolCount > 0 && bundle.auditCreditCents > 0) {
        const rowFounder = document.createElement('div');
        rowFounder.className = 'bag-row';
        const kFounder = document.createElement('span');
        kFounder.textContent = 'Founder Credit (tools only)';
        const vFounder = document.createElement('span');
        vFounder.textContent = `-${formatBagUSD(bundle.auditCreditCents)}`;
        rowFounder.append(kFounder, vFounder);
        lines.push(rowFounder);
      }

      bundleHost.replaceChildren(...lines);
    }
  }

  const host = document.getElementById('yrBagItems');
  if (!host) return;

  if (bagState.items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'yr-bag-empty';
    empty.textContent = emptyMessage || 'Your bag is empty. Click "Select Tool" on any tool in the Catalog ($129.00–$199.00) or add the standalone $49.00 Sheet & Quote Audit.';
    host.replaceChildren(empty);
    return;
  }

  const rows = bagState.items.map((item) => {
    const row = document.createElement('div');
    row.className = 'yr-bag-item';

    const info = document.createElement('div');
    info.className = 'yr-bag-item-info';

    const name = document.createElement('div');
    name.className = 'yr-bag-item-name';
    name.textContent = item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name;

    const price = document.createElement('div');
    price.className = 'yr-bag-item-price';
    price.textContent = formatBagUSD(item.priceCents * item.quantity);

    info.append(name, price);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.setAttribute('data-btn', 'nav');
    removeBtn.className = 'yr-bag-remove';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => {
      if (typeof onRemove === 'function') onRemove(item.id);
    });

    row.append(info, removeBtn);
    return row;
  });

  host.replaceChildren(...rows);
}
