// YouRadius.com — Unified 16-Tool Interactive Catalog (/catalog)
// AI_ENABLED = false | Uniform Plastic-Wrapped CatalogToolCard + Build Bag Bundle Sync

import {
  AUDIT_ITEM,
  createEmptyBag,
  addItemToBag,
  toggleToolInBag,
  removeItemFromBag,
  computeBuildBundleSummary
} from '../core/core-engine.js';
import {
  CATALOG_FILTERS,
  TOOL_CATALOG,
  filterTools
} from '../data/catalog-data.js';
import { TOOL_ENGINES } from '../engines/tool-engines.js';
import { createCatalogToolCard } from '../modules/catalog-tool-card.js';
import {
  loadBagState,
  openBagDrawer,
  closeBagDrawer,
  renderBagDrawer as renderBagDrawerUI
} from '../modules/bag-ui.js';
import { readPortalContext } from '../modules/auth-gate.js';
import {
  fmtUSDCents,
  setNodeText,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindBagDrawerShell
} from '../modules/dom-helpers.js';
import '../modules/num-formatter.js';

let bagState = loadBagState();
let activeFilter = 'all';
const cardControllers = new Map();

function isToolSelectedInBag(toolId) {
  return bagState.items.some((entry) => entry.id === toolId);
}

function syncCardCheckboxes() {
  for (const [toolId, ctrl] of cardControllers.entries()) {
    ctrl.setInBuild(isToolSelectedInBag(toolId));
  }
}

function getApplyFounderCredit() {
  return readPortalContext().auditCreditActive;
}

function renderBuildSummaryBar() {
  const applyCredit = getApplyFounderCredit();
  const bundle = computeBuildBundleSummary(bagState.items, { applyFounderCredit: applyCredit });

  if (bundle.toolCount === 0 && bundle.auditCount === 0) {
    setNodeText('buildCountLabel', '0 tools selected');
    setNodeText('buildTierLabel', 'Founder Special: $49.00 credit toward tool purchases · +5% off entire purchase per extra tool');
    setNodeText('buildFoundingSum', '');
  } else if (bundle.toolCount === 0 && bundle.auditCount > 0) {
    setNodeText('buildCountLabel', `${bundle.auditCount} × Sheet & Quote Audit`);
    setNodeText('buildTierLabel', 'Founder credit applies to tool purchases only (not audit)');
    setNodeText('buildFoundingSum', '');
  } else {
    setNodeText('buildCountLabel', `${bundle.toolCount} tool${bundle.toolCount === 1 ? '' : 's'} selected`);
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

  setNodeText('buildTotalPrice', fmtUSDCents(bundle.grandTotalCents));
}

function renderBagDrawer() {
  renderBagDrawerUI(bagState, {
    emptyMessage: 'Your bag is empty. Click "Select Tool" on any tool ($129.00–$199.00) or add the standalone $49.00 Sheet & Quote Audit.',
    applyFounderCredit: getApplyFounderCredit(),
    onToggleCredit: () => {
      renderBagDrawer();
      renderBuildSummaryBar();
    },
    onRemove: (itemId) => {
      bagState = removeItemFromBag(bagState, itemId);
      renderBagDrawer();
      renderBuildSummaryBar();
      syncCardCheckboxes();
    }
  });
}

function handleToggleBuild(tool, shouldInclude) {
  bagState = toggleToolInBag(bagState, tool, shouldInclude);
  renderBagDrawer();
  renderBuildSummaryBar();
}

function renderFilterBar() {
  const host = document.getElementById('catalogFilterBar');
  if (!host) return;
  const buttons = CATALOG_FILTERS.map((f) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-btn', 'toggle');
    btn.setAttribute('data-cat-filter', f.key);
    const active = f.key === activeFilter;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.textContent = f.label;
    btn.addEventListener('click', () => {
      activeFilter = f.key;
      renderFilterBar();
      renderCatalogGrid();
    });
    return btn;
  });
  host.replaceChildren(...buttons);
}

function renderCatalogGrid(expandToolId = null) {
  const host = document.getElementById('tradeShelvesHost');
  if (!host) return;
  cardControllers.clear();

  const visible = filterTools(activeFilter, TOOL_CATALOG);
  const cards = visible.map((tool) => {
    const engine = TOOL_ENGINES[tool.id];
    const ctrl = createCatalogToolCard({
      tool,
      engine,
      isInBuild: isToolSelectedInBag(tool.id),
      onToggleBuild: handleToggleBuild,
      initialExpanded: Boolean(expandToolId && tool.id === expandToolId)
    });
    cardControllers.set(tool.id, ctrl);
    return ctrl.element;
  });

  host.replaceChildren(...cards);
  setNodeText('catalogCountOut', `Showing ${visible.length} of ${TOOL_CATALOG.length} Tools · Ranked 1–16`);
}

function bindListeners() {
  bindMobileMenuToggle();

  document.querySelectorAll('[data-add-audit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      bagState = addItemToBag(bagState, AUDIT_ITEM);
      renderBagDrawer();
      renderBuildSummaryBar();
      openBagDrawer();
    });
  });

  const openBuildBagBtn = document.getElementById('openBuildBagBtn');
  if (openBuildBagBtn) {
    openBuildBagBtn.addEventListener('click', () => {
      renderBagDrawer();
      openBagDrawer();
    });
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

  bindBagDrawerShell({
    onOpen: () => {
      renderBagDrawer();
      openBagDrawer();
    },
    onClose: closeBagDrawer,
    onReset: () => {
      bagState = createEmptyBag();
      renderBagDrawer();
      renderBuildSummaryBar();
      syncCardCheckboxes();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeBagDrawer();
      closeMobileMenu();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const tierParam = params.get('tier');
  const tradeParam = params.get('trade');
  if (tierParam && ['flagship', 'trade', 'field'].includes(tierParam)) {
    activeFilter = tierParam;
  } else if (tradeParam && CATALOG_FILTERS.some((f) => f.key === tradeParam)) {
    activeFilter = tradeParam;
  }

  const toolParam = params.get('tool');
  bindListeners();
  renderFilterBar();
  renderCatalogGrid(toolParam);
  renderBagDrawer();
  renderBuildSummaryBar();

  if (toolParam) {
    const targetCard = document.getElementById(`card-${toolParam}`);
    if (targetCard) {
      window.setTimeout(() => targetCard.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    }
  }
});
