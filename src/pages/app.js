// TrueShopCalc — Landing & Trade Hub Route Controller
// AI_ENABLED = false | Unified 3-Tool Shop Workbench & Catalog Directory Links

import {
  DEFAULT_TAX_BPS,
  CART_UI_STRINGS,
  AUDIT_ITEM,
  CHECKOUT_STATES,
  transitionCheckoutState,
  computeTaxCents,
  computeCheckoutOrderTotals,
  createEmptyCart,
  addItemToCart,
  removeItemFromCart
} from '../core/core-engine.js';
import { TOOL_CATALOG, getCatalogItemBySku } from '../data/catalog-data.js';
import {
  loadCartState,
  openCartDrawer,
  closeCartDrawer,
  renderCartDrawer as renderCartDrawerUI,
  saveOrder
} from '../modules/cart-ui.js';
import {
  fetchServerSession,
  getPortalAuthHeaders,
  lockPortalSession,
  loginPortalAccount,
  readPortalContext,
  savePortalContext,
  setPortalSessionToken,
  unlockPortalSession
} from '../modules/auth-gate.js';
import {
  fmtUSDCents,
  fmtAccountingCents,
  setNodeText,
  scrubFormulaCell,
  getSafeCheckoutUrl,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindCartDrawerShell,
  syncRobotsAndCanonicalMeta
} from '../modules/dom-helpers.js';
import { readSwitchState, writeSwitchState } from '../modules/ergonomic-controls.js';
import { mountShopWorkbench } from '../modules/shop-workbench.js';
import '../modules/num-formatter.js';

const routeConfigs = {
  '/': {
    defaultTrade: 'HVAC',
    routeLabel: 'Home Overview',
    sampleTitle: 'LA HVAC Sample Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621
  },
  '/la': {
    defaultTrade: 'HVAC',
    routeLabel: 'Greater LA Reg 1521',
    sampleTitle: 'LA County Reg 1521 Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621
  },
  '/hvac': {
    defaultTrade: 'HVAC',
    routeLabel: 'HVAC Trade Hub',
    sampleTitle: 'LA HVAC Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621
  },
  '/electrical': {
    defaultTrade: 'Electrical',
    routeLabel: 'Electrical Trade Hub',
    sampleTitle: 'LA Electrical Proposal — Good',
    samplePartsCents: 192000,
    sampleLaborCents: 169000
  },
  '/plumbing': {
    defaultTrade: 'Plumbing',
    routeLabel: 'Plumbing Trade Hub',
    sampleTitle: 'LA Plumbing Proposal — Good',
    samplePartsCents: 164000,
    sampleLaborCents: 210151
  },
  '/examples': {
    defaultTrade: 'HVAC',
    routeLabel: 'Live Trade Examples',
    sampleTitle: 'LA Multi-Trade Example Proposal — Good',
    samplePartsCents: 148000,
    sampleLaborCents: 108621
  }
};

function computeSampleTotals(cfg) {
  const taxCents = computeTaxCents(cfg.samplePartsCents, DEFAULT_TAX_BPS);
  const subtotalCents = cfg.samplePartsCents + cfg.sampleLaborCents;
  return {
    partsCents: cfg.samplePartsCents,
    laborCents: cfg.sampleLaborCents,
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents
  };
}

const FEATURED_TOOL_IDS = [
  'tool-01-pricebook-quoter',
  'tool-02-job-costing-margin',
  'tool-03-dispatch-capacity',
  'tool-07-cdtfa-1521-split'
];

let cartState = loadCartState();
let activeRouteKey = '/';
let checkoutTouched = false;
let checkoutState = CHECKOUT_STATES.DRAFT;
const checkoutAccountState = {
  mode: 'register',
  signedInEmail: '',
  signedInShopName: ''
};
let syncCheckoutAccountUI = () => {};

function normalizeRoutePath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath.length === 0) return '/';
  const cleaned = rawPath.split('?')[0].split('#')[0];
  const trimmed = cleaned.replace(/\/+$/, '');
  return trimmed.length === 0 ? '/' : trimmed;
}

function getActiveConfig() {
  return routeConfigs[activeRouteKey] || routeConfigs['/'];
}

function setCheckoutState(nextState) {
  try {
    checkoutState = transitionCheckoutState(checkoutState, nextState);
  } catch (_err) {
    checkoutState = nextState;
  }
  const panel = document.getElementById('sec-cart-panel');
  if (panel) panel.setAttribute('data-checkout-state', checkoutState);
}

function renderFeaturedDirectoryLinks() {
  const host = document.getElementById('featuredCatalogLinks');
  if (!host) return;
  const featured = FEATURED_TOOL_IDS
    .map((id) => TOOL_CATALOG.find((t) => t.id === id))
    .filter(Boolean);

  const cards = featured.map((tool) => {
    const card = document.createElement('article');
    card.className = 'hub-tool-link-card';

    const fig = document.createElement('figure');
    fig.className = 'pkg-figure';
    const frame = document.createElement('div');
    frame.className = 'pkg-figure-frame';
    const img = document.createElement('img');
    img.src = tool.image;
    img.alt = tool.imageAlt;
    img.className = 'pkg-figure-img';
    img.loading = 'lazy';
    img.decoding = 'async';
    frame.appendChild(img);
    const cap = document.createElement('figcaption');
    cap.className = 'pkg-figure-cap';
    cap.textContent = tool.caption;
    fig.append(frame, cap);

    const body = document.createElement('div');
    body.className = 'hub-tool-link-body';

    const meta = document.createElement('span');
    meta.className = 'pkg-rank-badge tsc-tabular-nums';
    meta.textContent = `Rank #${tool.rank} · ${tool.tier} · ${fmtUSDCents(tool.priceCents)}`;

    const title = document.createElement('h3');
    title.className = 'hub-tool-link-title';
    title.textContent = tool.name;

    const cta = document.createElement('a');
    cta.href = `/catalog?tool=${encodeURIComponent(tool.id)}`;
    cta.setAttribute('data-btn', 'nav');
    cta.textContent = 'Open in Catalog';

    body.append(meta, title, cta);
    card.append(fig, body);
    return card;
  });

  host.replaceChildren(...cards);
}

let lastPdfOpener = null;

function openSamplePdfModal() {
  const cfg = getActiveConfig();
  const totals = computeSampleTotals(cfg);
  lastPdfOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  setNodeText('pdfTitle', cfg.sampleTitle);
  setNodeText('pdfParts', fmtAccountingCents(totals.partsCents));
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

function downloadSampleSummary() {
  const cfg = getActiveConfig();
  const totals = computeSampleTotals(cfg);
  const taxPct = (DEFAULT_TAX_BPS / 100).toFixed(2);
  const lines = [
    'TrueShopCalc — Sample Estimate & Tax Worksheet',
    `FORM: TSC-INV-1521 | RATE: ${taxPct}% LA PARTS | LABOR TAX: $0.00`,
    '------------------------------------------------------------',
    `Proposal: ${cfg.sampleTitle}`,
    `Parts & Equipment (Taxable): ${fmtUSDCents(totals.partsCents)}`,
    `Installation Labor ($0 Tax): ${fmtUSDCents(totals.laborCents)}`,
    `Subtotal (Parts + Labor): ${fmtUSDCents(totals.subtotalCents)}`,
    `LA District Parts Tax (${taxPct}%): ${fmtUSDCents(totals.taxCents)}`,
    `Total Customer Quote: ${fmtUSDCents(totals.totalCents)}`,
    '------------------------------------------------------------',
    'Static sample worksheet — open /catalog to run all 16 live tools.',
    'Confirm CDTFA Reg 1521 fixture vs. materials treatment with your CPA.',
    'Built by TrueShopCalc · Joe, Solutions & QA Developer'
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `trueshopcalc-sample-${cfg.defaultTrade.toLowerCase()}-quote.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function syncApplyCreditBadge(el, active) {
  if (!el) return;
  writeSwitchState(el, active);
  const badgeEl = el.querySelector('.tsc-toggle-card__badge');
  if (badgeEl) {
    badgeEl.textContent = active ? '-$49.00 tools' : '$0.00';
    badgeEl.classList.toggle('is-positive', active);
  }
}

function renderCartDrawer() {
  const applyCreditEl = document.getElementById('applyCredit');
  const applyCredit = applyCreditEl ? readSwitchState(applyCreditEl) : readPortalContext().auditCreditActive;
  renderCartDrawerUI(cartState, {
    emptyMessage: `${CART_UI_STRINGS.emptyCartText}. Add the standalone $99.00 Sheet & Quote Audit (limit 1) or select a tool in the Catalog ($129.00–$199.00).`,
    applyFounderCredit: applyCredit,
    onToggleCredit: (nextChecked) => {
      syncApplyCreditBadge(applyCreditEl, nextChecked);
      renderCartDrawer();
      updateCheckoutSummary();
    },
    onRemove: (itemId) => {
      cartState = removeItemFromCart(cartState, itemId);
      setCheckoutState(CHECKOUT_STATES.DRAFT);
      renderCartDrawer();
      updateCheckoutSummary();
    }
  });
}

function openCheckoutPanel(focusName = false) {
  const panel = document.getElementById('sec-cart-panel');
  if (panel) {
    panel.hidden = false;
    panel.setAttribute('data-checkout-state', checkoutState);
    panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  if (focusName) {
    const nameEl = document.getElementById('checkoutName');
    if (nameEl) window.setTimeout(() => nameEl.focus({ preventScroll: true }), 120);
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function updateCheckoutSummary(showErrors = false) {
  const applyCreditEl = document.getElementById('applyCredit');
  const rawTotals = computeCheckoutOrderTotals({ items: cartState.items, applyFounderCredit: false });
  const hasToolEligibility = rawTotals.bundle.toolCount > 0 || rawTotals.bundle.buildCount > 0;
  const applyCredit = hasToolEligibility && Boolean(applyCreditEl ? readSwitchState(applyCreditEl) : readPortalContext().auditCreditActive);
  if (applyCreditEl) {
    applyCreditEl.disabled = !hasToolEligibility;
    if (!hasToolEligibility) {
      applyCreditEl.setAttribute('aria-disabled', 'true');
      applyCreditEl.classList.remove('is-checked');
      applyCreditEl.setAttribute('aria-checked', 'false');
      syncApplyCreditBadge(applyCreditEl, false);
    } else {
      applyCreditEl.removeAttribute('aria-disabled');
      syncApplyCreditBadge(applyCreditEl, applyCredit);
    }
  }
  const totals = computeCheckoutOrderTotals({ items: cartState.items, applyFounderCredit: applyCredit });
  const { bundle } = totals;

  const labelParts = [];
  if (bundle.toolCount > 0) labelParts.push(`${bundle.toolCount} tool${bundle.toolCount === 1 ? '' : 's'}`);
  if (bundle.buildCount > 0) labelParts.push(`${bundle.buildCount} build${bundle.buildCount === 1 ? '' : 's'}`);
  if (bundle.auditCount > 0) labelParts.push(`${bundle.auditCount} Audit`);
  const label = cartState.items.length === 0 ? CART_UI_STRINGS.emptyCartText : labelParts.join(' + ');

  setNodeText('cartItemName', label);
  setNodeText('cartSubtotal', fmtAccountingCents(totals.subtotalCents));

  const discRow = document.getElementById('cartMultiDiscountRow');
  const discLabel = document.getElementById('cartMultiDiscountLabel');
  const discVal = document.getElementById('cartMultiDiscount');
  if (discRow && discVal) {
    if (totals.multiToolDiscountCents > 0) {
      discRow.hidden = false;
      if (discLabel) discLabel.textContent = `Multi-Tool Discount (${bundle.discountBps / 100}%${bundle.discountBps >= 2500 ? ' max' : ''})`;
      discVal.textContent = `(${fmtAccountingCents(totals.multiToolDiscountCents)})`;
      discVal.className = 'tsc-num-neg';
    } else {
      discRow.hidden = true;
      discVal.textContent = '0.00';
      discVal.className = 'tsc-num-pos';
    }
  }

  const cartCreditEl = document.getElementById('cartCredit');
  if (cartCreditEl) {
    if (totals.creditAppliedCents > 0) {
      cartCreditEl.textContent = `(${fmtAccountingCents(totals.creditAppliedCents)})`;
      cartCreditEl.className = 'tsc-num-neg';
    } else {
      cartCreditEl.textContent = '0.00';
      cartCreditEl.className = 'tsc-num-pos';
    }
  }
  setNodeText('cartTotal', fmtAccountingCents(totals.dueTodayCents));

  const submitBtn = document.getElementById('checkoutSubmitBtn');
  const statusEl = document.getElementById('checkoutStatus');
  const nameEl = document.getElementById('checkoutName');
  const emailEl = document.getElementById('checkoutEmail');
  const passwordEl = document.getElementById('checkoutPassword');
  const name = nameEl ? nameEl.value.trim() : '';
  const email = emailEl ? emailEl.value.trim() : '';
  const password = passwordEl ? passwordEl.value : '';
  const hasItems = cartState.items.length > 0 && totals.subtotalCents > 0;
  const nameOk = name.length > 0;
  const emailOk = isValidEmail(email);
  const signedInMatchesEmail = Boolean(
    checkoutAccountState.signedInEmail
    && checkoutAccountState.signedInEmail.toLowerCase() === email.toLowerCase()
  );
  const passwordOk = signedInMatchesEmail
    || (checkoutAccountState.mode === 'login' ? password.length > 0 : password.length >= 8);

  if (submitBtn) {
    submitBtn.disabled = !(hasItems && nameOk && emailOk && passwordOk);
    submitBtn.textContent = hasItems
      ? `Continue to Order — ${fmtUSDCents(totals.dueTodayCents)}`
      : CART_UI_STRINGS.addToCartCta;
  }

  if (showErrors || checkoutTouched) {
    if (!hasItems) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Add the $99.00 Sheet & Quote Audit or select tools in /catalog before continuing.');
    } else if (!nameOk) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Enter your name to continue.');
    } else if (!emailOk) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Enter a valid delivery email address to continue.');
    } else if (!passwordOk) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText(
        'checkoutStatus',
        checkoutAccountState.mode === 'login'
          ? 'Enter your Client Portal password (or click Sign In) to continue.'
          : 'Create a Client Portal password (at least 8 characters) to continue.'
      );
    } else if (checkoutState !== CHECKOUT_STATES.PENDING_PAYMENT && checkoutState !== CHECKOUT_STATES.FAILED) {
      if (statusEl) statusEl.classList.remove('is-error');
      setNodeText('checkoutStatus', '');
    }
  }
}

async function hydrateEligibleAuditForSignedInBuyer() {
  if (!checkoutAccountState.signedInEmail) return;
  try {
    const res = await fetch('/api/orders', {
      method: 'GET',
      credentials: 'same-origin',
      headers: getPortalAuthHeaders()
    });
    if (!res.ok) return;
    const json = await res.json().catch(() => null);
    const eligible = json && json.ok && json.data ? json.data.eligibleAudit : null;
    const auditInput = document.getElementById('checkoutAuditOrderId');
    if (eligible && eligible.orderId && auditInput && !auditInput.value.trim()) {
      auditInput.value = eligible.orderId;
      const applyCreditEl = document.getElementById('applyCredit');
      if (applyCreditEl && !readSwitchState(applyCreditEl)) {
        syncApplyCreditBadge(applyCreditEl, true);
        savePortalContext({ auditCreditActive: true });
        renderCartDrawer();
        updateCheckoutSummary(false);
      }
    }
  } catch (_err) {
    // Non-fatal
  }
}

function mountCheckoutAccountSection() {
  const checkoutForm = document.querySelector('.checkout-form');
  const submitBtn = document.getElementById('checkoutSubmitBtn');
  if (!checkoutForm || !submitBtn || document.getElementById('checkoutAccountSection')) return;

  const box = document.createElement('div');
  box.id = 'checkoutAccountSection';
  box.className = 'tsc-checkout-account-box';

  const signedInView = document.createElement('div');
  signedInView.className = 'tsc-checkout-signed-row';
  const signedInCopy = document.createElement('div');
  const signedTag = document.createElement('span');
  signedTag.className = 'sec-tag';
  signedTag.textContent = 'Client Portal Connected';
  const signedText = document.createElement('p');
  signedText.id = 'checkoutSignedEmailText';
  signedText.className = 'tsc-inline-note';
  signedInCopy.append(signedTag, signedText);

  const switchAccountBtn = document.createElement('button');
  switchAccountBtn.type = 'button';
  switchAccountBtn.id = 'checkoutSignOutBtn';
  switchAccountBtn.setAttribute('data-btn', 'nav');
  switchAccountBtn.textContent = 'Switch Account';
  signedInView.append(signedInCopy, switchAccountBtn);

  const authView = document.createElement('div');
  authView.className = 'field-group';

  const tabRow = document.createElement('div');
  tabRow.className = 'tsc-checkout-account-tabs';
  tabRow.setAttribute('role', 'tablist');
  tabRow.setAttribute('aria-label', 'Client account mode');

  const regTab = document.createElement('button');
  regTab.type = 'button';
  regTab.setAttribute('data-btn', 'toggle');
  regTab.setAttribute('role', 'tab');
  regTab.textContent = 'Create Portal Account';

  const loginTab = document.createElement('button');
  loginTab.type = 'button';
  loginTab.setAttribute('data-btn', 'toggle');
  loginTab.setAttribute('role', 'tab');
  loginTab.textContent = 'Returning Client Sign In';

  tabRow.append(regTab, loginTab);

  const pwdGroup = document.createElement('div');
  pwdGroup.className = 'field-group';
  const pwdLabel = document.createElement('label');
  pwdLabel.setAttribute('for', 'checkoutPassword');
  pwdLabel.textContent = 'Create Client Portal Password (min. 8 characters)';
  const pwdInput = document.createElement('input');
  pwdInput.id = 'checkoutPassword';
  pwdInput.name = 'password';
  pwdInput.type = 'password';
  pwdInput.placeholder = 'Min. 8 chars (unlocks /portal receipts & downloads)';
  pwdInput.autocomplete = 'new-password';
  pwdGroup.append(pwdLabel, pwdInput);

  const helperNote = document.createElement('p');
  helperNote.id = 'checkoutAccountHelper';
  helperNote.className = 'tsc-inline-note';
  helperNote.textContent = 'Sets your Client Portal login automatically when you proceed to Stripe Checkout.';

  const actionsRow = document.createElement('div');
  actionsRow.className = 'tsc-checkout-account-actions';
  const inlineSignInBtn = document.createElement('button');
  inlineSignInBtn.type = 'button';
  inlineSignInBtn.id = 'checkoutLoginBtn';
  inlineSignInBtn.setAttribute('data-btn', 'nav');
  inlineSignInBtn.textContent = 'Sign In Now';
  actionsRow.append(inlineSignInBtn);

  authView.append(tabRow, pwdGroup, actionsRow, helperNote);
  box.append(signedInView, authView);
  checkoutForm.insertBefore(box, submitBtn);

  const applyModeUi = () => {
    const emailEl = document.getElementById('checkoutEmail');
    const nameEl = document.getElementById('checkoutName');
    const currentEmail = emailEl ? emailEl.value.trim() : '';
    const isSignedIn = Boolean(
      checkoutAccountState.signedInEmail
      && (!currentEmail || checkoutAccountState.signedInEmail.toLowerCase() === currentEmail.toLowerCase())
    );

    box.classList.toggle('is-signed-in', isSignedIn);
    signedInView.hidden = !isSignedIn;
    authView.hidden = isSignedIn;

    if (isSignedIn) {
      signedText.textContent = `Signed in as ${checkoutAccountState.signedInEmail}${checkoutAccountState.signedInShopName ? ` (${checkoutAccountState.signedInShopName})` : ''}. Receipts, uploads, and downloads sync to /portal.`;
      if (emailEl && !emailEl.value.trim()) emailEl.value = checkoutAccountState.signedInEmail;
      if (nameEl && !nameEl.value.trim() && checkoutAccountState.signedInShopName) {
        nameEl.value = checkoutAccountState.signedInShopName;
      }
    } else {
      const isLogin = checkoutAccountState.mode === 'login';
      regTab.setAttribute('aria-selected', isLogin ? 'false' : 'true');
      regTab.setAttribute('aria-pressed', isLogin ? 'false' : 'true');
      loginTab.setAttribute('aria-selected', isLogin ? 'true' : 'false');
      loginTab.setAttribute('aria-pressed', isLogin ? 'true' : 'false');
      pwdLabel.textContent = isLogin
        ? 'Client Portal Password'
        : 'Create Client Portal Password (min. 8 characters)';
      pwdInput.placeholder = isLogin
        ? 'Enter your Client Portal password'
        : 'Min. 8 chars (unlocks /portal receipts & downloads)';
      pwdInput.autocomplete = isLogin ? 'current-password' : 'new-password';
      actionsRow.hidden = !isLogin;
      helperNote.textContent = isLogin
        ? 'Sign in with your existing password to link this order and auto-apply eligible $49.00 Founder Credit.'
        : 'Sets your Client Portal login automatically when you proceed to Stripe Checkout.';
    }
    updateCheckoutSummary(false);
  };

  syncCheckoutAccountUI = applyModeUi;

  regTab.addEventListener('click', () => {
    checkoutAccountState.mode = 'register';
    applyModeUi();
    pwdInput.focus();
  });

  loginTab.addEventListener('click', () => {
    checkoutAccountState.mode = 'login';
    applyModeUi();
    pwdInput.focus();
  });

  pwdInput.addEventListener('input', () => {
    checkoutTouched = true;
    if (checkoutState === CHECKOUT_STATES.FAILED || checkoutState === CHECKOUT_STATES.PENDING_PAYMENT) {
      setCheckoutState(CHECKOUT_STATES.DRAFT);
    }
    updateCheckoutSummary(true);
  });

  inlineSignInBtn.addEventListener('click', async () => {
    const emailEl = document.getElementById('checkoutEmail');
    const nameEl = document.getElementById('checkoutName');
    const statusEl = document.getElementById('checkoutStatus');
    const email = emailEl ? emailEl.value.trim() : '';
    const password = pwdInput.value;
    if (!isValidEmail(email)) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Enter your account email before signing in.');
      if (emailEl) emailEl.focus();
      return;
    }
    if (!password) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', 'Enter your Client Portal password.');
      pwdInput.focus();
      return;
    }
    inlineSignInBtn.disabled = true;
    const authRes = await loginPortalAccount({
      email,
      password,
      trade: getActiveConfig().defaultTrade || 'all'
    });
    inlineSignInBtn.disabled = false;
    if (!authRes.ok) {
      if (statusEl) statusEl.classList.add('is-error');
      setNodeText('checkoutStatus', authRes.error);
      return;
    }
    checkoutAccountState.signedInEmail = authRes.data.buyerEmail || email;
    checkoutAccountState.signedInShopName = authRes.data.buyerShopName || '';
    unlockPortalSession(checkoutAccountState.signedInEmail, 'password', {
      trade: authRes.data.buyerTrade || getActiveConfig().defaultTrade || 'all'
    });
    if (nameEl && !nameEl.value.trim() && checkoutAccountState.signedInShopName) {
      nameEl.value = checkoutAccountState.signedInShopName;
    }
    pwdInput.value = '';
    if (statusEl) statusEl.classList.remove('is-error');
    setNodeText('checkoutStatus', `Signed in as ${checkoutAccountState.signedInEmail}.`);
    applyModeUi();
    await hydrateEligibleAuditForSignedInBuyer();
  });

  switchAccountBtn.addEventListener('click', async () => {
    await lockPortalSession();
    checkoutAccountState.signedInEmail = '';
    checkoutAccountState.signedInShopName = '';
    checkoutAccountState.mode = 'login';
    const emailEl = document.getElementById('checkoutEmail');
    const nameEl = document.getElementById('checkoutName');
    if (emailEl) emailEl.value = '';
    if (nameEl) nameEl.value = '';
    pwdInput.value = '';
    applyModeUi();
  });

  applyModeUi();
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
      setCheckoutState(CHECKOUT_STATES.DRAFT);
      renderCartDrawer();
      updateCheckoutSummary();
    },
    onCheckout: () => {
      closeCartDrawer();
      updateCheckoutSummary();
      openCheckoutPanel(true);
    }
  });

  // Bind all offer CTAs strictly via data-sku resolved from SSOT
  document.querySelectorAll('[data-sku]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sku = btn.getAttribute('data-sku');
      const item = getCatalogItemBySku(sku);
      if (!item) return;
      cartState = addItemToCart(cartState, item);
      setCheckoutState(CHECKOUT_STATES.DRAFT);
      renderCartDrawer();
      updateCheckoutSummary();
      openCheckoutPanel(true);
    });
  });

  const closeCheckoutPanelBtn = document.getElementById('closeCheckoutPanelBtn');
  if (closeCheckoutPanelBtn) {
    closeCheckoutPanelBtn.addEventListener('click', () => {
      const panel = document.getElementById('sec-cart-panel');
      if (panel) panel.hidden = true;
    });
  }

  const previewPdfBtn = document.getElementById('previewPdfBtn');
  if (previewPdfBtn) previewPdfBtn.addEventListener('click', openSamplePdfModal);
  const closePdfBtn = document.getElementById('closePdfBtn');
  if (closePdfBtn) closePdfBtn.addEventListener('click', closePdfModal);
  const printPdfBtn = document.getElementById('printPdfBtn');
  if (printPdfBtn) printPdfBtn.addEventListener('click', () => window.print());
  const downloadPdfBtn = document.getElementById('downloadPdfBtn');
  if (downloadPdfBtn) downloadPdfBtn.addEventListener('click', downloadSampleSummary);
  const pdfModal = document.getElementById('pdfModal');
  if (pdfModal) {
    pdfModal.addEventListener('click', (event) => {
      if (event.target === pdfModal) closePdfModal();
    });
  }

  const applyCredit = document.getElementById('applyCredit');
  if (applyCredit) {
    const isSwitch = applyCredit.getAttribute('role') === 'switch';
    applyCredit.addEventListener(isSwitch ? 'click' : 'change', () => {
      const nextFlag = isSwitch ? !readSwitchState(applyCredit) : Boolean(applyCredit.checked);
      syncApplyCreditBadge(applyCredit, nextFlag);
      savePortalContext({ auditCreditActive: nextFlag });
      renderCartDrawer();
      updateCheckoutSummary();
    });
  }

  const checkoutName = document.getElementById('checkoutName');
  const checkoutEmail = document.getElementById('checkoutEmail');
  const checkoutAttachment = document.getElementById('checkoutAttachment');
  [checkoutName, checkoutEmail].forEach((inputEl) => {
    if (!inputEl) return;
    inputEl.addEventListener('input', () => {
      checkoutTouched = true;
      if (checkoutState === CHECKOUT_STATES.FAILED || checkoutState === CHECKOUT_STATES.PENDING_PAYMENT) {
        setCheckoutState(CHECKOUT_STATES.DRAFT);
      }
      if (inputEl === checkoutEmail) {
        syncCheckoutAccountUI();
      } else {
        updateCheckoutSummary(true);
      }
    });
  });

  const checkoutForm = document.querySelector('.checkout-form');
  if (checkoutForm) {
    checkoutForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      checkoutTouched = true;
      setCheckoutState(CHECKOUT_STATES.VALIDATING);
      updateCheckoutSummary(true);

      const name = checkoutName ? checkoutName.value.trim() : '';
      const email = checkoutEmail ? checkoutEmail.value.trim() : '';
      const passwordInput = document.getElementById('checkoutPassword');
      const password = passwordInput ? passwordInput.value : '';
      const signedInMatchesEmail = Boolean(
        checkoutAccountState.signedInEmail
        && checkoutAccountState.signedInEmail.toLowerCase() === email.toLowerCase()
      );
      const attachmentName = checkoutAttachment && checkoutAttachment.files && checkoutAttachment.files[0]
        ? checkoutAttachment.files[0].name
        : '';

      if (
        !cartState.items.length
        || !name
        || !isValidEmail(email)
        || (!signedInMatchesEmail && (checkoutAccountState.mode === 'login' ? !password : password.length < 8))
      ) {
        setCheckoutState(CHECKOUT_STATES.FAILED);
        return;
      }

      const applyCreditFlag = Boolean(applyCredit ? readSwitchState(applyCredit) : readPortalContext().auditCreditActive);
      const totals = computeCheckoutOrderTotals({ items: cartState.items, applyFounderCredit: applyCreditFlag });
      const primaryItem = cartState.items[0];
      const primarySku = primaryItem.sku || AUDIT_ITEM.sku;
      const auditInput = document.getElementById('checkoutAuditOrderId');
      const auditOrderId = auditInput ? auditInput.value.trim() : '';
      const statusEl = document.getElementById('checkoutStatus');
      const submitBtn = checkoutForm.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      setCheckoutState(CHECKOUT_STATES.REDIRECTING_TO_STRIPE);

      let apiData = null;
      try {
        const res = await fetch('/api/create-checkout-session', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...getPortalAuthHeaders()
          },
          body: JSON.stringify({
            sku: primarySku,
            items: cartState.items.map((it) => ({ sku: it.sku, quantity: it.quantity || 1 })),
            buyerEmail: email,
            contactEmail: email,
            password: signedInMatchesEmail ? '' : password,
            shopName: scrubFormulaCell(name, 120),
            trade: scrubFormulaCell(getActiveConfig().defaultTrade || 'Multi-Trade', 40),
            returnPath: activeRouteKey,
            tradeRoute: activeRouteKey,
            applyAuditCredit: applyCreditFlag,
            auditOrderId,
            attachmentName: scrubFormulaCell(attachmentName, 120),
            hasOptionalUpload: Boolean(attachmentName),
            hasUploadedFile: Boolean(attachmentName),
            cartId: `tsc_${Date.now().toString(36)}`
          })
        });
        apiData = await res.json().catch(() => null);
        if (!res.ok) {
          const errMsg = apiData && apiData.error && typeof apiData.error === 'object' ? apiData.error.message : (apiData && apiData.error);
          setCheckoutState(CHECKOUT_STATES.FAILED);
          if (statusEl) statusEl.classList.add('is-error');
          setNodeText('checkoutStatus', errMsg || 'Unable to start checkout session. Please try again.');
          if (submitBtn) submitBtn.disabled = false;
          return;
        }
      } catch (_err) {
        setCheckoutState(CHECKOUT_STATES.FAILED);
        if (statusEl) statusEl.classList.add('is-error');
        setNodeText('checkoutStatus', 'Network error while connecting to checkout. Please check your connection and try again.');
        if (submitBtn) submitBtn.disabled = false;
        return;
      }

      const payload = (apiData && apiData.data && typeof apiData.data === 'object') ? apiData.data : (apiData || {});
      const orderId = (apiData && apiData.orderId) || payload.orderId || `TSC-${Date.now().toString(36).toUpperCase()}`;
      const sessionId = (apiData && apiData.sessionId) || payload.sessionId || '';
      if (payload.portalToken) {
        setPortalSessionToken(payload.portalToken, email);
      }
      const dueTodayCents = Number.isSafeInteger(payload.dueTodayCents)
        ? payload.dueTodayCents
        : (apiData && Number.isSafeInteger(apiData.dueTodayCents) ? apiData.dueTodayCents : totals.dueTodayCents);
      const creditAppliedCents = Number.isSafeInteger(payload.creditAppliedCents)
        ? payload.creditAppliedCents
        : (apiData && Number.isSafeInteger(apiData.creditAppliedCents) ? apiData.creditAppliedCents : totals.creditAppliedCents);
      const balanceDueCents = Number.isSafeInteger(payload.balanceDueCents)
        ? payload.balanceDueCents
        : (apiData && Number.isSafeInteger(apiData.balanceDueCents) ? apiData.balanceDueCents : totals.balanceDueCents);

      const saved = saveOrder({
        orderId,
        sku: primarySku,
        tradeRoute: activeRouteKey,
        shopName: scrubFormulaCell(name, 120),
        contactEmail: email,
        attachmentName: scrubFormulaCell(attachmentName, 120),
        subtotalCents: totals.subtotalCents,
        creditAppliedCents,
        dueTodayCents,
        balanceDueCents,
        stripeSessionId: sessionId,
        creditRedeemed: creditAppliedCents > 0,
        state: CHECKOUT_STATES.PENDING_PAYMENT
      });

      if (!saved.ok) {
        setCheckoutState(CHECKOUT_STATES.FAILED);
        if (statusEl) statusEl.classList.add('is-error');
        setNodeText('checkoutStatus', saved.error);
        if (submitBtn) submitBtn.disabled = false;
        return;
      }

      setCheckoutState(CHECKOUT_STATES.PENDING_PAYMENT);
      if (statusEl) statusEl.classList.remove('is-error');

      const redirectUrl = getSafeCheckoutUrl((apiData && apiData.url) || payload.url);
      if (redirectUrl) {
        window.location.assign(redirectUrl);
        return;
      }

      const fileNote = attachmentName ? ` · Sheet attached: ${attachmentName}` : ' · Upload now or email later';
      const balanceNote = balanceDueCents > 0 ? ` · Balance on delivery: ${fmtUSDCents(balanceDueCents)}` : '';
      const receiptHref = getSafeCheckoutUrl(payload.previewReceiptUrl || `/portal?session_id=${encodeURIComponent(sessionId)}&checkout=success`);
      if (statusEl) {
        statusEl.replaceChildren();
        statusEl.appendChild(
          document.createTextNode(
            `Order ${saved.order.orderId} (${saved.order.sku}) created — Due today: ${fmtUSDCents(dueTodayCents)}${balanceNote}${fileNote}. `
          )
        );
        if (receiptHref) {
          const link = document.createElement('a');
          link.href = receiptHref;
          link.className = 'footer-link';
          link.textContent = 'Open Receipt in Client Portal';
          statusEl.appendChild(link);
        }
      }
      if (submitBtn) submitBtn.disabled = false;
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closePdfModal();
      closeCartDrawer();
      closeMobileMenu();
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  syncRobotsAndCanonicalMeta();
  const canvas = document.getElementById('tscCanvas');
  const attrRoute = canvas ? canvas.getAttribute('data-initial-route') : '/';
  const normalizedPath = normalizeRoutePath(window.location.pathname);
  activeRouteKey = routeConfigs[normalizedPath]
    ? normalizedPath
    : (routeConfigs[normalizeRoutePath(attrRoute)] ? normalizeRoutePath(attrRoute) : '/');

  const params = new URLSearchParams(window.location.search);
  const workbenchHost = document.getElementById('tscWorkbenchHost');
  if (workbenchHost) {
    const cfg = getActiveConfig();
    mountShopWorkbench({
      hostEl: workbenchHost,
      defaultTool: params.get('tool') || 'quote',
      defaultTrade: cfg.defaultTrade,
      routeLabel: cfg.routeLabel
    });
  }

  renderFeaturedDirectoryLinks();
  mountCheckoutAccountSection();
  bindListeners();
  const applyCreditEl = document.getElementById('applyCredit');
  if (applyCreditEl) {
    syncApplyCreditBadge(applyCreditEl, readPortalContext().auditCreditActive);
  }
  renderCartDrawer();
  updateCheckoutSummary();

  if (params.get('checkout') === 'cancelled') {
    openCheckoutPanel(false);
    setNodeText('checkoutStatus', 'Checkout was cancelled. Your cart items are still saved.');
  } else if (window.location.hash === '#sec-cart') {
    openCheckoutPanel(true);
  }

  const session = await fetchServerSession();
  if (session && session.buyerEmail) {
    checkoutAccountState.signedInEmail = session.buyerEmail;
    checkoutAccountState.signedInShopName = session.buyerShopName || '';
    syncCheckoutAccountUI();
    await hydrateEligibleAuditForSignedInBuyer();
  }
});
