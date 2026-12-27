export function fmtUSDCents(cents) {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function fmtUSDDollars(dollars) {
  return dollars.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function setNodeText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

export function closeMobileMenu() {
  const menu = document.getElementById('yrMobileMenu');
  const toggle = document.getElementById('navMenuToggle');
  if (menu) menu.hidden = true;
  if (toggle) toggle.setAttribute('aria-expanded', 'false');
}

export function bindMobileMenuToggle() {
  const navMenuToggle = document.getElementById('navMenuToggle');
  if (!navMenuToggle) return;
  navMenuToggle.addEventListener('click', () => {
    const menu = document.getElementById('yrMobileMenu');
    if (!menu) return;
    const shouldOpen = menu.hidden;
    menu.hidden = !shouldOpen;
    navMenuToggle.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  });
}

export function bindBagDrawerShell({ onOpen, onClose, onReset, onCheckout }) {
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
