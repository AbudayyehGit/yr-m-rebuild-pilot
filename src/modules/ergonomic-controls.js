// TrueShopCalc — Ergonomic Tactile Controls & Desktop Keyboard Shortcuts
// AI_ENABLED = false | Strict Same-Origin CSP (zero innerHTML / zero inline style=)

import { parseRawNumber, formatDisplayNumber } from './num-formatter.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createKbd(label) {
  const kbd = document.createElement('kbd');
  kbd.textContent = label;
  return kbd;
}

function createActiveCheckIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('tsc-pill-check-icon');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M3.2 8.4 6.5 11.7 12.8 4.8');
  svg.appendChild(path);
  return svg;
}

function isEditableElement(el) {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') return true;
  return Boolean(el.closest('[contenteditable="true"]'));
}

export function readSwitchState(el) {
  if (!el) return false;
  if (el.getAttribute('role') === 'switch') {
    return el.getAttribute('aria-checked') === 'true';
  }
  return Boolean(el.checked);
}

export function writeSwitchState(el, checked) {
  if (!el) return;
  const flag = Boolean(checked);
  if (el.getAttribute('role') === 'switch') {
    el.setAttribute('aria-checked', flag ? 'true' : 'false');
    el.classList.toggle('is-checked', flag);
  } else if ('checked' in el) {
    el.checked = flag;
  }
}

/**
 * Replaces <= 5 choice <select> dropdowns with single-tap Segmented Radio Pills.
 * Desktop: full-width equal row; Mobile: symmetrical 2x2 grid for 4-item groups.
 */
export function createSegmentedRadioGroup({
  id = '',
  label = '',
  ariaLabel = '',
  options = [],
  value = '',
  mobileGrid2x2 = null,
  shortcutStart = null,
  onChange
}) {
  const wrap = document.createElement('div');
  wrap.className = 'tsc-control-group';

  const groupLabelId = id ? `${id}_label` : `tsc_rg_label_${Math.random().toString(36).slice(2, 8)}`;
  if (label) {
    const labelEl = document.createElement('span');
    labelEl.id = groupLabelId;
    labelEl.className = 'tsc-control-label';
    labelEl.textContent = label;
    wrap.appendChild(labelEl);
  }

  const group = document.createElement('div');
  if (id) group.id = id;
  group.className = 'tsc-segmented-group';
  const count = options.length;
  group.classList.add(`tsc-segmented-group--${Math.min(Math.max(count, 1), 5)}`);
  if (mobileGrid2x2 === true || (mobileGrid2x2 === null && count === 4)) {
    group.classList.add('tsc-segmented-grid-2x2');
  }
  group.setAttribute('role', 'radiogroup');
  if (label) {
    group.setAttribute('aria-labelledby', groupLabelId);
  } else if (ariaLabel) {
    group.setAttribute('aria-label', ariaLabel);
  }

  let currentValue = options.some((o) => o.value === value)
    ? value
    : (options[0] ? options[0].value : '');
  group.dataset.value = currentValue;

  const buttons = [];

  function syncVisual() {
    group.dataset.value = currentValue;
    buttons.forEach((btn, idx) => {
      const active = options[idx].value === currentValue;
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
      btn.classList.toggle('is-active', active);
    });
  }

  function selectValue(nextVal, { emit = true, focusBtn = false } = {}) {
    const idx = options.findIndex((o) => o.value === nextVal);
    if (idx === -1) return false;
    currentValue = nextVal;
    syncVisual();
    if (focusBtn && buttons[idx]) {
      buttons[idx].focus({ preventScroll: true });
    }
    if (emit && typeof onChange === 'function') {
      onChange(currentValue, options[idx]);
    }
    return true;
  }

  options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tsc-radio-pill';
    btn.setAttribute('role', 'radio');
    btn.dataset.value = opt.value;

    const icon = createActiveCheckIcon();
    const textSpan = document.createElement('span');
    textSpan.className = 'tsc-radio-pill-text';
    textSpan.textContent = opt.label;
    btn.append(icon, textSpan);

    if (Number.isInteger(shortcutStart) && shortcutStart + idx <= 5) {
      btn.appendChild(createKbd(String(shortcutStart + idx)));
    }

    btn.addEventListener('click', () => {
      selectValue(opt.value, { emit: true });
    });

    btn.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        const nextIdx = (idx + 1) % options.length;
        selectValue(options[nextIdx].value, { emit: true, focusBtn: true });
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        const prevIdx = (idx - 1 + options.length) % options.length;
        selectValue(options[prevIdx].value, { emit: true, focusBtn: true });
      }
    });

    buttons.push(btn);
    group.appendChild(btn);
  });

  syncVisual();
  wrap.appendChild(group);

  return {
    element: wrap,
    groupEl: group,
    getValue: () => currentValue,
    setValue: (nextVal, emit = false) => selectValue(nextVal, { emit }),
    selectIndex: (zeroIdx, emit = true) => {
      if (zeroIdx < 0 || zeroIdx >= options.length) return false;
      return selectValue(options[zeroIdx].value, { emit });
    },
    focus: () => {
      const activeIdx = Math.max(0, options.findIndex((o) => o.value === currentValue));
      if (buttons[activeIdx]) buttons[activeIdx].focus({ preventScroll: true });
    },
    getButtons: () => buttons.slice()
  };
}

/**
 * Hybrid Numeric Stepper (48x48 - / + buttons + tabular numeric input + preset chips below).
 */
export function createHybridStepper({
  id = '',
  label = '',
  value = 0,
  min = 0,
  max = 1000000,
  step = 1,
  decimals = 0,
  inputMode = 'decimal',
  prefix = '',
  suffix = '',
  presets = [],
  showStepKbd = false,
  onChange
}) {
  const wrap = document.createElement('div');
  wrap.className = 'tsc-control-group tsc-stepper-group';

  const inputId = id || `tsc_step_${Math.random().toString(36).slice(2, 8)}`;
  if (label) {
    const labelEl = document.createElement('label');
    labelEl.className = 'tsc-control-label';
    labelEl.setAttribute('for', inputId);
    labelEl.textContent = label;
    wrap.appendChild(labelEl);
  }

  let currentNum = clampNumber(parseRawNumber(value), min, max);

  function clampNumber(n, minVal, maxVal) {
    const num = typeof n === 'number' ? n : parseRawNumber(n);
    const safe = Number.isFinite(num) ? num : minVal;
    const clamped = Math.min(maxVal, Math.max(minVal, safe));
    const factor = Math.pow(10, Math.max(0, decimals));
    return Math.round(clamped * factor) / factor;
  }

  const row = document.createElement('div');
  row.className = 'tsc-stepper-row';

  const minusBtn = document.createElement('button');
  minusBtn.type = 'button';
  minusBtn.className = 'tsc-step-btn';
  minusBtn.setAttribute('aria-label', `Decrease ${label || 'value'}`);
  const minusGlyph = document.createElement('span');
  minusGlyph.textContent = '−';
  minusGlyph.setAttribute('aria-hidden', 'true');
  minusBtn.appendChild(minusGlyph);
  if (showStepKbd) minusBtn.appendChild(createKbd('-'));

  const affixWrap = document.createElement('div');
  affixWrap.className = 'tsc-input-affix tsc-stepper-input-wrap';
  if (prefix) affixWrap.classList.add('tsc-input-affix--prefix');
  if (suffix) affixWrap.classList.add('tsc-input-affix--suffix');

  if (prefix) {
    const pre = document.createElement('span');
    pre.className = 'tsc-input-affix__prefix';
    pre.setAttribute('aria-hidden', 'true');
    pre.textContent = prefix;
    affixWrap.appendChild(pre);
  }

  const input = document.createElement('input');
  input.id = inputId;
  input.type = 'text';
  input.inputMode = inputMode;
  input.className = 'tsc-num-input tsc-tabular-nums tsc-stepper-input';
  input.dataset.decimals = String(decimals);
  input.dataset.min = String(min);
  input.dataset.max = String(max);
  input.value = formatDisplayNumber(currentNum, decimals);
  input.dataset.cents = String(Math.round(currentNum * 100));
  affixWrap.appendChild(input);

  if (suffix) {
    const suf = document.createElement('span');
    suf.className = 'tsc-input-affix__suffix';
    suf.setAttribute('aria-hidden', 'true');
    suf.textContent = suffix;
    affixWrap.appendChild(suf);
  }

  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.className = 'tsc-step-btn';
  plusBtn.setAttribute('aria-label', `Increase ${label || 'value'}`);
  const plusGlyph = document.createElement('span');
  plusGlyph.textContent = '+';
  plusGlyph.setAttribute('aria-hidden', 'true');
  plusBtn.appendChild(plusGlyph);
  if (showStepKbd) plusBtn.appendChild(createKbd('+'));

  row.append(minusBtn, affixWrap, plusBtn);
  wrap.appendChild(row);

  const chipButtons = [];

  function syncPresetVisual() {
    chipButtons.forEach(({ btn, chip }) => {
      if (chip.mode === 'set') {
        const isMatched = Math.abs(currentNum - chip.value) < 0.001;
        btn.classList.toggle('is-active', isMatched);
        btn.setAttribute('aria-pressed', isMatched ? 'true' : 'false');
      }
    });
  }

  function applyNumeric(nextVal, { emit = true, syncInputText = true } = {}) {
    currentNum = clampNumber(nextVal, min, max);
    input.dataset.cents = String(Math.round(currentNum * 100));
    if (syncInputText) {
      input.value = formatDisplayNumber(currentNum, decimals);
    }
    syncPresetVisual();
    if (emit && typeof onChange === 'function') {
      onChange(currentNum);
    }
  }

  minusBtn.addEventListener('click', () => {
    applyNumeric(currentNum - step, { emit: true, syncInputText: true });
  });

  plusBtn.addEventListener('click', () => {
    applyNumeric(currentNum + step, { emit: true, syncInputText: true });
  });

  input.addEventListener('input', () => {
    const parsed = parseRawNumber(input.value);
    applyNumeric(parsed, { emit: true, syncInputText: false });
  });

  input.addEventListener('blur', () => {
    input.value = formatDisplayNumber(currentNum, decimals);
  });

  if (Array.isArray(presets) && presets.length > 0) {
    const chipRow = document.createElement('div');
    chipRow.className = 'tsc-preset-chips';
    if (presets.length === 4) {
      chipRow.classList.add('tsc-preset-chips--4');
    }
    presets.forEach((chip) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tsc-preset-chip tsc-tabular-nums';
      const txt = document.createElement('span');
      txt.textContent = chip.label;
      btn.appendChild(txt);
      if (chip.kbd) btn.appendChild(createKbd(String(chip.kbd)));
      if (chip.mode === 'set') {
        btn.setAttribute('aria-pressed', 'false');
      }
      btn.addEventListener('click', () => {
        const nextVal = chip.mode === 'add' ? currentNum + chip.value : chip.value;
        applyNumeric(nextVal, { emit: true, syncInputText: true });
      });
      chipButtons.push({ btn, chip });
      chipRow.appendChild(btn);
    });
    wrap.appendChild(chipRow);
    syncPresetVisual();
  }

  return {
    element: wrap,
    input,
    getValue: () => currentNum,
    setValue: (nextVal, emit = false) => applyNumeric(nextVal, { emit, syncInputText: true }),
    stepBy: (delta, emit = true) => applyNumeric(currentNum + (delta * step), { emit, syncInputText: true })
  };
}

/**
 * Full-Row Tactile Toggle Card (role="switch", min-height: 52px)
 * [Label] left, [Live Impact Badge] center, [Toggle Switch] right
 */
export function createToggleSwitchCard({
  id = '',
  label = '',
  badgeText = '',
  badgeTone = 'neutral',
  checked = false,
  kbdText = '',
  onChange
}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  if (id) btn.id = id;
  btn.className = 'tsc-toggle-card';
  btn.setAttribute('role', 'switch');

  const labelWrap = document.createElement('span');
  labelWrap.className = 'tsc-toggle-card__label';
  const labelText = document.createElement('span');
  labelText.textContent = label;
  labelWrap.appendChild(labelText);
  if (kbdText) {
    labelWrap.appendChild(createKbd(kbdText));
  }

  const badge = document.createElement('span');
  badge.className = 'tsc-toggle-card__badge tsc-tabular-nums';
  badge.textContent = badgeText;

  const track = document.createElement('span');
  track.className = 'tsc-switch-track';
  track.setAttribute('aria-hidden', 'true');
  const thumb = document.createElement('span');
  thumb.className = 'tsc-switch-thumb';
  track.appendChild(thumb);

  btn.append(labelWrap, badge, track);

  let isOn = Boolean(checked);

  function sync() {
    btn.setAttribute('aria-checked', isOn ? 'true' : 'false');
    btn.classList.toggle('is-checked', isOn);
  }

  function applyTone(tone) {
    badge.classList.toggle('is-positive', tone === 'positive');
    badge.classList.toggle('is-accent', tone === 'accent');
  }

  sync();
  applyTone(badgeTone);

  btn.addEventListener('click', () => {
    isOn = !isOn;
    sync();
    if (typeof onChange === 'function') {
      onChange(isOn);
    }
  });

  return {
    element: btn,
    isChecked: () => isOn,
    setChecked: (flag, emit = false) => {
      isOn = Boolean(flag);
      sync();
      if (emit && typeof onChange === 'function') {
        onChange(isOn);
      }
    },
    setBadge: (nextText, tone = 'neutral') => {
      badge.textContent = nextText;
      applyTone(tone);
    },
    toggle: () => {
      isOn = !isOn;
      sync();
      if (typeof onChange === 'function') {
        onChange(isOn);
      }
    }
  };
}

/**
 * Collapsed <details> Drawer displaying active override values inside <summary>
 */
export function createOverridesDrawer({ id = '', title = 'Secondary Overrides & Notes' } = {}) {
  const details = document.createElement('details');
  if (id) details.id = id;
  details.className = 'tsc-overrides-drawer';

  const summary = document.createElement('summary');
  summary.className = 'tsc-overrides-summary';

  const titleEl = document.createElement('span');
  titleEl.className = 'tsc-overrides-title';
  titleEl.textContent = title;

  const activeEl = document.createElement('span');
  activeEl.className = 'tsc-overrides-active tsc-tabular-nums';
  activeEl.textContent = 'Defaults active';

  summary.append(titleEl, activeEl);

  const body = document.createElement('div');
  body.className = 'tsc-overrides-body';

  details.append(summary, body);

  return {
    element: details,
    bodyEl: body,
    setActiveSummary: (text) => {
      activeEl.textContent = text;
    }
  };
}

/**
 * Creates a single clean desktop dispatcher keyboard shortcut controller per tool workspace.
 * - Never triggers single-key shortcuts inside inputs, textareas, selects, or contenteditable.
 * - Escape inside an input calls activeElement.blur().
 * - Alt+1..3 always calls e.preventDefault().
 * - Ctrl/Cmd+Enter triggers primary commit CTA.
 * - ? toggles dismissible shortcut legend popover (Escape closes).
 */
export function attachToolShortcuts({
  isActive = () => true,
  onSelectNumber,
  onStepPrimary,
  onToggleSwitch,
  onCommit,
  onToggleHelp,
  onCloseHelp
}) {
  function handleKeyDown(event) {
    if (!isActive()) return;

    const active = document.activeElement;
    const inEditable = isEditableElement(active);

    if (event.key === 'Escape') {
      if (inEditable && active instanceof HTMLElement) {
        event.preventDefault();
        active.blur();
        return;
      }
      if (typeof onCloseHelp === 'function' && onCloseHelp()) {
        event.preventDefault();
      }
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key === 'Enter') {
      if (typeof onCommit === 'function') {
        event.preventDefault();
        onCommit();
      }
      return;
    }

    if (event.altKey && !event.ctrlKey && !event.metaKey) {
      let altIdx = -1;
      if (event.code === 'Digit1' || event.key === '1') altIdx = 0;
      else if (event.code === 'Digit2' || event.key === '2') altIdx = 1;
      else if (event.code === 'Digit3' || event.key === '3') altIdx = 2;
      if (altIdx >= 0) {
        event.preventDefault();
        if (typeof onToggleSwitch === 'function') {
          onToggleSwitch(altIdx);
        }
        return;
      }
    }

    // Never fire single-key shortcuts while typing inside editable fields or with modifiers
    if (inEditable || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (event.key >= '1' && event.key <= '5') {
      const idx = Number(event.key) - 1;
      if (typeof onSelectNumber === 'function' && onSelectNumber(idx)) {
        event.preventDefault();
      }
      return;
    }

    if (event.key === '+' || event.key === '=') {
      if (typeof onStepPrimary === 'function') {
        event.preventDefault();
        onStepPrimary(1);
      }
      return;
    }

    if (event.key === '-' || event.key === '_') {
      if (typeof onStepPrimary === 'function') {
        event.preventDefault();
        onStepPrimary(-1);
      }
      return;
    }

    if (event.key === '?' || (event.shiftKey && event.key === '/')) {
      if (typeof onToggleHelp === 'function') {
        event.preventDefault();
        onToggleHelp();
      }
    }
  }

  document.addEventListener('keydown', handleKeyDown);
  return () => {
    document.removeEventListener('keydown', handleKeyDown);
  };
}
