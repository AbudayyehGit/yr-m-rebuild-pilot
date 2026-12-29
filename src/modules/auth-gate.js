const AUTH_STORAGE_KEY = 'yr_portal_auth_v1';
const CTX_STORAGE_KEY = 'yr_portal_ctx_v1';
const SESSION_TTL_MS = 30 * 60 * 1000;
const TOTP_WINDOW_SECONDS = 30;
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
    // Offline fallback
  }
  return {
    isAdmin: false,
    buyerEmail: null,
    authMethod: 'anonymous',
    adminSecretConfigured: false,
    adminClaimed: false
  };
}

async function syncPortalServerLogin(email, trade = 'all') {
  try {
    const res = await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ action: 'portal_login', email, trade })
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
      error: (json && json.error && json.error.message) || 'Unable to establish portal session.'
    };
  } catch (_err) {
    return { ok: false, error: 'Network error while establishing session.' };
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

export function unlockPortalSession(email, method, context = {}) {
  const safeEmail = typeof email === 'string' && email.trim().length > 0
    ? email.trim()
    : 'shop-owner@local.preview';
  const savedCtx = savePortalContext(context);
  const record = {
    unlocked: true,
    email: safeEmail,
    method: method === 'passkey' ? 'passkey' : method === 'server' ? 'server' : 'totp',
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
  fetch('/api/session', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify({ action: 'portal_logout' })
  }).catch(() => {});
}

function getDemoTotpState() {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const step = Math.floor(nowSeconds / TOTP_WINDOW_SECONDS);
  const secondsLeft = TOTP_WINDOW_SECONDS - (nowSeconds % TOTP_WINDOW_SECONDS);
  const mixed = Math.imul(step ^ 0x5bd1e995, 0x27d4eb2d) >>> 0;
  const code = String(mixed % 1000000).padStart(6, '0');
  return { code, secondsLeft };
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

function createPasskeyIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.1');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const ring = document.createElementNS(SVG_NS, 'circle');
  ring.setAttribute('cx', '8.5');
  ring.setAttribute('cy', '12');
  ring.setAttribute('r', '4');
  const stem = document.createElementNS(SVG_NS, 'path');
  stem.setAttribute('d', 'M12.5 12H21');
  const tooth1 = document.createElementNS(SVG_NS, 'path');
  tooth1.setAttribute('d', 'M17.5 12v3');
  const tooth2 = document.createElementNS(SVG_NS, 'path');
  tooth2.setAttribute('d', 'M20 12v2.2');

  svg.append(ring, stem, tooth1, tooth2);
  return svg;
}

export function buildAuthGateCard({
  onAuthenticated,
  onCancel,
  onContextChange,
  initialContext,
  cancelLabel = 'Back',
  headingText = 'Verify access to /portal'
}) {
  const seedCtx = initialContext || readPortalContext();
  let activeMethod = 'totp';
  let scopeTouched = false;
  let timerId = null;

  const wrapper = document.createElement('div');
  wrapper.className = 'portal-gate-scrim-inner';

  const demoBanner = document.createElement('div');
  demoBanner.className = 'demo-preview-banner';
  demoBanner.textContent = 'DEMO PREVIEW · Client Portal Sign-In';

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
  eyebrow.textContent = 'Authenticator Gate · Local Mockup';

  const title = document.createElement('h3');
  title.id = 'authGateTitle';
  title.textContent = headingText;

  headerCopy.append(eyebrow, title);
  header.append(iconWrap, headerCopy);

  const desc = document.createElement('p');
  desc.className = 'auth-gate-desc';
  desc.textContent = 'Simulated 2-factor check for the client portal preview. No password, email, or SMS is sent.';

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
  emailInput.value = 'owner@yourshop.com';
  emailGroup.append(emailLabel, emailInput);

  // Hydrate preview context: Trade, Quote Scope, Audit Credit
  const ctxRow = document.createElement('div');
  ctxRow.className = 'checkout-row-2';

  const tradeGroup = document.createElement('div');
  tradeGroup.className = 'field-group';
  const tradeLabel = document.createElement('label');
  tradeLabel.setAttribute('for', 'authTradeSelect');
  tradeLabel.textContent = 'Trade';
  const tradeSelect = document.createElement('select');
  tradeSelect.id = 'authTradeSelect';
  tradeSelect.className = 'portal-select';
  [
    { value: 'all', label: 'All Trades' },
    { value: 'HVAC', label: 'HVAC' },
    { value: 'Electrical', label: 'Electrical' },
    { value: 'Plumbing', label: 'Plumbing' }
  ].forEach((opt) => {
    const el = document.createElement('option');
    el.value = opt.value;
    el.textContent = opt.label;
    if (opt.value === seedCtx.trade) el.selected = true;
    tradeSelect.appendChild(el);
  });
  tradeGroup.append(tradeLabel, tradeSelect);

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

  const creditLabel = document.createElement('label');
  creditLabel.className = 'checkbox-line';
  const creditCheck = document.createElement('input');
  creditCheck.type = 'checkbox';
  creditCheck.id = 'authCreditCheck';
  creditCheck.checked = Boolean(seedCtx.auditCreditActive);
  const creditText = document.createElement('span');
  creditText.textContent = 'Apply $49 Founder Credit (tool purchases only) in portal preview.';
  creditLabel.append(creditCheck, creditText);

  const tabRow = document.createElement('div');
  tabRow.className = 'auth-gate-tabs';
  tabRow.setAttribute('role', 'tablist');
  tabRow.setAttribute('aria-label', 'Verification method');

  const totpTab = document.createElement('button');
  totpTab.type = 'button';
  totpTab.setAttribute('data-btn', 'toggle');
  totpTab.setAttribute('role', 'tab');
  totpTab.setAttribute('aria-selected', 'true');
  totpTab.setAttribute('aria-pressed', 'true');
  totpTab.textContent = 'Authenticator Code';

  const passkeyTab = document.createElement('button');
  passkeyTab.type = 'button';
  passkeyTab.setAttribute('data-btn', 'toggle');
  passkeyTab.setAttribute('role', 'tab');
  passkeyTab.setAttribute('aria-selected', 'false');
  passkeyTab.setAttribute('aria-pressed', 'false');
  passkeyTab.textContent = 'Passkey Mock';

  tabRow.append(totpTab, passkeyTab);

  // TOTP panel
  const totpPanel = document.createElement('div');
  totpPanel.className = 'auth-gate-panel';

  const demoBox = document.createElement('div');
  demoBox.className = 'auth-demo-box';

  const demoTop = document.createElement('div');
  demoTop.className = 'auth-demo-top';

  const demoMeta = document.createElement('div');
  const demoLabel = document.createElement('span');
  demoLabel.className = 'auth-demo-label';
  demoLabel.textContent = 'Demo TOTP Code';
  const demoCode = document.createElement('span');
  demoCode.className = 'auth-demo-code';
  demoMeta.append(demoLabel, demoCode);

  const fillBtn = document.createElement('button');
  fillBtn.type = 'button';
  fillBtn.setAttribute('data-btn', 'nav');
  fillBtn.textContent = 'Use Demo Code';

  demoTop.append(demoMeta, fillBtn);

  const progressRow = document.createElement('div');
  progressRow.className = 'auth-progress-row';
  const progress = document.createElement('progress');
  progress.className = 'auth-progress';
  progress.max = TOTP_WINDOW_SECONDS;
  const countdown = document.createElement('span');
  countdown.className = 'auth-countdown';
  progressRow.append(progress, countdown);

  demoBox.append(demoTop, progressRow);

  const codeGroup = document.createElement('div');
  codeGroup.className = 'field-group';
  const codeLabel = document.createElement('label');
  codeLabel.setAttribute('for', 'authCodeInput');
  codeLabel.textContent = '6-Digit Verification Code';
  const codeInput = document.createElement('input');
  codeInput.id = 'authCodeInput';
  codeInput.className = 'auth-code-input';
  codeInput.type = 'text';
  codeInput.inputMode = 'numeric';
  codeInput.maxLength = 6;
  codeInput.placeholder = '000000';
  codeInput.autocomplete = 'one-time-code';
  codeGroup.append(codeLabel, codeInput);

  totpPanel.append(demoBox, codeGroup);

  // Passkey panel
  const passkeyPanel = document.createElement('div');
  passkeyPanel.className = 'auth-gate-panel auth-passkey-box';
  passkeyPanel.hidden = true;

  const passkeyIcon = document.createElement('div');
  passkeyIcon.className = 'auth-passkey-icon';
  passkeyIcon.appendChild(createPasskeyIcon());

  const passkeyText = document.createElement('p');
  passkeyText.className = 'auth-passkey-text';
  passkeyText.textContent = 'Simulate a device passkey (Touch ID / Face ID / Windows Hello) approval to open the local client portal preview.';

  passkeyPanel.append(passkeyIcon, passkeyText);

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
  submitBtn.textContent = 'Verify & Open /portal';

  actions.append(cancelBtn, submitBtn);

  const footnote = document.createElement('p');
  footnote.className = 'auth-gate-footnote';
  footnote.textContent = 'Session stays unlocked in this browser tab only (30 min preview TTL).';

  const form = document.createElement('form');
  form.className = 'auth-gate-form';
  form.setAttribute('novalidate', 'novalidate');
  form.append(emailGroup, ctxRow, creditLabel, tabRow, totpPanel, passkeyPanel, errorEl, actions);

  card.append(header, desc, form, footnote);
  wrapper.append(demoBanner, card);

  function emitContextPreview() {
    if (typeof onContextChange === 'function') {
      onContextChange({
        trade: tradeSelect.value,
        quoteScope: scopeInput.value.trim() || DEFAULT_TRADE_SCOPES[tradeSelect.value] || DEFAULT_TRADE_SCOPES.all,
        auditCreditActive: creditCheck.checked
      });
    }
  }

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
  }

  function refreshDemoTotp() {
    const state = getDemoTotpState();
    demoCode.textContent = state.code;
    progress.value = state.secondsLeft;
    countdown.textContent = `${state.secondsLeft}s`;
  }

  function setMethod(method) {
    activeMethod = method;
    showError('');
    const isTotp = method === 'totp';
    totpTab.setAttribute('aria-selected', isTotp ? 'true' : 'false');
    totpTab.setAttribute('aria-pressed', isTotp ? 'true' : 'false');
    passkeyTab.setAttribute('aria-selected', !isTotp ? 'true' : 'false');
    passkeyTab.setAttribute('aria-pressed', !isTotp ? 'true' : 'false');
    totpPanel.hidden = !isTotp;
    passkeyPanel.hidden = isTotp;
    submitBtn.textContent = isTotp ? 'Verify & Open /portal' : 'Approve Passkey (Preview)';
  }

  function cleanup() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  refreshDemoTotp();
  timerId = window.setInterval(refreshDemoTotp, 1000);

  tradeSelect.addEventListener('change', () => {
    if (!scopeTouched) {
      scopeInput.value = DEFAULT_TRADE_SCOPES[tradeSelect.value] || DEFAULT_TRADE_SCOPES.all;
    }
    emitContextPreview();
  });

  scopeInput.addEventListener('input', () => {
    scopeTouched = true;
    emitContextPreview();
  });

  creditCheck.addEventListener('change', emitContextPreview);

  totpTab.addEventListener('click', () => setMethod('totp'));
  passkeyTab.addEventListener('click', () => setMethod('passkey'));

  fillBtn.addEventListener('click', () => {
    const { code } = getDemoTotpState();
    codeInput.value = code;
    showError('');
    codeInput.focus();
  });

  codeInput.addEventListener('input', () => {
    const digitsOnly = codeInput.value.replace(/\D+/g, '').slice(0, 6);
    if (codeInput.value !== digitsOnly) {
      codeInput.value = digitsOnly;
    }
    if (!errorEl.hidden) showError('');
  });

  cancelBtn.addEventListener('click', () => {
    cleanup();
    if (typeof onCancel === 'function') onCancel();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError('Enter a valid account email address to continue.');
      emailInput.focus();
      return;
    }

    if (activeMethod === 'totp') {
      const entered = codeInput.value.trim();
      const { code } = getDemoTotpState();
      if (!/^\d{6}$/.test(entered)) {
        showError('Enter a 6-digit code, or click Use Demo Code above.');
        codeInput.focus();
        return;
      }
      if (entered !== code) {
        showError(`Code did not match the current demo token (${code}).`);
        codeInput.focus();
        return;
      }
    }

    showError('');
    submitBtn.disabled = true;
    const serverAuth = await syncPortalServerLogin(email, tradeSelect.value);
    submitBtn.disabled = false;
    if (!serverAuth.ok) {
      showError(serverAuth.error);
      return;
    }

    const session = unlockPortalSession(email, activeMethod, {
      trade: tradeSelect.value,
      quoteScope: scopeInput.value.trim() || DEFAULT_TRADE_SCOPES[tradeSelect.value] || DEFAULT_TRADE_SCOPES.all,
      auditCreditActive: creditCheck.checked
    });
    cleanup();
    if (typeof onAuthenticated === 'function') onAuthenticated(session);
  });

  return {
    element: wrapper,
    focusInitial() {
      if (activeMethod === 'totp') {
        codeInput.focus();
      } else {
        submitBtn.focus();
      }
    },
    destroy: cleanup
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
  headingText = 'Verify access to /portal',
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
