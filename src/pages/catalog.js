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
import {
  fmtUSDCents,
  setNodeText,
  closeMobileMenu,
  bindMobileMenuToggle,
  bindBagDrawerShell
} from '../modules/dom-helpers.js';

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

function renderBuildSummaryBar() {
  const bundle = bagState.bundle || computeBuildBundleSummary(bagState.items);
  const countLabel = bundle.toolCount === 0
    ? '0 tools selected'
    : `${bundle.toolCount} tool${bundle.toolCount === 1 ? '' : 's'} in build`;
  setNodeText('buildCountLabel', countLabel);

  if (bundle.toolCount === 0) {
    setNodeText('buildTierLabel', 'First tool full price · Every additional tool takes 5% off the total');
    setNodeText('buildFoundingSum', '');
  } else {
    const parts = [bundle.bundleLabel];
    if (bundle.savingsCents > 0) {
      parts.push(`Saving ${fmtUSDCents(bundle.savingsCents)} off ${fmtUSDCents(bundle.rawToolsCents)}`);
    }
    if (bundle.auditCreditCents > 0) {
      parts.push(`${fmtUSDCents(bundle.auditCreditCents)} audit credited`);
    }
    if (bundle.nextTier) {
      parts.push(`Add 1 more tool for ${bundle.nextTier.discountPct}% off total`);
    }
    setNodeText('buildTierLabel', parts.join(' · '));
    setNodeText('buildFoundingSum', bundle.savingsCents > 0 ? `Was ${fmtUSDCents(bundle.rawToolsCents)}` : '');
  }

  setNodeText('buildTotalPrice', fmtUSDCents(bundle.grandTotalCents));
}

function renderBagDrawer() {
  renderBagDrawerUI(bagState, {
    emptyMessage: 'Your Build Bag is empty. Expand any tool and check "Add to build", or add the $49 72-Hour Sheet & Quote Audit.',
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
  if (tierParam && ['core10', 'custom'].includes(tierParam)) {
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
