import {
  AUDIT_ITEM,
  createEmptyBag,
  addItemToBag,
  removeItemFromBag
} from '/src/core-engine.js';
import {
  TRADE_GROUPS,
  TOOL_CATALOG,
  createToolDeviceGraphic
} from '/catalog-data.js';
import {
  loadBagState,
  openBagDrawer,
  closeBagDrawer,
  renderBagDrawer as renderBagDrawerUI
} from '/bag-ui.js';

const fmtUSD = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

let bagState = loadBagState();
let activeTradeFilter = 'all';
let activeSpecTool = null;

function setNodeText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function closeMobileMenu() {
  const menu = document.getElementById('yrMobileMenu');
  const toggle = document.getElementById('navMenuToggle');
  if (menu) menu.hidden = true;
  if (toggle) toggle.setAttribute('aria-expanded', 'false');
}

function renderBagDrawer() {
  renderBagDrawerUI(bagState, {
    emptyMessage: 'Your bag is empty. Add the $39 72h Sheet & Quote Audit or any tool from the catalog.',
    onRemove: (itemId) => {
      bagState = removeItemFromBag(bagState, itemId);
      renderBagDrawer();
    }
  });
}

function openSpecModal(tool) {
  activeSpecTool = tool;
  setNodeText('specModalEyebrow', `${tool.num} · ${tool.eyebrow}`);
  setNodeText('specModalTitle', tool.title);
  setNodeText('specModalSummary', tool.summary);
  setNodeText('specModalPrice', fmtUSD(tool.priceCents));
  setNodeText('specModalTurnaround', tool.turnaround);

  const stage = document.getElementById('specModalStage');
  if (stage) {
    stage.replaceChildren(createToolDeviceGraphic(tool.iconKind));
  }

  const inputsHost = document.getElementById('specInputsList');
  if (inputsHost) {
    inputsHost.replaceChildren(...tool.inputs.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
  }

  const outputsHost = document.getElementById('specOutputsList');
  if (outputsHost) {
    outputsHost.replaceChildren(...tool.outputs.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
  }

  const addBtn = document.getElementById('specAddToolBtn');
  if (addBtn) {
    addBtn.textContent = tool.status === 'live'
      ? `Add Tool — ${fmtUSD(tool.priceCents)}`
      : `Reserve Build — ${fmtUSD(tool.priceCents)}`;
  }

  const modal = document.getElementById('toolSpecModal');
  if (modal) modal.classList.add('open');
}

function closeSpecModal() {
  const modal = document.getElementById('toolSpecModal');
  if (modal) modal.classList.remove('open');
}

function buildToolCard(tool) {
  const card = document.createElement('article');
  card.className = `shop-tool-card ${tool.status === 'live' ? 'is-live' : 'is-placeholder'}`;

  const deviceStage = document.createElement('div');
  deviceStage.className = 'tool-device-stage';
  deviceStage.appendChild(createToolDeviceGraphic(tool.iconKind));

  const body = document.createElement('div');
  body.className = 'shop-tool-body';

  const meta = document.createElement('div');
  meta.className = 'shop-tool-meta';
  meta.textContent = `${tool.num} · ${tool.discipline} · ${tool.status === 'live' ? 'Live' : 'Placeholder'}`;

  const title = document.createElement('h3');
  title.className = 'shop-tool-title';
  title.textContent = tool.title;

  const summary = document.createElement('p');
  summary.className = 'shop-tool-summary';
  summary.textContent = tool.summary;

  const footer = document.createElement('div');
  footer.className = 'shop-tool-footer';

  const price = document.createElement('span');
  price.className = 'shop-tool-price';
  price.textContent = `${fmtUSD(tool.priceCents)} · ${tool.sample}`;

  const actions = document.createElement('div');
  actions.className = 'shop-tool-actions';

  if (tool.status === 'live' && tool.route) {
    const openLink = document.createElement('a');
    openLink.href = tool.route;
    openLink.className = 'btn btn-primary btn-sm';
    openLink.textContent = 'Open Calc';
    actions.appendChild(openLink);
  }

  const specBtn = document.createElement('button');
  specBtn.type = 'button';
  specBtn.className = tool.status === 'live' ? 'btn btn-secondary btn-sm' : 'btn btn-secondary btn-sm';
  specBtn.textContent = tool.status === 'live' ? 'Specs' : 'View Spec';
  specBtn.addEventListener('click', () => openSpecModal(tool));
  actions.appendChild(specBtn);

  footer.append(price, actions);
  body.append(meta, title, summary, footer);
  card.append(deviceStage, body);
  return card;
}

function renderShelves() {
  const host = document.getElementById('tradeShelvesHost');
  if (!host) return;

  const groups = activeTradeFilter === 'all'
    ? TRADE_GROUPS
    : TRADE_GROUPS.filter((g) => g.key === activeTradeFilter);

  let visibleCount = 0;
  const sections = groups.map((group) => {
    const tools = TOOL_CATALOG.filter((t) => t.trade === group.key);
    visibleCount += tools.length;

    const section = document.createElement('section');
    section.className = 'trade-shelf';
    section.setAttribute('aria-label', `${group.label} tools`);

    const heading = document.createElement('div');
    heading.className = 'trade-shelf-head';

    const title = document.createElement('h2');
    title.textContent = `${group.label} (${tools.length})`;

    const sub = document.createElement('span');
    sub.className = 'trade-shelf-sub';
    sub.textContent = group.summary;

    heading.append(title, sub);

    const grid = document.createElement('div');
    grid.className = 'shop-tool-grid';
    grid.append(...tools.map(buildToolCard));

    section.append(heading, grid);
    return section;
  });

  host.replaceChildren(...sections);
  setNodeText('catalogCountOut', `${visibleCount} of ${TOOL_CATALOG.length} tools`);
}

function bindListeners() {
  const navMenuToggle = document.getElementById('navMenuToggle');
  if (navMenuToggle) {
    navMenuToggle.addEventListener('click', () => {
      const menu = document.getElementById('yrMobileMenu');
      if (!menu) return;
      const open = menu.hidden;
      menu.hidden = !open;
      navMenuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  document.querySelectorAll('[data-cat-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTradeFilter = btn.getAttribute('data-cat-filter') || 'all';
      document.querySelectorAll('[data-cat-filter]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderShelves();
    });
  });

  document.querySelectorAll('[data-add-audit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      bagState = addItemToBag(bagState, AUDIT_ITEM);
      renderBagDrawer();
      openBagDrawer();
    });
  });

  const bagTriggerBtn = document.getElementById('bagTriggerBtn');
  if (bagTriggerBtn) {
    bagTriggerBtn.addEventListener('click', () => {
      const drawer = document.getElementById('yrBagDrawer');
      if (drawer && !drawer.hidden) {
        closeBagDrawer();
      } else {
        renderBagDrawer();
        openBagDrawer();
      }
    });
  }
  const bagCloseBtn = document.getElementById('bagCloseBtn');
  if (bagCloseBtn) bagCloseBtn.addEventListener('click', closeBagDrawer);
  const bagBackdrop = document.getElementById('yrBagBackdrop');
  if (bagBackdrop) bagBackdrop.addEventListener('click', closeBagDrawer);
  const bagResetBtn = document.getElementById('bagResetBtn');
  if (bagResetBtn) {
    bagResetBtn.addEventListener('click', () => {
      bagState = createEmptyBag();
      renderBagDrawer();
    });
  }

  const specModal = document.getElementById('toolSpecModal');
  if (specModal) {
    specModal.addEventListener('click', (event) => {
      if (event.target === specModal) closeSpecModal();
    });
  }
  const specCloseBtn = document.getElementById('specCloseBtn');
  if (specCloseBtn) specCloseBtn.addEventListener('click', closeSpecModal);

  const specAddToolBtn = document.getElementById('specAddToolBtn');
  if (specAddToolBtn) {
    specAddToolBtn.addEventListener('click', () => {
      if (!activeSpecTool) return;
      bagState = addItemToBag(bagState, {
        id: activeSpecTool.id,
        name: `${activeSpecTool.num} · ${activeSpecTool.title}`,
        priceCents: activeSpecTool.priceCents,
        creditWindowDays: 0
      });
      renderBagDrawer();
      closeSpecModal();
      openBagDrawer();
    });
  }

  const specAddAuditBtn = document.getElementById('specAddAuditBtn');
  if (specAddAuditBtn) {
    specAddAuditBtn.addEventListener('click', () => {
      bagState = addItemToBag(bagState, AUDIT_ITEM);
      renderBagDrawer();
      closeSpecModal();
      openBagDrawer();
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeSpecModal();
      closeBagDrawer();
      closeMobileMenu();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const tradeParam = params.get('trade');
  if (tradeParam && ['HVAC', 'Electrical', 'Plumbing', 'Ops'].includes(tradeParam)) {
    activeTradeFilter = tradeParam;
    document.querySelectorAll('[data-cat-filter]').forEach((b) => {
      const active = b.getAttribute('data-cat-filter') === activeTradeFilter;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }
  bindListeners();
  renderBagDrawer();
  renderShelves();
});
