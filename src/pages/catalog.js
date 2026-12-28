// YouRadius.com — Unified 16-Tool Interactive Catalog (/catalog)
// AI_ENABLED = false | Uniform CatalogToolCard + Cart Bundle Sync

import {
  CART_UI_STRINGS,
  createEmptyCart,
  addItemToCart,
  toggleToolInCart,
  removeItemFromCart,
  computeBuildBundleSummary
} from '../core/core-engine.js';
import {
  CATALOG_TRADE_FILTERS,
  CATALOG_SORT_OPTIONS,
  TOOL_CATALOG,
  queryCatalogTools,
  getCatalogItemBySku
} from '../data/catalog-data.js';
import { TOOL_ENGINES } from '../engines/tool-engines.js';
import { createCatalogToolCard } from '../modules/catalog-tool-card.js';
import {
  loadCartState,
  openCartDrawer,
  closeCartDrawer,
  renderCartDrawer as renderCartDrawerUI
} from '../modules/cart-ui.js';
import { readPortalContext } from '../modules/auth-gate.js';
import {
  fmtUSDCents,
  setNodeText,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindCartDrawerShell
} from '../modules/dom-helpers.js';
import '../modules/num-formatter.js';

let cartState = loadCartState();
let activeTier = 'all';
let activeTrade = 'all';
let activeSort = 'rank';
const cardControllers = new Map();

const TIER_LABELS = Object.freeze({
  flagship: 'Flagship',
  trade: 'Trade & Compliance',
  field: 'Field & Calc'
});

function isToolSelectedInCart(toolId) {
  return cartState.items.some((entry) => entry.id === toolId);
}

function syncCardCheckboxes() {
  for (const [toolId, ctrl] of cardControllers.entries()) {
    ctrl.setInBuild(isToolSelectedInCart(toolId));
  }
}

function getApplyFounderCredit() {
  return readPortalContext().auditCreditActive;
}

function renderBuildSummaryBar() {
  const applyCredit = getApplyFounderCredit();
  const bundle = computeBuildBundleSummary(cartState.items, { applyFounderCredit: applyCredit });

  if (bundle.toolCount === 0 && bundle.auditCount === 0 && bundle.buildCount === 0) {
    setNodeText('buildCountLabel', '0 tools selected');
    setNodeText('buildTierLabel', 'Founder Special: $49.00 credit toward any purchase · +5% off entire purchase per extra tool');
    setNodeText('buildFoundingSum', '');
  } else if (bundle.toolCount === 0 && bundle.buildCount === 0 && bundle.auditCount > 0) {
    setNodeText('buildCountLabel', '1 × Sheet & Quote Audit');
    setNodeText('buildTierLabel', bundle.auditCreditCents > 0 ? `Founder Credit -${fmtUSDCents(bundle.auditCreditCents)} (limit 1 audit per cart)` : 'Limit 1 audit per cart');
    setNodeText('buildFoundingSum', bundle.rawGrandTotalCents > bundle.grandTotalCents ? fmtUSDCents(bundle.rawGrandTotalCents) : '');
  } else {
    const selectedCount = bundle.toolCount + bundle.buildCount;
    setNodeText('buildCountLabel', `${selectedCount} item${selectedCount === 1 ? '' : 's'} selected`);
    const parts = [];
    if (bundle.discountBps > 0) {
      parts.push(`${bundle.discountBps / 100}% off entire purchase (-${fmtUSDCents(bundle.multiToolDiscountCents)})`);
    } else {
      parts.push('Add another tool for 5% off entire purchase');
    }
    if (bundle.auditCreditCents > 0) {
      parts.push(`Founder Credit -${fmtUSDCents(bundle.auditCreditCents)}`);
    }
    setNodeText('buildTierLabel', parts.join(' · '));
    setNodeText('buildFoundingSum', bundle.rawGrandTotalCents > bundle.grandTotalCents ? fmtUSDCents(bundle.rawGrandTotalCents) : '');
  }

  setNodeText('buildTotalPrice', fmtUSDCents(bundle.dueTodayCents));
}

function renderCartDrawer() {
  renderCartDrawerUI(cartState, {
    emptyMessage: `${CART_UI_STRINGS.emptyCartText}. Click "Select Tool" on any tool ($129.00–$199.00) or add the standalone $99.00 Sheet & Quote Audit (limit 1).`,
    applyFounderCredit: getApplyFounderCredit(),
    onToggleCredit: () => {
      renderCartDrawer();
      renderBuildSummaryBar();
    },
    onRemove: (itemId) => {
      cartState = removeItemFromCart(cartState, itemId);
      renderCartDrawer();
      renderBuildSummaryBar();
      syncCardCheckboxes();
    }
  });
}

function handleToggleBuild(tool, shouldInclude) {
  cartState = toggleToolInCart(cartState, tool, shouldInclude);
  renderCartDrawer();
  renderBuildSummaryBar();
}

function populateSelect(id, options, selectedValue) {
  const select = document.getElementById(id);
  if (!select) return;
  const nodes = options.map((opt) => {
    const el = document.createElement('option');
    el.value = opt.key;
    el.textContent = opt.label;
    el.selected = opt.key === selectedValue;
    return el;
  });
  select.replaceChildren(...nodes);
}

function hasActiveControls() {
  return activeTier !== 'all' || activeTrade !== 'all' || activeSort !== 'rank';
}

function syncUrlParams() {
  const url = new URL(window.location.href);
  if (activeTier !== 'all') url.searchParams.set('tier', activeTier);
  else url.searchParams.delete('tier');
  if (activeTrade !== 'all') url.searchParams.set('trade', activeTrade);
  else url.searchParams.delete('trade');
  if (activeSort !== 'rank') url.searchParams.set('sort', activeSort);
  else url.searchParams.delete('sort');
  url.searchParams.delete('purpose');
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(null, '', next);
}

function syncToolbarMeta() {
  const resetBtn = document.getElementById('catalogResetFiltersBtn');
  if (resetBtn) resetBtn.hidden = !hasActiveControls();

  const tierChip = document.getElementById('catalogTierChip');
  if (tierChip) {
    if (activeTier !== 'all' && TIER_LABELS[activeTier]) {
      tierChip.hidden = false;
      tierChip.textContent = `${TIER_LABELS[activeTier]} ×`;
      tierChip.setAttribute('aria-label', `Remove ${TIER_LABELS[activeTier]} filter`);
    } else {
      tierChip.hidden = true;
      tierChip.textContent = '';
    }
  }
}

function resetCatalogControls() {
  activeTier = 'all';
  activeTrade = 'all';
  activeSort = 'rank';
  renderTradeBar();
  renderSortControl();
  syncToolbarMeta();
  syncUrlParams();
  renderCatalogGrid();
}

function renderSortControl() {
  populateSelect('catalogSortSelect', CATALOG_SORT_OPTIONS, activeSort);
}

function renderTradeBar() {
  const host = document.getElementById('catalogTradeBar');
  if (!host) return;
  const buttons = CATALOG_TRADE_FILTERS.map((f) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-btn', 'toggle');
    btn.setAttribute('data-trade-filter', f.key);
    if (f.key === 'all') {
      btn.className = 'catalog-trade-all';
    }
    const active = f.key === activeTrade;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.textContent = f.label;
    btn.addEventListener('click', () => {
      if (f.key === 'all') {
        resetCatalogControls();
        return;
      }
      activeTrade = f.key;
      renderTradeBar();
      syncToolbarMeta();
      syncUrlParams();
      renderCatalogGrid();
    });
    return btn;
  });
  host.replaceChildren(...buttons);
}

function formatCatalogStatus(visibleCount) {
  if (visibleCount === TOOL_CATALOG.length && !hasActiveControls()) {
    return `${visibleCount} tools`;
  }
  return `${visibleCount} of ${TOOL_CATALOG.length} tools`;
}

function renderCatalogGrid(expandToolId = null) {
  const host = document.getElementById('tradeShelvesHost');
  if (!host) return;
  cardControllers.clear();

  const visible = queryCatalogTools(
    { tier: activeTier, trade: activeTrade, sortBy: activeSort },
    TOOL_CATALOG
  );

  if (visible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'catalog-empty-state';
    const msg = document.createElement('p');
    msg.textContent = 'No tools match the current filters.';
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.setAttribute('data-btn', 'nav');
    resetBtn.textContent = 'Reset Filters';
    resetBtn.addEventListener('click', resetCatalogControls);
    empty.append(msg, resetBtn);
    host.replaceChildren(empty);
  } else {
    const cards = visible.map((tool) => {
      const engine = TOOL_ENGINES[tool.id];
      const ctrl = createCatalogToolCard({
        tool,
        engine,
        isInBuild: isToolSelectedInCart(tool.id),
        onToggleBuild: handleToggleBuild,
        initialExpanded: Boolean(expandToolId && tool.id === expandToolId)
      });
      cardControllers.set(tool.id, ctrl);
      return ctrl.element;
    });
    host.replaceChildren(...cards);
  }

  setNodeText('catalogCountOut', formatCatalogStatus(visible.length));
}

function bindListeners() {
  bindMobileMenuToggle();

  document.querySelectorAll('[data-sku]:not(.pkg-select-btn)').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = getCatalogItemBySku(btn.getAttribute('data-sku'));
      if (!item) return;
      cartState = addItemToCart(cartState, item);
      renderCartDrawer();
      renderBuildSummaryBar();
      openCartDrawer();
    });
  });

  const openBuildCartBtn = document.getElementById('openBuildCartBtn');
  if (openBuildCartBtn) {
    openBuildCartBtn.addEventListener('click', () => {
      renderCartDrawer();
      openCartDrawer();
    });
  }

  const tierChip = document.getElementById('catalogTierChip');
  if (tierChip) {
    tierChip.addEventListener('click', () => {
      activeTier = 'all';
      syncToolbarMeta();
      syncUrlParams();
      renderCatalogGrid();
    });
  }

  const sortSelect = document.getElementById('catalogSortSelect');
  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      activeSort = sortSelect.value;
      syncToolbarMeta();
      syncUrlParams();
      renderCatalogGrid();
    });
  }

  const resetBtn = document.getElementById('catalogResetFiltersBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', resetCatalogControls);
  }

  const heroJumpLink = document.getElementById('catalogHeroJumpLink');
  if (heroJumpLink) {
    heroJumpLink.addEventListener('click', (event) => {
      const target = document.querySelector('#tradeShelvesHost .pkg-card') || document.getElementById('tradeShelvesHost');
      if (!target) return;
      event.preventDefault();
      const headerBar = document.querySelector('.yr-site-header');
      const headerHeight = headerBar ? headerBar.getBoundingClientRect().height : 0;
      const stickyBar = document.getElementById('buildSummaryBar');
      const stickyHeight = stickyBar ? stickyBar.getBoundingClientRect().height : 0;
      const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - headerHeight - stickyHeight - 16);
      window.scrollTo({ top, behavior: 'smooth' });
    });
  }

  bindCartDrawerShell({
    onOpen: () => {
      renderCartDrawer();
      openCartDrawer();
    },
    onClose: closeCartDrawer,
    onReset: () => {
      cartState = createEmptyCart();
      renderCartDrawer();
      renderBuildSummaryBar();
      syncCardCheckboxes();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeCartDrawer();
      closeMobileMenu();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const tierParam = params.get('tier');
  const tradeParam = params.get('trade');
  const sortParam = params.get('sort');

  if (tierParam && ['flagship', 'trade', 'field'].includes(tierParam)) {
    activeTier = tierParam;
  }
  if (tradeParam) {
    const matchedTrade = CATALOG_TRADE_FILTERS.find((f) => f.key.toLowerCase() === tradeParam.trim().toLowerCase());
    if (matchedTrade) activeTrade = matchedTrade.key;
  }
  if (sortParam && CATALOG_SORT_OPTIONS.some((s) => s.key === sortParam)) {
    activeSort = sortParam;
  }

  const toolParam = params.get('tool');
  bindListeners();
  renderTradeBar();
  renderSortControl();
  syncToolbarMeta();
  renderCatalogGrid(toolParam);
  renderCartDrawer();
  renderBuildSummaryBar();

  if (toolParam) {
    const targetCard = document.getElementById(`card-${toolParam}`);
    if (targetCard) {
      window.setTimeout(() => targetCard.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    }
  }
});
