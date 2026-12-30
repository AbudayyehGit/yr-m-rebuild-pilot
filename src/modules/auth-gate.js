import { createSegmentedRadioGroup, createToggleSwitchCard } from './ergonomic-controls.js';

const AUTH_STORAGE_KEY = 'tsc_portal_auth_v1';
const CTX_STORAGE_KEY = 'tsc_portal_ctx_v1';
const SESSION_TTL_MS = 30 * 60 * 1000;
const SVG_NS = 'http://www.w3.org/2000/svg';

let memoryPortalToken = '';
let memoryAdminToken = '';

export const DEFAULT_TRADE_SCOPES = {
  HVAC: 'HVAC 4-Ton Heat Pump Changeout',
  Electrical: 'Electrical 200A Main Panel Upgrade',
  Plumbing: 'Plumbing 2-Bath PEX Repipe Estimate',
  all: 'HVAC 4-Ton Heat Pump Changeout'
};

function sanitizeTrade(value) {
  if (value === 'HVAC' || value === 'Electrical' || value === 'Plumbing' || value === 'all') {
    return value;
  }
  return 'all';
}

export function setPortalSessionToken(token, email = '') {
  memoryPortalToken = typeof token === 'string' ? token.trim() : '';
  if (email) {
    unlockPortalSession(email, 'server');
  }
}

export function setAdminSessionToken(token) {
  memoryAdminToken = typeof token === 'string' ? token.trim() : '';
}

export function clearAdminSessionToken() {
  memoryAdminToken = '';
}

export function getPortalAuthHeaders() {
  const headers = { 'X-Requested-With': 'XMLHttpRequest' };
  if (memoryPortalToken) {
    headers['X-Portal-Token'] = memoryPortalToken;
  }
  return headers;
}

export function getAdminAuthHeaders() {
  const headers = { 'X-Requested-With': 'XMLHttpRequest' };
  if (memoryAdminToken) {
    headers['X-Admin-Token'] = memoryAdminToken;
  }
  return headers;
}

export async function fetchServerSession() {
  try {
    const res = await fetch('/api/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { ...getPortalAuthHeaders(), ...getAdminAuthHeaders() }
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json && json.ok && json.data) {
      return json.data;
    }
  } catch (_err) {
    // Fallback if server is temporarily unreachable
  }
  return {
    isAdmin: false,
    buyerEmail: null,
    buyerShopName: '',
    buyerTrade: 'all',
    buyerRegistered: false,
    authMethod: 'anonymous',
    adminSecretConfigured: false,
    adminClaimed: false
  };
}

export async function loginPortalAccount({ email, password, trade = 'all' }) {
  try {
    const res = await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ action: 'portal_login', email, password, trade })
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json && json.ok && json.data) {
      if (json.data.portalToken) {
        memoryPortalToken = json.data.portalToken;
      }
      return { ok: true, data: json.data };
    }
    return {
      ok: false,
      error: (json && json.error && json.error.message) || 'Unable to sign in to your account.'
    };
  } catch (_err) {
    return { ok: false, error: 'Network error while signing in.' };
  }
}

export async function registerPortalAccount({ email, password, shopName = '', trade = 'all' }) {
  try {
    const res = await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ action: 'portal_register', email, password, shopName, trade })
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json && json.ok && json.data) {
      if (json.data.portalToken) {
        memoryPortalToken = json.data.portalToken;
      }
      return { ok: true, data: json.data };
    }
    return {
      ok: false,
      error: (json && json.error && json.error.message) || 'Unable to create Client Portal account.'
    };
  } catch (_err) {
    return { ok: false, error: 'Network error while creating account.' };
  }
}

export async function setPortalAccountPassword(password) {
  try {
    const res = await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getPortalAuthHeaders()
      },
      body: JSON.stringify({ action: 'portal_set_password', password })
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json && json.ok && json.data) {
      if (json.data.portalToken) {
        memoryPortalToken = json.data.portalToken;
      }
      return { ok: true, data: json.data };
    }
    return {
      ok: false,
      error: (json && json.error && json.error.message) || 'Unable to save portal password.'
    };
  } catch (_err) {
    return { ok: false, error: 'Network error while saving password.' };
  }
}

export async function logoutAdminSession() {
  memoryAdminToken = '';
  try {
    await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ action: 'admin_logout' })
    });
  } catch (_err) {
    // Ignore network failures on sign-out
  }
}

export function readPortalContext() {
  const fallback = {
    trade: 'all',
    quoteScope: DEFAULT_TRADE_SCOPES.all,
    auditCreditActive: true
  };
  try {
    const raw = window.localStorage.getItem(CTX_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const trade = sanitizeTrade(parsed.trade);
    const quoteScope = typeof parsed.quoteScope === 'string' && parsed.quoteScope.trim().length > 0
      ? parsed.quoteScope.trim().slice(0, 80)
      : (DEFAULT_TRADE_SCOPES[trade] || DEFAULT_TRADE_SCOPES.all);
    const auditCreditActive = typeof parsed.auditCreditActive === 'boolean'
      ? parsed.auditCreditActive
      : true;
    return { trade, quoteScope, auditCreditActive };
  } catch (_err) {
    return fallback;
  }
}

export function savePortalContext(partial = {}) {
  const current = readPortalContext();
  const nextTrade = partial.trade !== undefined ? sanitizeTrade(partial.trade) : current.trade;
  const nextScope = typeof partial.quoteScope === 'string' && partial.quoteScope.trim().length > 0
    ? partial.quoteScope.trim().slice(0, 80)
    : (partial.trade !== undefined ? (DEFAULT_TRADE_SCOPES[nextTrade] || current.quoteScope) : current.quoteScope);
  const nextCredit = typeof partial.auditCreditActive === 'boolean'
    ? partial.auditCreditActive
    : current.auditCreditActive;
  const merged = { trade: nextTrade, quoteScope: nextScope, auditCreditActive: nextCredit };
  try {
    window.localStorage.setItem(CTX_STORAGE_KEY, JSON.stringify(merged));
  } catch (_err) {
    // Ignore restricted storage errors
  }
  return merged;
}

function readSession() {
  try {
    const raw = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.unlocked !== true) return null;
    if (typeof parsed.expiresAt !== 'number' || Date.now() >= parsed.expiresAt) {
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch (_err) {
    return null;
  }
}

export function getPortalSession() {
  return readSession();
}

export function isPortalUnlocked() {
  return readSession() !== null;
}

export function unlockPortalSession(email, method = 'password', context = {}) {
  const safeEmail = typeof email === 'string' && email.trim().length > 0
    ? email.trim()
    : '';
  const savedCtx = savePortalContext(context);
  const record = {
    unlocked: Boolean(safeEmail),
    email: safeEmail,
    method: method === 'register' ? 'register' : method === 'server' ? 'server' : 'password',
    trade: savedCtx.trade,
    quoteScope: savedCtx.quoteScope,
    auditCreditActive: savedCtx.auditCreditActive,
    expiresAt: Date.now() + SESSION_TTL_MS
  };
  try {
    window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(record));
  } catch (_err) {
    // Ignore restricted sessionStorage errors
  }
  return record;
}

export function lockPortalSession() {
  memoryPortalToken = '';
  try {
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch (_err) {
    // Ignore restricted sessionStorage errors
  }
  return fetch('/api/session', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify({ action: 'portal_logout' })
  }).catch(() => {});
}

function createShieldLockIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const shield = document.createElementNS(SVG_NS, 'path');
  shield.setAttribute('d', 'M12 3 5 6v6c0 4.5 3 8.1 7 9 4-.9 7-4.5 7-9V6l-7-3Z');
  const lockBody = document.createElementNS(SVG_NS, 'rect');
  lockBody.setAttribute('x', '9');
  lockBody.setAttribute('y', '11');
  lockBody.setAttribute('width', '6');
  lockBody.setAttribute('height', '4.5');
  lockBody.setAttribute('rx', '1');
  const shackle = document.createElementNS(SVG_NS, 'path');
  shackle.setAttribute('d', 'M10 11V9.5a2 2 0 1 1 4 0V11');

  svg.append(shield, lockBody, shackle);
  return svg;
}

export function buildAuthGateCard({
  onAuthenticated,
  onCancel,
  onContextChange,
  initialContext,
  initialMode = 'login',
  cancelLabel = 'Back',
  headingText = 'Sign in to Client Portal'
}) {
  const seedCtx = initialContext || readPortalContext();
  let mode = initialMode === 'register' ? 'register' : 'login';
  let scopeTouched = false;

  const wrapper = document.createElement('div');
  wrapper.className = 'portal-gate-scrim-inner';

  const card = document.createElement('div');
  card.className = 'modal-card auth-gate-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'authGateTitle');

  const header = document.createElement('div');
  header.className = 'auth-gate-header';

  const iconWrap = document.createElement('div');
  iconWrap.className = 'auth-gate-icon';
  iconWrap.appendChild(createShieldLockIcon());

  const headerCopy = document.createElement('div');
  headerCopy.className = 'auth-gate-header-copy';

  const eyebrow = document.createElement('div');
  eyebrow.className = 'sec-tag';
  eyebrow.textContent = 'Client Account · /portal';

  const title = document.createElement('h3');
  title.id = 'authGateTitle';
  title.textContent = headingText;

  headerCopy.append(eyebrow, title);
  header.append(iconWrap, headerCopy);

  const desc = document.createElement('p');
  desc.className = 'auth-gate-desc';
  desc.textContent = 'Access your order receipts, trade sheet uploads, $49.00 Founder Credit status, and delivered handoff bundles.';

  const tabRow = document.createElement('div');
  tabRow.className = 'auth-gate-tabs';
  tabRow.setAttribute('role', 'tablist');
  tabRow.setAttribute('aria-label', 'Account access mode');

  const loginTab = document.createElement('button');
  loginTab.type = 'button';
  loginTab.setAttribute('data-btn', 'toggle');
  loginTab.setAttribute('role', 'tab');
  loginTab.setAttribute('aria-selected', 'true');
  loginTab.setAttribute('aria-pressed', 'true');
  loginTab.textContent = 'Sign In';

  const registerTab = document.createElement('button');
  registerTab.type = 'button';
  registerTab.setAttribute('data-btn', 'toggle');
  registerTab.setAttribute('role', 'tab');
  registerTab.setAttribute('aria-selected', 'false');
  registerTab.setAttribute('aria-pressed', 'false');
  registerTab.textContent = 'Create Account';

  tabRow.append(loginTab, registerTab);

  const shopGroup = document.createElement('div');
  shopGroup.className = 'field-group';
  const shopLabel = document.createElement('label');
  shopLabel.setAttribute('for', 'authShopInput');
  shopLabel.textContent = 'Shop or Your Name';
  const shopInput = document.createElement('input');
  shopInput.id = 'authShopInput';
  shopInput.type = 'text';
  shopInput.placeholder = 'e.g. Valley Air Heating & Cooling';
  shopInput.autocomplete = 'organization';
  shopGroup.append(shopLabel, shopInput);

  const emailGroup = document.createElement('div');
  emailGroup.className = 'field-group';
  const emailLabel = document.createElement('label');
  emailLabel.setAttribute('for', 'authEmailInput');
  emailLabel.textContent = 'Account Email';
  const emailInput = document.createElement('input');
  emailInput.id = 'authEmailInput';
  emailInput.type = 'email';
  emailInput.placeholder = 'owner@yourshop.com';
  emailInput.autocomplete = 'email';
  emailGroup.append(emailLabel, emailInput);

  const passwordGroup = document.createElement('div');
  passwordGroup.className = 'field-group';
  const passwordLabel = document.createElement('label');
  passwordLabel.setAttribute('for', 'authPasswordInput');
  passwordLabel.textContent = 'Portal Password';
  const passwordInput = document.createElement('input');
  passwordInput.id = 'authPasswordInput';
  passwordInput.type = 'password';
  passwordInput.placeholder = 'Enter portal password';
  passwordInput.autocomplete = 'current-password';
  passwordGroup.append(passwordLabel, passwordInput);

  const confirmGroup = document.createElement('div');
  confirmGroup.className = 'field-group';
  const confirmLabel = document.createElement('label');
  confirmLabel.setAttribute('for', 'authConfirmInput');
  confirmLabel.textContent = 'Confirm Password';
  const confirmInput = document.createElement('input');
  confirmInput.id = 'authConfirmInput';
  confirmInput.type = 'password';
  confirmInput.placeholder = 'Re-enter password';
  confirmInput.autocomplete = 'new-password';
  confirmGroup.append(confirmLabel, confirmInput);

  const ctxRow = document.createElement('div');
  ctxRow.className = 'tsc-auth-ctx-stack';

  const tradeControl = createSegmentedRadioGroup({
    id: 'authTradeSelect',
    label: 'Primary Trade',
    options: [
      { value: 'all', label: 'All Trades' },
      { value: 'HVAC', label: 'HVAC' },
      { value: 'Electrical', label: 'Electrical' },
      { value: 'Plumbing', label: 'Plumbing' }
    ],
    value: seedCtx.trade,
    mobileGrid2x2: true,
    onChange: (nextTrade) => {
      if (!scopeTouched) {
        scopeInput.value = DEFAULT_TRADE_SCOPES[nextTrade] || DEFAULT_TRADE_SCOPES.all;
      }
      emitContextPreview();
    }
  });
  const tradeGroup = tradeControl.element;

  const scopeGroup = document.createElement('div');
  scopeGroup.className = 'field-group';
  const scopeLabel = document.createElement('label');
  scopeLabel.setAttribute('for', 'authScopeInput');
  scopeLabel.textContent = 'Quote Scope';
  const scopeInput = document.createElement('input');
  scopeInput.id = 'authScopeInput';
  scopeInput.type = 'text';
  scopeInput.placeholder = 'e.g. 200A Panel Upgrade';
  scopeInput.value = seedCtx.quoteScope || DEFAULT_TRADE_SCOPES.all;
  scopeGroup.append(scopeLabel, scopeInput);

  ctxRow.append(tradeGroup, scopeGroup);

  const creditSwitch = createToggleSwitchCard({
    id: 'authCreditCheck',
    label: 'Apply $49 Founder Credit (tools only)',
    badgeText: seedCtx.auditCreditActive ? '-$49.00 preview' : 'Off',
    badgeTone: seedCtx.auditCreditActive ? 'positive' : 'neutral',
    checked: Boolean(seedCtx.auditCreditActive),
    onChange: (flag) => {
      creditSwitch.setBadge(flag ? '-$49.00 preview' : 'Off', flag ? 'positive' : 'neutral');
      emitContextPreview();
    }
  });
  const creditLabel = creditSwitch.element;

  const errorEl = document.createElement('p');
  errorEl.className = 'auth-error';
  errorEl.setAttribute('role', 'alert');
  errorEl.hidden = true;

  const actions = document.createElement('div');
  actions.className = 'auth-gate-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.setAttribute('data-btn', 'nav');
  cancelBtn.textContent = cancelLabel;

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.setAttribute('data-btn', 'cta');
  submitBtn.textContent = 'Sign In to /portal';

  actions.append(cancelBtn, submitBtn);

  const footnote = document.createElement('p');
  footnote.className = 'auth-gate-footnote';
  footnote.textContent = 'Accounts created at Checkout work directly here. Passwords use server-side scrypt hashing and HttpOnly session cookies.';

  const form = document.createElement('form');
  form.className = 'auth-gate-form';
  form.setAttribute('novalidate', 'novalidate');
  form.append(
    tabRow,
    shopGroup,
    emailGroup,
    passwordGroup,
    confirmGroup,
    ctxRow,
    creditLabel,
    errorEl,
    actions
  );

  card.append(header, desc, form, footnote);
  wrapper.append(card);

  function emitContextPreview() {
    if (typeof onContextChange === 'function') {
      const activeTrade = tradeControl.getValue();
      onContextChange({
        trade: activeTrade,
        quoteScope: scopeInput.value.trim() || DEFAULT_TRADE_SCOPES[activeTrade] || DEFAULT_TRADE_SCOPES.all,
        auditCreditActive: creditSwitch.isChecked()
      });
    }
  }

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
  }

  function setMode(nextMode) {
    mode = nextMode === 'register' ? 'register' : 'login';
    const isReg = mode === 'register';
    showError('');
    loginTab.setAttribute('aria-selected', isReg ? 'false' : 'true');
    loginTab.setAttribute('aria-pressed', isReg ? 'false' : 'true');
    registerTab.setAttribute('aria-selected', isReg ? 'true' : 'false');
    registerTab.setAttribute('aria-pressed', isReg ? 'true' : 'false');

    shopGroup.hidden = !isReg;
    confirmGroup.hidden = !isReg;
    ctxRow.hidden = !isReg;
    creditLabel.hidden = !isReg;

    passwordLabel.textContent = isReg ? 'Create Password (min. 8 characters)' : 'Portal Password';
    passwordInput.placeholder = isReg ? 'At least 8 characters' : 'Enter portal password';
    passwordInput.autocomplete = isReg ? 'new-password' : 'current-password';
    submitBtn.textContent = isReg ? 'Create Account & Open /portal' : 'Sign In to /portal';
  }

  setMode(mode);

  scopeInput.addEventListener('input', () => {
    scopeTouched = true;
    emitContextPreview();
  });

  loginTab.addEventListener('click', () => setMode('login'));
  registerTab.addEventListener('click', () => setMode('register'));

  cancelBtn.addEventListener('click', () => {
    if (typeof onCancel === 'function') onCancel();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError('Enter a valid account email address to continue.');
      emailInput.focus();
      return;
    }

    if (mode === 'register') {
      const shopName = shopInput.value.trim();
      if (!shopName) {
        showError('Enter your shop or owner name to create your account.');
        shopInput.focus();
        return;
      }
      if (password.length < 8) {
        showError('Choose a portal password of at least 8 characters.');
        passwordInput.focus();
        return;
      }
      if (confirmInput.value !== password) {
        showError('Passwords do not match.');
        confirmInput.focus();
        return;
      }
    } else if (!password) {
      showError('Enter your Client Portal password.');
      passwordInput.focus();
      return;
    }

    showError('');
    submitBtn.disabled = true;
    const selectedTrade = tradeControl.getValue();
    const authResult = mode === 'register'
      ? await registerPortalAccount({
          email,
          password,
          shopName: shopInput.value.trim(),
          trade: selectedTrade
        })
      : await loginPortalAccount({
          email,
          password,
          trade: selectedTrade
        });
    submitBtn.disabled = false;

    if (!authResult.ok) {
      showError(authResult.error);
      return;
    }

    const effectiveTrade = (authResult.data && authResult.data.buyerTrade) || selectedTrade;
    const session = unlockPortalSession(email, mode === 'register' ? 'register' : 'password', {
      trade: effectiveTrade,
      quoteScope: scopeInput.value.trim() || DEFAULT_TRADE_SCOPES[effectiveTrade] || DEFAULT_TRADE_SCOPES.all,
      auditCreditActive: creditSwitch.isChecked()
    });
    if (typeof onAuthenticated === 'function') {
      onAuthenticated({
        ...session,
        shopName: (authResult.data && authResult.data.buyerShopName) || shopInput.value.trim()
      });
    }
  });

  return {
    element: wrapper,
    focusInitial() {
      emailInput.focus();
    },
    destroy() {}
  };
}

let activeOverlayCleanup = null;

function closePortalGateOverlay() {
  if (typeof activeOverlayCleanup === 'function') {
    const fn = activeOverlayCleanup;
    activeOverlayCleanup = null;
    fn();
  }
}

function openPortalGateOverlay({
  targetHref = '/portal',
  headingText = 'Sign in to Client Portal',
  onAuthenticated
} = {}) {
  closePortalGateOverlay();
  const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const backdrop = document.createElement('div');
  backdrop.id = 'portalGateOverlay';
  backdrop.className = 'modal-backdrop open portal-gate-overlay';

  const cleanupOverlay = () => {
    document.removeEventListener('keydown', onKeyDown, true);
    cardHandle.destroy();
    backdrop.remove();
    if (returnFocus && document.contains(returnFocus)) {
      returnFocus.focus({ preventScroll: true });
    }
  };

  const dismiss = () => {
    activeOverlayCleanup = null;
    cleanupOverlay();
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
  };

  const cardHandle = buildAuthGateCard({
    headingText,
    cancelLabel: 'Back',
    initialContext: readPortalContext(),
    onCancel: dismiss,
    onAuthenticated: (session) => {
      activeOverlayCleanup = null;
      cleanupOverlay();
      if (typeof onAuthenticated === 'function') {
        onAuthenticated(session);
      } else {
        window.location.assign(targetHref);
      }
    }
  });

  backdrop.appendChild(cardHandle.element);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) dismiss();
  });

  document.body.appendChild(backdrop);
  document.addEventListener('keydown', onKeyDown, true);
  activeOverlayCleanup = cleanupOverlay;
  cardHandle.focusInitial();
}

function bindPortalGateLinks() {
  if (typeof document === 'undefined' || document.body.dataset.portalGateLinksBound === '1') return;
  document.body.dataset.portalGateLinksBound = '1';
  document.addEventListener('click', (event) => {
    const anchor = event.target && event.target.closest ? event.target.closest('a[href="/portal"]') : null;
    if (!anchor) return;
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (currentPath === '/portal' || isPortalUnlocked()) return;
    event.preventDefault();
    event.stopPropagation();
    openPortalGateOverlay({ targetHref: '/portal' });
  }, true);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindPortalGateLinks);
  } else {
    bindPortalGateLinks();
  }
}
