import {
  AUDIT_ITEM,
  createEmptyBag,
  addItemToBag,
  removeItemFromBag
} from '/src/core-engine.js';
import {
  TRADE_GROUPS,
  TOOL_CATALOG,
  getToolsSortedByDemand,
  createToolDeviceGraphic
} from '/catalog-data.js';
import {
  TOOL_ENGINES,
  fmtUSD
} from '/tool-engines.js';
import {
  loadBagState,
  openBagDrawer,
  closeBagDrawer,
  renderBagDrawer as renderBagDrawerUI
} from '/bag-ui.js';

let bagState = loadBagState();
let activeTradeFilter = 'all';
let activeSortMode = 'demand';
let activeSpecTool = null;
let currentValues = {};
let lastComputed = null;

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

function renderBenchResult(engine) {
  const result = engine.compute(currentValues);
  lastComputed = result;

  const rowsHost = document.getElementById('benchRowsHost');
  if (rowsHost) {
    rowsHost.replaceChildren(...result.rows.map((r) => {
      const row = document.createElement('div');
      row.className = 'lcd-row';
      const label = document.createElement('span');
      label.textContent = r.label;
      const val = document.createElement('span');
      val.textContent = r.value;
      row.append(label, val);
      return row;
    }));
  }

  setNodeText('benchTotalLabel', result.totalLabel);
  setNodeText('benchTotalValue', result.totalValue);
  setNodeText('benchFormulaNote', result.formula);
  setNodeText('benchReportMeta', result.reportMeta);

  const stamp = document.getElementById('benchStamp');
  if (stamp) {
    stamp.textContent = result.badgeText;
    stamp.className = `shop-stamp ${result.badgeTone === 'warn' ? 'is-warn' : 'is-verified'}`;
  }
}

function buildBenchField(field, engine) {
  const wrap = document.createElement('div');
  wrap.className = 'field-group';

  const id = `bench_field_${field.key}`;
  const label = document.createElement('label');
  label.setAttribute('for', id);
  label.textContent = field.label;

  let control;
  if (field.type === 'select') {
    control = document.createElement('select');
    control.id = id;
    control.className = 'bench-select';
    field.options.forEach((opt) => {
      const option = document.createElement('option');
      option.value = opt.value;
      option.textContent = opt.label;
      if (opt.value === field.value) option.selected = true;
      control.appendChild(option);
    });
    control.addEventListener('change', () => {
      currentValues[field.key] = control.value;
      renderBenchResult(engine);
    });
  } else {
    control = document.createElement('input');
    control.id = id;
    control.type = 'number';
    if (field.step) control.step = field.step;
    if (field.min !== undefined) control.min = String(field.min);
    control.value = String(field.value);
    control.addEventListener('input', () => {
      currentValues[field.key] = control.value;
      renderBenchResult(engine);
    });
  }

  wrap.append(label, control);
  return wrap;
}

function openSpecModal(tool) {
  activeSpecTool = tool;
  const engine = TOOL_ENGINES[tool.id];
  if (!engine) return;

  currentValues = {};
  engine.fields.forEach((f) => {
    currentValues[f.key] = f.value;
  });

  setNodeText('specModalEyebrow', `${tool.num} · ${tool.eyebrow}`);
  setNodeText('specModalTitle', tool.title);
  setNodeText('specModalSummary', tool.summary);
  setNodeText('specModalPrice', fmtUSD(tool.priceCents));
  setNodeText('specModalTurnaround', tool.turnaround);
  setNodeText('benchDocNo', `DOC · ${engine.docPrefix}-2026`);
  setNodeText('benchActionNote', '');

  const inputsHost = document.getElementById('benchInputsHost');
  if (inputsHost) {
    inputsHost.replaceChildren(...engine.fields.map((f) => buildBenchField(f, engine)));
  }

  const addBtn = document.getElementById('specAddToolBtn');
  if (addBtn) {
    addBtn.textContent = `Add Tool — ${fmtUSD(tool.priceCents)}`;
  }

  renderBenchResult(engine);

  const modal = document.getElementById('toolSpecModal');
  if (modal) modal.classList.add('open');
}

function closeSpecModal() {
  const modal = document.getElementById('toolSpecModal');
  if (modal) modal.classList.remove('open');
}

function buildWorkOrderText() {
  if (!activeSpecTool || !lastComputed) return '';
  const engine = TOOL_ENGINES[activeSpecTool.id];
  const lines = [
    `YOURADIUS.COM · ${engine ? engine.docPrefix : 'YR'} WORK-ORDER SHEET`,
    `${activeSpecTool.num}. ${activeSpecTool.title}`,
    `${lastComputed.reportMeta}`,
    '----------------------------------------',
    ...lastComputed.rows.map((r) => `${r.label}: ${r.value}`),
    '----------------------------------------',
    `${lastComputed.totalLabel}: ${lastComputed.totalValue}`,
    `Status: ${lastComputed.badgeText}`,
    lastComputed.formula
  ];
  return lines.join('\n');
}

function buildToolCard(tool) {
  const card = document.createElement('article');
  card.className = 'shop-tool-card is-live';

  const deviceStage = document.createElement('div');
  deviceStage.className = 'tool-device-stage';
  const rankChip = document.createElement('span');
  rankChip.className = `demand-rank-chip ${tool.demandRank <= 3 ? 'is-peak' : 'is-std'}`;
  rankChip.textContent = `#${tool.demandRank} · ${tool.demandScore}/100`;
  deviceStage.append(rankChip, createToolDeviceGraphic(tool.iconKind));

  const body = document.createElement('div');
  body.className = 'shop-tool-body';

  const meta = document.createElement('div');
  meta.className = 'shop-tool-meta';
  meta.textContent = `${tool.trade} · ${tool.discipline} · ${tool.demandLabel} Demand`;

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

  const runBtn = document.createElement('button');
  runBtn.type = 'button';
  runBtn.className = 'btn btn-primary btn-sm';
  runBtn.textContent = 'Run Tool';
  runBtn.addEventListener('click', () => openSpecModal(tool));
  actions.appendChild(runBtn);

  if (tool.route) {
    const hubLink = document.createElement('a');
    hubLink.href = tool.route;
    hubLink.className = 'btn btn-secondary btn-sm';
    hubLink.textContent = 'Open Hub';
    actions.appendChild(hubLink);
  }

  footer.append(price, actions);
  body.append(meta, title, summary, footer);
  card.append(deviceStage, body);
  return card;
}

function renderShelves() {
  const host = document.getElementById('tradeShelvesHost');
  if (!host) return;

  if (activeSortMode === 'demand') {
    const filtered = activeTradeFilter === 'all'
      ? TOOL_CATALOG
      : TOOL_CATALOG.filter((t) => t.trade === activeTradeFilter);
    const ranked = getToolsSortedByDemand(filtered);

    const section = document.createElement('section');
    section.className = 'trade-shelf';
    section.setAttribute('aria-label', 'Tools ranked by demand high to low');

    const heading = document.createElement('div');
    heading.className = 'trade-shelf-head';

    const title = document.createElement('h2');
    title.textContent = activeTradeFilter === 'all'
      ? `All Tools · Demand High → Low (${ranked.length})`
      : `${activeTradeFilter} · Demand High → Low (${ranked.length})`;

    const sub = document.createElement('span');
    sub.className = 'trade-shelf-sub';
    sub.textContent = 'Sorted by Los Angeles shop demand score (100 = highest)';

    heading.append(title, sub);

    const grid = document.createElement('div');
    grid.className = 'shop-tool-grid';
    grid.append(...ranked.map(buildToolCard));

    section.append(heading, grid);
    host.replaceChildren(section);
    setNodeText('catalogCountOut', `${ranked.length} of ${TOOL_CATALOG.length} live · Demand High → Low`);
    return;
  }

  const groups = activeTradeFilter === 'all'
    ? TRADE_GROUPS
    : TRADE_GROUPS.filter((g) => g.key === activeTradeFilter);

  let visibleCount = 0;
  const sections = groups.map((group) => {
    const tools = getToolsSortedByDemand(TOOL_CATALOG.filter((t) => t.trade === group.key));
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
  setNodeText('catalogCountOut', `${visibleCount} of ${TOOL_CATALOG.length} live · By Trade`);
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

  document.querySelectorAll('[data-cat-sort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSortMode = btn.getAttribute('data-cat-sort') || 'demand';
      document.querySelectorAll('[data-cat-sort]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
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

  const benchCopyBtn = document.getElementById('benchCopyBtn');
  if (benchCopyBtn) {
    benchCopyBtn.addEventListener('click', async () => {
      const text = buildWorkOrderText();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          setNodeText('benchActionNote', 'Work-order sheet copied to clipboard.');
        } else {
          setNodeText('benchActionNote', 'Copy unavailable in this browser — use Print Sheet.');
        }
      } catch {
        setNodeText('benchActionNote', 'Clipboard blocked — use Print Sheet to save PDF.');
      }
    });
  }

  const benchPrintBtn = document.getElementById('benchPrintBtn');
  if (benchPrintBtn) {
    benchPrintBtn.addEventListener('click', () => {
      window.print();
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
  const toolParam = params.get('tool');
  bindListeners();
  renderBagDrawer();
  renderShelves();
  if (toolParam) {
    const matched = TOOL_CATALOG.find((t) => t.id === toolParam);
    if (matched) openSpecModal(matched);
  }
});
