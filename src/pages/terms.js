// YouRadius.com — Terms & Pricing Route Controller
import { createEmptyCart, removeItemFromCart } from '../core/core-engine.js';
import { readPortalContext } from '../modules/auth-gate.js';
import {
  loadCartState,
  openCartDrawer,
  closeCartDrawer,
  renderCartDrawer as renderCartDrawerUI
} from '../modules/cart-ui.js';
import {
  closeMobileMenu,
  bindMobileMenuToggle,
  bindCartDrawerShell,
  syncRobotsAndCanonicalMeta
} from '../modules/dom-helpers.js';

let cartState = loadCartState();

function renderCartDrawer() {
  renderCartDrawerUI(cartState, {
    emptyMessage: 'Your cart is empty. Select tools in the catalog or start with the $49.00 Trade Quote & Sheet Audit.',
    applyFounderCredit: Boolean(readPortalContext().auditCreditActive),
    onToggleCredit: renderCartDrawer,
    onRemove: (itemId) => {
      cartState = removeItemFromCart(cartState, itemId);
      renderCartDrawer();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  syncRobotsAndCanonicalMeta();
  bindMobileMenuToggle();
  bindCartDrawerShell({
    onOpen: () => {
      closeMobileMenu();
      renderCartDrawer();
      openCartDrawer();
    },
    onClose: closeCartDrawer,
    onReset: () => {
      cartState = createEmptyCart();
      renderCartDrawer();
    },
    onCheckout: () => {
      closeCartDrawer();
      window.location.assign('/#sec-cart');
    }
  });
  renderCartDrawer();
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeCartDrawer();
      closeMobileMenu();
    }
  });
});
