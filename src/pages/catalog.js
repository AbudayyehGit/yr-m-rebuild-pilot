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
import { createCatalogToolCard, createCatalogToolTrialModal } from '../modules/catalog-tool-card.js';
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
  bindCartDrawerShell,
  syncRobotsAndCanonicalMeta
} from '../modules/dom-helpers.js';
import { createSegmentedRadioGroup, attachToolShortcuts } from '../modules/ergonomic-controls.js';
import '../modules/num-formatter.js';

let cartState = loadCartState();
let activeTier = 'all';
let activeTrade = 'all';
let activeSort = 'rank';
const cardControllers = new Map();
let activeTrialToolId = null;
let activeTrialModalCtrl = null;
let activeTrialTriggerEl = null;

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
  if (activeTrialToolId && activeTrialModalCtrl) {
    activeTrialModalCtrl.setInBuild(isToolSelectedInCart(activeTrialToolId));
  }
}

function closeToolTrial({ restoreFocus = true } = {}) {
  const backdrop = document.getElementById('catalogTrialBackdrop');
  if (backdrop) {
    backdrop.hidden = true;
    backdrop.replaceChildren();
  }
  document.body.classList.remove('is-modal-open');

  const closedToolId = activeTrialToolId;
  const triggerEl = activeTrialTriggerEl;
  if (closedToolId) {
    const cardCtrl = cardControllers.get(closedToolId);
    if (cardCtrl) cardCtrl.setTrialActive(false);
  }

  activeTrialToolId = null;
  activeTrialModalCtrl = null;
  activeTrialTriggerEl = null;

  if (restoreFocus) {
    if (triggerEl && triggerEl.isConnected) {
      triggerEl.focus({ preventScroll: true });
    } else if (closedToolId) {
      const cardCtrl = cardControllers.get(closedToolId);
      if (cardCtrl) cardCtrl.focusTryButton();
    }
  }
}

function openToolTrial(toolId, triggerEl = null, { focusFirst = true } = {}) {
  const cardCtrl = cardControllers.get(toolId);
  const backdrop = document.getElementById('catalogTrialBackdrop');
  if (!cardCtrl || !backdrop) return;

  closeMobileMenu();
  closeCartDrawer();

  if (activeTrialToolId && activeTrialToolId !== toolId) {
    const prevCtrl = cardControllers.get(activeTrialToolId);
    if (prevCtrl) prevCtrl.setTrialActive(false);
  }

  const state = {
    tool: cardCtrl.tool,
    engine: cardCtrl.engine,
    values: cardCtrl.values,
    isInBuild: isToolSelectedInCart(toolId)
  };

  activeTrialToolId = toolId;
  activeTrialTriggerEl = triggerEl || null;
  cardCtrl.setTrialActive(true);

  const modalCtrl = createCatalogToolTrialModal({
    tool: state.tool,
    engine: state.engine,
    values: state.values,
    isInBuild: state.isInBuild,
    onToggleBuild: (tool, shouldInclude) => {
      handleToggleBuild(tool, shouldInclude);
      cardCtrl.setInBuild(shouldInclude);
    },
    onValuesChange: () => {
      cardCtrl.syncPreview();
    },
    onClose: () => closeToolTrial({ restoreFocus: true })
  });

  activeTrialModalCtrl = modalCtrl;
  backdrop.replaceChildren(modalCtrl.element);
  backdrop.hidden = false;
  document.body.classList.add('is-modal-open');

  if (focusFirst) {
    window.setTimeout(() => {
      if (activeTrialModalCtrl === modalCtrl) {
        modalCtrl.focusInitial();
      }
    }, 30);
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
    setNodeText('buildTierLabel', '$49.00 Audit credited once per order containing tools (30-day window); +5% off per additional tool (tools only; confirm stacking rules on /terms).');
    setNodeText('buildFoundingSum', '');
  } else if (bundle.toolCount === 0 && bundle.buildCount === 0 && bundle.auditCount > 0) {
    setNodeText('buildCountLabel', '1 × Sheet & Quote Audit');
    setNodeText('buildTierLabel', 'Founder credit applies to tool orders only · $49.00 credited toward any tool within 30 days (limit 1)');
    setNodeText('buildFoundingSum', '');
  } else {
    const selectedCount = bundle.toolCount + bundle.buildCount;
    setNodeText('buildCountLabel', `${selectedCount} item${selectedCount === 1 ? '' : 's'} selected`);
    const parts = [];
    if (bundle.discountBps > 0) {
      const capTag = bundle.discountBps >= 2500 ? ' max' : '';
      parts.push(`${bundle.discountBps / 100}%${capTag} off entire purchase (-${fmtUSDCents(bundle.multiToolDiscountCents)})`);
    } else {
      parts.push('Add another tool for 5% off entire purchase (max 25%)');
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
    emptyMessage: `${CART_UI_STRINGS.emptyCartText}. Click "Select Tool" on any tool ($129.00–$199.00) or add the standalone $49.00 Sheet & Quote Audit (limit 1).`,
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

let sortGroupControl = null;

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
  const host = document.getElementById('catalogSortSelect');
  if (!host) return;
  if (!sortGroupControl) {
    sortGroupControl = createSegmentedRadioGroup({
      id: 'catalogSortSelect',
      ariaLabel: 'Sort catalog tools',
      options: CATALOG_SORT_OPTIONS.map((opt) => ({ value: opt.key, label: opt.label })),
      value: activeSort,
      onChange: (nextSort) => {
        activeSort = nextSort;
        syncToolbarMeta();
        syncUrlParams();
        renderCatalogGrid();
      }
    });
    host.replaceWith(sortGroupControl.groupEl);
  } else {
    sortGroupControl.setValue(activeSort, false);
  }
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
  if (activeTrialToolId) {
    closeToolTrial({ restoreFocus: false });
  }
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
        onOpenTrial: (id, triggerBtn) => openToolTrial(id, triggerBtn, { focusFirst: true })
      });
      cardControllers.set(tool.id, ctrl);
      return ctrl.element;
    });
    host.replaceChildren(...cards);
  }

  setNodeText('catalogCountOut', formatCatalogStatus(visible.length));

  if (expandToolId && cardControllers.has(expandToolId)) {
    openToolTrial(expandToolId, null, { focusFirst: false });
  }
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

  const trialBackdrop = document.getElementById('catalogTrialBackdrop');
  if (trialBackdrop) {
    trialBackdrop.addEventListener('click', (event) => {
      if (event.target === trialBackdrop) {
        closeToolTrial({ restoreFocus: true });
      }
    });
  }

  attachToolShortcuts({
    isActive: () => Boolean(activeTrialToolId && activeTrialModalCtrl),
    onSelectNumber: (idx) => (activeTrialModalCtrl ? activeTrialModalCtrl.selectSegmentedIndex(idx) : false),
    onStepPrimary: (delta) => (activeTrialModalCtrl ? activeTrialModalCtrl.stepPrimary(delta) : false),
    onCommit: () => {
      if (activeTrialModalCtrl) activeTrialModalCtrl.toggleInBuild();
    },
    onCloseHelp: () => {
      if (activeTrialToolId) {
        closeToolTrial({ restoreFocus: true });
        return true;
      }
      return false;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !activeTrialToolId) {
      closeCartDrawer();
      closeMobileMenu();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  syncRobotsAndCanonicalMeta();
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
