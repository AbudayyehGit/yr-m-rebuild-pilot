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
  isPortalUnlocked,
  lockPortalSession,
  buildAuthGateCard
} from '/auth-gate.js';

const BAG_STORAGE_KEY = 'yr_bag_v1';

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

function loadBagState() {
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

function saveBagState(bag) {
  try {
    window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify({ items: bag.items }));
  } catch (_err) {
    // Ignore storage errors in restricted frames
  }
}

let bagState = loadBagState();
let activeFilter = 'all';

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

function openBagDrawer() {
  const drawer = document.getElementById('yrBagDrawer');
  const backdrop = document.getElementById('yrBagBackdrop');
  const trigger = document.getElementById('bagTriggerBtn');
  if (drawer) drawer.hidden = false;
  if (backdrop) backdrop.hidden = false;
  if (trigger) trigger.setAttribute('aria-expanded', 'true');
}

function closeBagDrawer() {
  const drawer = document.getElementById('yrBagDrawer');
  const backdrop = document.getElementById('yrBagBackdrop');
  const trigger = document.getElementById('bagTriggerBtn');
  if (drawer) drawer.hidden = true;
  if (backdrop) backdrop.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

function renderBagDrawer() {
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
  setNodeText('yrBagDrawerSubtotal', fmtUSD(bagState.subtotalCents));

  const host = document.getElementById('yrBagItems');
  if (!host) return;
  if (bagState.items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'yr-bag-empty';
    empty.textContent = 'Your bag is empty. Add the $39 72h Sheet & Quote Audit or an eligible package to get started.';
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
    price.textContent = fmtUSD(item.priceCents * item.quantity);

    info.append(name, price);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn btn-secondary yr-bag-remove';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => {
      bagState = removeItemFromBag(bagState, item.id);
      renderBagDrawer();
    });

    row.append(info, removeBtn);
    return row;
  });
  host.replaceChildren(...rows);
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

function renderQuotes() {
  const body = document.getElementById('portalQuoteBody');
  if (!body) return;
  const visible = activeFilter === 'all'
    ? PORTAL_QUOTES
    : PORTAL_QUOTES.filter((q) => q.trade === activeFilter);

  const rows = visible.map((entry) => {
    const totals = computePortalQuote(entry);
    const tr = document.createElement('tr');

    const idTd = document.createElement('td');
    idTd.textContent = entry.id;

    const scopeTd = document.createElement('td');
    scopeTd.textContent = entry.scope;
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
      if (totals) openPdfModal(entry, totals);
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
  if (within30) within30.addEventListener('change', updateCreditChecker);

  document.querySelectorAll('[data-portal-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.getAttribute('data-portal-filter') || 'all';
      document.querySelectorAll('[data-portal-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderQuotes();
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

  const lockPortalBtn = document.getElementById('lockPortalBtn');
  if (lockPortalBtn) {
    lockPortalBtn.addEventListener('click', () => {
      lockPortalSession();
      showPortalGate();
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

let activePortalGateCard = null;

function destroyPortalGateCard() {
  if (activePortalGateCard) {
    activePortalGateCard.destroy();
    activePortalGateCard = null;
  }
}

function showPortalContent() {
  destroyPortalGateCard();
  const gateHost = document.getElementById('portalGateScreen');
  const canvas = document.getElementById('yrPortalCanvas');
  if (gateHost) {
    gateHost.hidden = true;
    gateHost.replaceChildren();
  }
  if (canvas) canvas.hidden = false;
}

function showPortalGate() {
  destroyPortalGateCard();
  const gateHost = document.getElementById('portalGateScreen');
  const canvas = document.getElementById('yrPortalCanvas');
  if (!gateHost) return;
  if (canvas) canvas.hidden = true;
  closeBagDrawer();
  closePdfModal();

  const cardHandle = buildAuthGateCard({
    headingText: 'Verify access to /portal',
    cancelLabel: 'Back to Home',
    onCancel: () => {
      window.location.assign('/');
    },
    onAuthenticated: () => {
      showPortalContent();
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
  renderQuotes();
  updateCreditChecker();
  if (isPortalUnlocked()) {
    showPortalContent();
  } else {
    showPortalGate();
  }
});
