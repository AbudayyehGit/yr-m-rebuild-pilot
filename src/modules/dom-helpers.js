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

export function closeMobileMenu() {
  const menu = document.getElementById('yrMobileMenu');
  const toggle = document.getElementById('navMenuToggle');
  if (menu) menu.hidden = true;
  if (toggle) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-pressed', 'false');
  }
}

export function bindMobileMenuToggle() {
  const navMenuToggle = document.getElementById('navMenuToggle');
  const menu = document.getElementById('yrMobileMenu');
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
      const drawer = document.getElementById('yrCartDrawer');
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
  const cartBackdrop = document.getElementById('yrCartBackdrop');
  if (cartBackdrop) cartBackdrop.addEventListener('click', onClose);
  const cartResetBtn = document.getElementById('cartResetBtn');
  if (cartResetBtn && typeof onReset === 'function') {
    cartResetBtn.addEventListener('click', onReset);
  }
  const cartCheckoutBtn = document.getElementById('cartCheckoutBtn');
  if (cartCheckoutBtn && typeof onCheckout === 'function') {
    cartCheckoutBtn.addEventListener('click', onCheckout);
  }
}
