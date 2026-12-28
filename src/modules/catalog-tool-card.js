// YouRadius.com — Uniform Plastic-Wrapped Catalog Tool Card
// AI_ENABLED = false | Strict Same-Origin CSP (zero innerHTML / zero inline styles)

import { fmtUSDCents } from './dom-helpers.js';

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
  } else {
    control = document.createElement('input');
    control.id = id;
    control.type = 'number';
    if (field.step) control.step = field.step;
    if (field.min !== undefined) control.min = String(field.min);
    control.value = String(values[field.key]);
    control.addEventListener('input', () => {
      values[field.key] = control.value;
      onChange();
    });
  }

  wrap.append(label, control);
  return { wrap, control };
}

function buildWorkOrderText(tool, engine, result) {
  const lines = [
    `YOURADIUS.COM · ${engine.docPrefix} WORK-ORDER SHEET`,
    `#${tool.rank} · ${tool.name}`,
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
 * Creates a reusable plastic-wrapped retail package card for any of the 16 tools.
 * Returns { element, setInBuild, setExpanded }.
 */
export function createCatalogToolCard({ tool, engine, isInBuild = false, onToggleBuild, initialExpanded = false }) {
  const card = document.createElement('article');
  card.className = 'pkg-card is-wrapped';
  card.id = `card-${tool.id}`;
  card.setAttribute('data-tool-id', tool.id);
  card.setAttribute('data-tool-rank', String(tool.rank));

  const values = {};
  engine.fields.forEach((f) => {
    values[f.key] = f.value;
  });
  let currentInBuild = Boolean(isInBuild);
  let expanded = false;
  let lastResult = null;
  let firstControl = null;

  // 1. Uniform card header — exact tool name in bold black letters (#000000)
  const header = document.createElement('header');
  header.className = 'pkg-header';

  const metaRow = document.createElement('div');
  metaRow.className = 'pkg-meta-row';

  const metaText = document.createElement('span');
  metaText.className = 'pkg-meta-text';
  metaText.textContent = `#${tool.rank} · ${tool.tierGroup} · ${tool.trade}`;

  const inBuildBadge = document.createElement('span');
  inBuildBadge.className = 'pkg-in-build-badge';
  inBuildBadge.textContent = 'In Build';
  inBuildBadge.hidden = !currentInBuild;

  metaRow.append(metaText, inBuildBadge);

  const title = document.createElement('h3');
  title.className = 'pkg-title';
  title.textContent = tool.name;

  const priceRow = document.createElement('div');
  priceRow.className = 'pkg-price-row';
  const foundingPrice = document.createElement('strong');
  foundingPrice.className = 'pkg-price-founding';
  foundingPrice.textContent = `${fmtUSDCents(tool.foundingPriceCents)} founding`;
  const regPrice = document.createElement('span');
  regPrice.className = 'pkg-price-reg';
  regPrice.textContent = `Reg ${fmtUSDCents(tool.regPriceCents)} · $${tool.hourlyRateDollars}/hr`;
  priceRow.append(foundingPrice, regPrice);

  header.append(metaRow, title, priceRow);

  // 2. Semantic figure with cropped representative photo + concise caption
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

  // 3. Stage housing the live deterministic tool body + plastic-wrap overlay
  const stage = document.createElement('div');
  stage.className = 'pkg-stage';

  const toolBody = document.createElement('div');
  toolBody.className = 'pkg-tool-body';
  toolBody.setAttribute('aria-hidden', 'true');
  if ('inert' in toolBody) toolBody.inert = true;

  // Compact top bar inside expanded view with "Add to build" checkbox + "Done" button
  const buildBar = document.createElement('div');
  buildBar.className = 'pkg-build-bar';

  const checkLabel = document.createElement('label');
  checkLabel.className = 'pkg-build-check';
  const buildCheckbox = document.createElement('input');
  buildCheckbox.type = 'checkbox';
  buildCheckbox.checked = currentInBuild;
  buildCheckbox.setAttribute('aria-label', `Add ${tool.name} to build`);
  const checkText = document.createElement('span');
  checkText.textContent = 'Add to build';
  checkLabel.append(buildCheckbox, checkText);

  const buildPriceHint = document.createElement('span');
  buildPriceHint.className = 'pkg-build-price';
  buildPriceHint.textContent = `${fmtUSDCents(tool.foundingPriceCents)} · 1st full price, +5% off total each extra`;

  const doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'pkg-done-btn';
  doneBtn.setAttribute('data-btn', 'nav');
  doneBtn.textContent = 'Done';

  buildBar.append(checkLabel, buildPriceHint, doneBtn);

  // Summary line
  const summaryEl = document.createElement('p');
  summaryEl.className = 'pkg-summary';
  summaryEl.textContent = tool.summary;

  // Deterministic LCD Screen at TOP of calculator body (results toward top like calculator screen)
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
  toolBody.append(buildBar, summaryEl, calcChassis, utilityRow);

  // 4. Semi-transparent plastic-package wrapper overlay with centered "Try this tool." CTA
  const wrapOverlay = document.createElement('div');
  wrapOverlay.className = 'pkg-wrap-overlay';

  const sheenBanner = document.createElement('div');
  sheenBanner.className = 'pkg-wrap-seal';
  const sealCaption = document.createElement('span');
  sealCaption.className = 'pkg-wrap-tag';
  sealCaption.textContent = 'Live Browser Tool · Preview Sealed';

  const tryBtn = document.createElement('button');
  tryBtn.type = 'button';
  tryBtn.className = 'pkg-try-btn';
  tryBtn.setAttribute('data-btn', 'cta');
  tryBtn.textContent = 'Try this tool.';
  tryBtn.setAttribute('aria-expanded', 'false');

  sheenBanner.append(sealCaption, tryBtn);
  wrapOverlay.appendChild(sheenBanner);

  stage.append(toolBody, wrapOverlay);
  card.append(header, mediaFigure, stage);

  function applyInBuildVisual(flag) {
    currentInBuild = Boolean(flag);
    buildCheckbox.checked = currentInBuild;
    inBuildBadge.hidden = !currentInBuild;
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

  tryBtn.addEventListener('click', () => setExpanded(true, true));
  doneBtn.addEventListener('click', () => setExpanded(false, true));
  bottomDoneBtn.addEventListener('click', () => setExpanded(false, true));

  buildCheckbox.addEventListener('change', () => {
    applyInBuildVisual(buildCheckbox.checked);
    if (typeof onToggleBuild === 'function') {
      onToggleBuild(tool, buildCheckbox.checked);
    }
  });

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
