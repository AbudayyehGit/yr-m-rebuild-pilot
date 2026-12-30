export function fmtUSDCents(cents) {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function fmtAccountingCents(cents) {
  return (Math.abs(cents) / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export function setNodeText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

export function scrubFormulaCell(value, maxLen = 160) {
  const raw = String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
  if (!raw) return '';
  return /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
}

export function getSafeCheckoutUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    const isStripeHost = parsed.hostname === 'checkout.stripe.com'
      || parsed.hostname === 'buy.stripe.com'
      || parsed.hostname === 'invoice.stripe.com';
    const isSameOrigin = parsed.origin === window.location.origin;
    if (parsed.protocol === 'https:' && (isStripeHost || isSameOrigin)) {
      return parsed.href;
    }
    if (parsed.protocol === 'http:' && isSameOrigin && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return parsed.href;
    }
    return null;
  } catch (_err) {
    return null;
  }
}

export function closeMobileMenu() {
  const menu = document.getElementById('tscMobileMenu');
  const toggle = document.getElementById('navMenuToggle');
  if (menu) menu.hidden = true;
  if (toggle) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-pressed', 'false');
  }
}

export function bindMobileMenuToggle() {
  const navMenuToggle = document.getElementById('navMenuToggle');
  const menu = document.getElementById('tscMobileMenu');
  if (!navMenuToggle || !menu) return;

  navMenuToggle.addEventListener('click', (event) => {
    event.stopPropagation();
    const shouldOpen = menu.hidden;
    menu.hidden = !shouldOpen;
    navMenuToggle.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    navMenuToggle.setAttribute('aria-pressed', shouldOpen ? 'true' : 'false');
  });

  // Close mobile overlay drawer on outside click
  document.addEventListener('click', (event) => {
    if (menu.hidden) return;
    if (menu.contains(event.target) || navMenuToggle.contains(event.target)) return;
    closeMobileMenu();
  });

  // Close mobile overlay drawer on Escape
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      closeMobileMenu();
      navMenuToggle.focus({ preventScroll: true });
    }
  });
}

export function bindCartDrawerShell({ onOpen, onClose, onReset, onCheckout, onContinue }) {
  const cartTriggerBtn = document.getElementById('cartTriggerBtn');
  if (cartTriggerBtn) {
    cartTriggerBtn.addEventListener('click', () => {
      const drawer = document.getElementById('tscCartDrawer');
      if (drawer && !drawer.hidden) {
        onClose();
      } else {
        onOpen();
      }
    });
  }
  const cartCloseBtn = document.getElementById('cartCloseBtn');
  if (cartCloseBtn) cartCloseBtn.addEventListener('click', onClose);
  const cartContinueBtn = document.getElementById('cartContinueBtn');
  if (cartContinueBtn) {
    cartContinueBtn.addEventListener('click', typeof onContinue === 'function' ? onContinue : onClose);
  }
  const cartBackdrop = document.getElementById('tscCartBackdrop');
  if (cartBackdrop) cartBackdrop.addEventListener('click', onClose);
  const cartResetBtn = document.getElementById('cartResetBtn');
  if (cartResetBtn && typeof onReset === 'function') {
    cartResetBtn.addEventListener('click', onReset);
  }
  const cartCheckoutBtn = document.getElementById('cartCheckoutBtn');
  if (cartCheckoutBtn && typeof onCheckout === 'function') {
    cartCheckoutBtn.addEventListener('click', () => {
      if (cartCheckoutBtn.dataset.empty === '1') {
        onClose();
        window.location.assign('/catalog');
        return;
      }
      onCheckout();
    });
  }
}

export function syncRobotsAndCanonicalMeta({ isPmView = false } = {}) {
  if (typeof document === 'undefined' || !document.head) return;
  const rawPath = window.location.pathname || '/';
  const normalizedPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : '/';
  const params = new URLSearchParams(window.location.search || '');
  const hasPmQuery = params.get('view') === 'pm';
  const blockIndexing = Boolean(isPmView || hasPmQuery || normalizedPath === '/admin' || normalizedPath === '/portal');

  let robotsMeta = document.querySelector('meta[name="robots"]');
  if (!robotsMeta) {
    robotsMeta = document.createElement('meta');
    robotsMeta.setAttribute('name', 'robots');
    document.head.appendChild(robotsMeta);
  }
  robotsMeta.setAttribute('content', blockIndexing ? 'noindex, nofollow' : 'index, follow');

  if (!blockIndexing) {
    const cleanHref = `https://youradius.com${normalizedPath === '/' ? '/' : normalizedPath}`;
    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', cleanHref);
  }
}
