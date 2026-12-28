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

export function bindBagDrawerShell({ onOpen, onClose, onReset, onCheckout, onContinue }) {
  const bagTriggerBtn = document.getElementById('bagTriggerBtn');
  if (bagTriggerBtn) {
    bagTriggerBtn.addEventListener('click', () => {
      const drawer = document.getElementById('yrBagDrawer');
      if (drawer && !drawer.hidden) {
        onClose();
      } else {
        onOpen();
      }
    });
  }
  const bagCloseBtn = document.getElementById('bagCloseBtn');
  if (bagCloseBtn) bagCloseBtn.addEventListener('click', onClose);
  const bagContinueBtn = document.getElementById('bagContinueBtn');
  if (bagContinueBtn) {
    bagContinueBtn.addEventListener('click', typeof onContinue === 'function' ? onContinue : onClose);
  }
  const bagBackdrop = document.getElementById('yrBagBackdrop');
  if (bagBackdrop) bagBackdrop.addEventListener('click', onClose);
  const bagResetBtn = document.getElementById('bagResetBtn');
  if (bagResetBtn && typeof onReset === 'function') {
    bagResetBtn.addEventListener('click', onReset);
  }
  const bagCheckoutBtn = document.getElementById('bagCheckoutBtn');
  if (bagCheckoutBtn && typeof onCheckout === 'function') {
    bagCheckoutBtn.addEventListener('click', onCheckout);
  }
}
