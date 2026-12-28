// YouRadius.com — Demand-Ranked Catalog Tool Card (Pricing Menu + Live Preview)
// AI_ENABLED = false | Strict Same-Origin CSP (zero innerHTML / zero inline styles)

import { fmtUSDCents } from './dom-helpers.js';
import { parseRawNumber, formatDisplayNumber } from './num-formatter.js';

function getNumericAffixMeta(field) {
  const lbl = String(field.label || '');
  const stepStr = String(field.step || '');
  const valStr = String(field.value || '');
  const hasDollar = /\(\$|\$\//.test(lbl);
  const hasPct = /\(%\)/.test(lbl);
  let decimals = 0;
  if (hasDollar) {
    decimals = 2;
  } else if (stepStr.includes('.')) {
    decimals = stepStr.split('.')[1].length;
  } else if (valStr.includes('.')) {
    decimals = valStr.split('.')[1].length;
  }
  return {
    prefix: hasDollar ? '$' : '',
    suffix: !hasDollar && hasPct ? '%' : '',
    decimals
  };
}

function buildFieldControl(field, values, onChange) {
  const wrap = document.createElement('div');
  wrap.className = 'field-group';

  const id = `pkg_field_${field.toolId}_${field.key}`;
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
      if (opt.value === values[field.key]) option.selected = true;
      control.appendChild(option);
    });
    control.addEventListener('change', () => {
      values[field.key] = control.value;
      onChange();
    });
    wrap.append(label, control);
  } else {
    const meta = getNumericAffixMeta(field);
    const rawNum = parseRawNumber(values[field.key]);
    control = document.createElement('input');
    control.id = id;
    control.type = 'text';
    control.inputMode = 'decimal';
    control.className = 'yr-num-input';
    control.dataset.decimals = String(meta.decimals);
    control.dataset.cents = String(Math.round(rawNum * 100));
    if (field.min !== undefined) control.dataset.min = String(field.min);
    control.value = formatDisplayNumber(rawNum, meta.decimals);
    control.addEventListener('input', () => {
      values[field.key] = control.value;
      onChange();
    });

    const affixWrap = document.createElement('div');
    affixWrap.className = 'yr-input-affix';
    if (meta.prefix) {
      affixWrap.classList.add('yr-input-affix--prefix');
      const pre = document.createElement('span');
      pre.className = 'yr-input-affix__prefix';
      pre.setAttribute('aria-hidden', 'true');
      pre.textContent = meta.prefix;
      affixWrap.appendChild(pre);
    }
    affixWrap.appendChild(control);
    if (meta.suffix) {
      affixWrap.classList.add('yr-input-affix--suffix');
      const suf = document.createElement('span');
      suf.className = 'yr-input-affix__suffix';
      suf.setAttribute('aria-hidden', 'true');
      suf.textContent = meta.suffix;
      affixWrap.appendChild(suf);
    }
    wrap.append(label, affixWrap);
  }

  return { wrap, control };
}

function buildWorkOrderText(tool, engine, result) {
  const lines = [
    `YOURADIUS.COM · ${engine.docPrefix} WORK-ORDER SHEET`,
    `Rank #${tool.rank} · ${tool.name} (${tool.tier} — ${fmtUSDCents(tool.priceCents)})`,
    `${result.reportMeta}`,
    '----------------------------------------',
    ...result.rows.map((r) => `${r.label}: ${r.value}`),
    '----------------------------------------',
    `${result.totalLabel}: ${result.totalValue}`,
    `Status: ${result.badgeText}`,
    result.formula
  ];
  return lines.join('\n');
}

/**
 * Creates a clean Pricing Menu card with Rank #, Tool Name, Tier badge,
 * Price ($199.00 / $149.00 / $129.00), "$49 credit · +5% each add'l" callout,
 * single "Select Tool" action button, and optional expandable live preview.
 */
export function createCatalogToolCard({ tool, engine, isInBuild = false, onToggleBuild, initialExpanded = false }) {
  const card = document.createElement('article');
  card.className = 'pkg-card is-wrapped';
  if (tool.isCoreEssential) {
    card.classList.add('is-core-essential');
  }
  card.id = `card-${tool.id}`;
  card.setAttribute('data-tool-id', tool.id);
  if (tool.sku) card.setAttribute('data-tool-sku', tool.sku);
  card.setAttribute('data-tool-rank', String(tool.rank));
  card.setAttribute('data-tool-tier', tool.tierKey);
  card.setAttribute('data-tool-trade', tool.trade);

  const values = {};
  engine.fields.forEach((f) => {
    values[f.key] = f.value;
  });
  let currentInBuild = Boolean(isInBuild);
  let expanded = false;
  let lastResult = null;
  let firstControl = null;

  // 1. Clean Pricing Menu Header: Rank #, Essential/Tier badges, Tool Name, Price, +5% add'l tool callout, Select Tool
  const header = document.createElement('header');
  header.className = 'pkg-header';

  const metaRow = document.createElement('div');
  metaRow.className = 'pkg-meta-row';

  const rankBadge = document.createElement('span');
  rankBadge.className = 'pkg-rank-badge';
  rankBadge.textContent = `Rank #${tool.rank}`;

  const badgesWrap = document.createElement('div');
  badgesWrap.className = 'pkg-badges-wrap';

  if (tool.isCoreEssential) {
    const coreBadge = document.createElement('span');
    coreBadge.className = 'pkg-essential-badge';
    coreBadge.textContent = 'Core Shop Essential';
    badgesWrap.appendChild(coreBadge);
  }

  const tierBadge = document.createElement('span');
  tierBadge.className = `pkg-tier-badge tier-${tool.tierKey}`;
  tierBadge.textContent = tool.tier;
  badgesWrap.appendChild(tierBadge);

  metaRow.append(rankBadge, badgesWrap);

  const title = document.createElement('h3');
  title.className = 'pkg-title';
  title.textContent = tool.name;

  const taxonomy = document.createElement('div');
  taxonomy.className = 'pkg-taxonomy';
  taxonomy.textContent = tool.trade;

  const priceRow = document.createElement('div');
  priceRow.className = 'pkg-price-row';

  const priceEl = document.createElement('strong');
  priceEl.className = 'pkg-price-founding yr-tabular-nums';
  priceEl.textContent = fmtUSDCents(tool.priceCents);

  const auditCallout = document.createElement('span');
  auditCallout.className = 'pkg-audit-callout';
  auditCallout.textContent = '+5% off each add’l tool';

  priceRow.append(priceEl, auditCallout);

  const selectBtn = document.createElement('button');
  selectBtn.type = 'button';
  selectBtn.className = 'pkg-select-btn';
  selectBtn.setAttribute('data-btn', 'cta');
  if (tool.sku) selectBtn.setAttribute('data-sku', tool.sku);
  selectBtn.setAttribute('aria-pressed', currentInBuild ? 'true' : 'false');
  selectBtn.textContent = currentInBuild ? 'Selected' : 'Select Tool';

  header.append(metaRow, title, taxonomy, priceRow, selectBtn);

  // 2. Semantic figure with cropped interface preview + concise caption
  const mediaFigure = document.createElement('figure');
  mediaFigure.className = 'pkg-figure';
  const mediaFrame = document.createElement('div');
  mediaFrame.className = 'pkg-figure-frame';
  const img = document.createElement('img');
  img.src = tool.image;
  img.alt = tool.imageAlt;
  img.className = 'pkg-figure-img';
  img.loading = 'lazy';
  img.decoding = 'async';
  mediaFrame.appendChild(img);
  const figcaption = document.createElement('figcaption');
  figcaption.className = 'pkg-figure-cap';
  figcaption.textContent = tool.caption;
  mediaFigure.append(mediaFrame, figcaption);

  // 3. Stage housing the live interactive calculator preview + sealed overlay
  const stage = document.createElement('div');
  stage.className = 'pkg-stage';

  const toolBody = document.createElement('div');
  toolBody.className = 'pkg-tool-body';
  toolBody.setAttribute('aria-hidden', 'true');
  if ('inert' in toolBody) toolBody.inert = true;

  const buildBar = document.createElement('div');
  buildBar.className = 'pkg-build-bar';

  const summaryEl = document.createElement('p');
  summaryEl.className = 'pkg-summary';
  summaryEl.textContent = tool.summary;

  const doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'pkg-done-btn';
  doneBtn.setAttribute('data-btn', 'nav');
  doneBtn.textContent = 'Done';

  buildBar.append(summaryEl, doneBtn);

  // LCD readout at TOP of calculator body
  const calcChassis = document.createElement('div');
  calcChassis.className = 'pkg-calc-chassis';

  const calcTop = document.createElement('div');
  calcTop.className = 'calc-header';
  const docLabel = document.createElement('span');
  docLabel.textContent = `DOC · ${engine.docPrefix}-2026`;
  const stampEl = document.createElement('span');
  stampEl.className = 'shop-stamp is-verified';
  stampEl.textContent = 'LIVE TOOL';
  calcTop.append(docLabel, stampEl);

  const lcd = document.createElement('div');
  lcd.className = 'lcd-readout';
  lcd.setAttribute('aria-live', 'polite');

  const totalRow = document.createElement('div');
  totalRow.className = 'lcd-row lcd-total pkg-lcd-top-total';
  const totalLabelEl = document.createElement('span');
  const totalValueEl = document.createElement('span');
  totalRow.append(totalLabelEl, totalValueEl);

  const rowsHost = document.createElement('div');
  rowsHost.className = 'bench-lcd-rows';

  lcd.append(totalRow, rowsHost);

  const inputsGrid = document.createElement('div');
  inputsGrid.className = 'calc-inputs';

  const formulaDetails = document.createElement('details');
  formulaDetails.className = 'pkg-formula-details';
  const formulaSummary = document.createElement('summary');
  formulaSummary.textContent = 'Formula & Method Note';
  const formulaText = document.createElement('p');
  formulaText.className = 'calc-formula-note';
  formulaDetails.append(formulaSummary, formulaText);

  const utilityRow = document.createElement('div');
  utilityRow.className = 'pkg-utility-row';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.setAttribute('data-btn', 'nav');
  copyBtn.textContent = 'Copy Sheet';
  const copyNote = document.createElement('span');
  copyNote.className = 'yr-inline-note';
  copyNote.setAttribute('aria-live', 'polite');

  const bottomDoneBtn = document.createElement('button');
  bottomDoneBtn.type = 'button';
  bottomDoneBtn.setAttribute('data-btn', 'nav');
  bottomDoneBtn.textContent = 'Done';

  utilityRow.append(copyBtn, bottomDoneBtn, copyNote);

  function renderComputation() {
    const res = engine.compute(values);
    lastResult = res;
    totalLabelEl.textContent = res.totalLabel;
    totalValueEl.textContent = res.totalValue;
    stampEl.textContent = res.badgeText;
    stampEl.className = `shop-stamp ${res.badgeTone === 'warn' ? 'is-warn' : 'is-verified'}`;
    formulaText.textContent = res.formula;

    const rowNodes = res.rows.map((r) => {
      const row = document.createElement('div');
      row.className = 'lcd-row';
      const k = document.createElement('span');
      k.textContent = r.label;
      const v = document.createElement('span');
      v.textContent = r.value;
      row.append(k, v);
      return row;
    });
    rowsHost.replaceChildren(...rowNodes);
  }

  engine.fields.forEach((field, idx) => {
    const built = buildFieldControl({ ...field, toolId: tool.id }, values, renderComputation);
    inputsGrid.appendChild(built.wrap);
    if (idx === 0) firstControl = built.control;
  });

  calcChassis.append(calcTop, lcd, inputsGrid, formulaDetails);
  toolBody.append(buildBar, calcChassis, utilityRow);

  // 4. Sealed preview overlay with "Try this tool." toggle
  const wrapOverlay = document.createElement('div');
  wrapOverlay.className = 'pkg-wrap-overlay';

  const sheenBanner = document.createElement('div');
  sheenBanner.className = 'pkg-wrap-seal';
  const sealCaption = document.createElement('span');
  sealCaption.className = 'pkg-wrap-tag';
  sealCaption.textContent = 'Live Browser Preview';

  const tryBtn = document.createElement('button');
  tryBtn.type = 'button';
  tryBtn.className = 'pkg-try-btn';
  tryBtn.setAttribute('data-btn', 'nav');
  tryBtn.textContent = 'Try this tool.';
  tryBtn.setAttribute('aria-expanded', 'false');

  sheenBanner.append(sealCaption, tryBtn);
  wrapOverlay.appendChild(sheenBanner);

  stage.append(toolBody, wrapOverlay);
  card.append(header, mediaFigure, stage);

  function applyInBuildVisual(flag) {
    currentInBuild = Boolean(flag);
    selectBtn.setAttribute('aria-pressed', currentInBuild ? 'true' : 'false');
    selectBtn.textContent = currentInBuild ? 'Selected' : 'Select Tool';
    card.classList.toggle('is-in-build', currentInBuild);
  }

  function setExpanded(nextOpen, shouldFocus = false) {
    expanded = Boolean(nextOpen);
    card.classList.toggle('is-wrapped', !expanded);
    card.classList.toggle('is-expanded', expanded);
    wrapOverlay.hidden = expanded;
    tryBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    if (expanded) {
      toolBody.removeAttribute('aria-hidden');
      if ('inert' in toolBody) toolBody.inert = false;
      if (shouldFocus && firstControl) {
        window.setTimeout(() => {
          firstControl.focus({ preventScroll: true });
        }, 40);
      }
      if (shouldFocus) {
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    } else {
      toolBody.setAttribute('aria-hidden', 'true');
      if ('inert' in toolBody) toolBody.inert = true;
      copyNote.textContent = '';
      if (shouldFocus) {
        tryBtn.focus({ preventScroll: true });
      }
    }
  }

  selectBtn.addEventListener('click', () => {
    const nextState = !currentInBuild;
    applyInBuildVisual(nextState);
    if (typeof onToggleBuild === 'function') {
      onToggleBuild(tool, nextState);
    }
  });

  tryBtn.addEventListener('click', () => setExpanded(true, true));
  doneBtn.addEventListener('click', () => setExpanded(false, true));
  bottomDoneBtn.addEventListener('click', () => setExpanded(false, true));

  copyBtn.addEventListener('click', async () => {
    if (!lastResult) return;
    const text = buildWorkOrderText(tool, engine, lastResult);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copyNote.textContent = 'Sheet copied.';
      } else {
        copyNote.textContent = 'Copy unavailable in this browser.';
      }
    } catch {
      copyNote.textContent = 'Clipboard blocked by browser.';
    }
  });

  renderComputation();
  applyInBuildVisual(currentInBuild);
  if (initialExpanded) {
    setExpanded(true, false);
  }

  return {
    element: card,
    setInBuild: applyInBuildVisual,
    setExpanded
  };
}
