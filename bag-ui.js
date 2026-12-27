import { createEmptyBag, addItemToBag } from '/src/core-engine.js';

export const BAG_STORAGE_KEY = 'yr_bag_v1';

export function formatBagUSD(cents) {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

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
          creditWindowDays: Number.isSafeInteger(entry.creditWindowDays) ? entry.creditWindowDays : 0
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

export function renderBagDrawer(bagState, { emptyMessage, onRemove } = {}) {
  saveBagState(bagState);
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
    subtotalEl.textContent = formatBagUSD(bagState.subtotalCents);
  }

  const host = document.getElementById('yrBagItems');
  if (!host) return;

  if (bagState.items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'yr-bag-empty';
    empty.textContent = emptyMessage || 'Your bag is empty. Add the $39 72h Sheet & Quote Audit or a trade tool to get started.';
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
    removeBtn.className = 'btn btn-secondary yr-bag-remove';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => {
      if (typeof onRemove === 'function') onRemove(item.id);
    });

    row.append(info, removeBtn);
    return row;
  });

  host.replaceChildren(...rows);
}
