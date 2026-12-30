// TrueShopCalc — Unified 3-Tool Shop Operations Workbench
// Quote Calculator | Dispatch Board | Job-Costing Tool
// AI_ENABLED = false | Strict Same-Origin CSP (zero innerHTML / zero inline styles)

import {
  QUOTE_TRADES,
  QUOTE_SCOPES,
  QUOTE_TRADE_PRESETS,
  QUOTE_TAX_MODES,
  DISPATCH_TRUCKS,
  DISPATCH_URGENCIES,
  DISPATCH_WINDOWS,
  createInitialQuoteState,
  createInitialDispatchState,
  createInitialCostingState,
  computeQuoteWorkbench,
  computeDispatchWorkbench,
  computeJobCostingWorkbench,
  loadWorkbenchSnapshots,
  saveWorkbenchSnapshot,
  exportSnapshotsAsJson,
  exportSnapshotsAsCsv
} from '../engines/workbench-engines.js';
import {
  createKbd,
  createSegmentedRadioGroup,
  createHybridStepper,
  createToggleSwitchCard,
  createOverridesDrawer,
  attachToolShortcuts
} from './ergonomic-controls.js';
import { openGbbModal } from './gbb-modal.js';
import { fmtUSDCents } from './dom-helpers.js';

const TOOL_TABS = Object.freeze([
  { value: 'quote', label: 'Quote Calculator', cta: 'Lock Quote', loopCta: 'Send to Dispatch', nextTool: 'dispatch' },
  { value: 'dispatch', label: 'Dispatch Board', cta: 'Assign & Dispatch', loopCta: 'Open Job Cost', nextTool: 'costing' },
  { value: 'costing', label: 'Job-Costing Tool', cta: 'Save Cost Snapshot', loopCta: 'Open Quote', nextTool: 'quote' }
]);

function createTextField({ id, label, value = '', placeholder = '', onInput }) {
  const wrap = document.createElement('div');
  wrap.className = 'tsc-control-group';

  const labelEl = document.createElement('label');
  labelEl.className = 'tsc-control-label';
  labelEl.setAttribute('for', id);
  labelEl.textContent = label;

  const input = document.createElement('input');
  input.id = id;
  input.type = 'text';
  input.className = 'tsc-text-input';
  input.value = value;
  input.placeholder = placeholder;
  input.addEventListener('input', () => {
    if (typeof onInput === 'function') onInput(input.value);
  });

  wrap.append(labelEl, input);
  return { element: wrap, input };
}

function buildShortcutLegendPopover(onClose) {
  const popover = document.createElement('div');
  popover.id = 'tscShortcutLegend';
  popover.className = 'tsc-shortcuts-popover';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', 'Dispatcher Shortcuts');
  popover.hidden = true;

  const head = document.createElement('div');
  head.className = 'tsc-shortcuts-head';

  const title = document.createElement('strong');
  title.textContent = 'Dispatcher Shortcuts';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'tsc-shortcuts-close';
  closeBtn.setAttribute('data-btn', 'nav');
  closeBtn.setAttribute('aria-label', 'Close Dispatcher Shortcuts');
  closeBtn.textContent = 'Done';
  closeBtn.addEventListener('click', onClose);

  head.append(title, closeBtn);

  const list = document.createElement('dl');
  list.className = 'tsc-shortcuts-list';

  const items = [
    ['1 – 5', 'Select primary radio pill or trade preset'],
    ['+ / -', 'Increment or decrement primary numeric stepper'],
    ['Alt + 1–3', 'Toggle switches 1–3 without browser chrome conflict'],
    ['H', 'Toggle privacy mask (hide/show gross margin & cost numbers)'],
    ['G', 'Open Good / Better / Best Homeowner Presentation modal'],
    ['Ctrl / ⌘ + Enter', 'Commit Lock Quote / Dispatch / Cost Snapshot'],
    ['?', 'Toggle this Dispatcher Shortcuts legend'],
    ['Esc', 'Blur active input field or close this legend']
  ];

  items.forEach(([keys, desc]) => {
    const row = document.createElement('div');
    row.className = 'tsc-shortcuts-row';

    const dt = document.createElement('dt');
    dt.appendChild(createKbd(keys));

    const dd = document.createElement('dd');
    dd.textContent = desc;

    row.append(dt, dd);
    list.appendChild(row);
  });

  popover.append(head, list);
  return popover;
}

export function mountShopWorkbench({
  hostEl,
  defaultTool = 'quote',
  defaultTrade = 'HVAC',
  routeLabel = 'Shop Operations'
} = {}) {
  if (!hostEl) return null;

  const initialTool = TOOL_TABS.some((t) => t.value === defaultTool) ? defaultTool : 'quote';
  let activeTool = initialTool;
  let quoteState = createInitialQuoteState(defaultTrade);
  let dispatchState = createInitialDispatchState(defaultTrade);
  let costingState = createInitialCostingState();
  let snapshots = loadWorkbenchSnapshots();
  let helpOpen = false;
  let commitStatusText = '';
  let privacyMaskActive = false;

  const section = document.createElement('section');
  section.id = 'tscWorkbenchSection';
  section.className = 'panel tsc-workbench-section';
  section.setAttribute('aria-label', 'Interactive Shop Workbench');

  // Header bar: Eyebrow + Tool Switcher Pills + Privacy Toggle + GBB Modal Button + Dispatcher Shortcuts button
  const topBar = document.createElement('div');
  topBar.className = 'tsc-workbench-top';

  const headingCopy = document.createElement('div');
  headingCopy.className = 'tsc-workbench-heading';
  const eyebrow = document.createElement('span');
  eyebrow.className = 'sec-tag';
  eyebrow.textContent = `Shop Operations Workbench · ${routeLabel}`;
  const headingTitle = document.createElement('h2');
  headingTitle.textContent = 'Quote, Dispatch & Job Costing';
  headingCopy.append(eyebrow, headingTitle);

  const topActions = document.createElement('div');
  topActions.className = 'tsc-workbench-top-actions';

  const switcher = createSegmentedRadioGroup({
    id: 'tscWorkbenchTabs',
    ariaLabel: 'Select workbench tool',
    options: TOOL_TABS.map((t) => ({ value: t.value, label: t.label })),
    value: activeTool,
    onChange: (nextTool) => {
      activeTool = nextTool;
      commitStatusText = '';
      renderToolPanel();
      updateAllOutputs();
    }
  });

  const privacyToggleBtn = document.createElement('button');
  privacyToggleBtn.type = 'button';
  privacyToggleBtn.id = 'tscPrivacyToggleBtn';
  privacyToggleBtn.className = 'tsc-privacy-toggle';
  privacyToggleBtn.setAttribute('data-btn', 'nav');
  privacyToggleBtn.setAttribute('aria-pressed', 'false');
  const privacyText = document.createElement('span');
  privacyText.textContent = 'Hide Margin';
  privacyToggleBtn.append(privacyText, createKbd('H'));

  const togglePrivacyMask = () => {
    privacyMaskActive = !privacyMaskActive;
    privacyToggleBtn.setAttribute('aria-pressed', privacyMaskActive ? 'true' : 'false');
    privacyText.textContent = privacyMaskActive ? 'Show Margin' : 'Hide Margin';
    updateAllOutputs();
  };
  privacyToggleBtn.addEventListener('click', togglePrivacyMask);

  const gbbBtn = document.createElement('button');
  gbbBtn.type = 'button';
  gbbBtn.id = 'tscGbbTriggerBtn';
  gbbBtn.className = 'tsc-privacy-toggle';
  gbbBtn.setAttribute('data-btn', 'nav');
  const gbbText = document.createElement('span');
  gbbText.textContent = 'Present Options';
  gbbBtn.append(gbbText, createKbd('G'));

  const openPresentationModal = () => {
    const res = getCurrentResult();
    const state = activeTool === 'quote' ? quoteState : activeTool === 'dispatch' ? dispatchState : costingState;
    openGbbModal({
      toolKey: activeTool,
      state,
      result: res,
      onSelectTier: (tier) => {
        commitStatusText = `Homeowner selected ${tier.badge} · ${fmtUSDCents(tier.priceCents)}`;
        updateAllOutputs();
      }
    });
  };
  gbbBtn.addEventListener('click', openPresentationModal);

  const helpWrap = document.createElement('div');
  helpWrap.className = 'tsc-shortcuts-wrap';

  const helpBtn = document.createElement('button');
  helpBtn.type = 'button';
  helpBtn.id = 'tscShortcutsToggleBtn';
  helpBtn.className = 'tsc-shortcuts-trigger';
  helpBtn.setAttribute('data-btn', 'nav');
  helpBtn.setAttribute('aria-expanded', 'false');
  helpBtn.setAttribute('aria-controls', 'tscShortcutLegend');
  const helpBtnTxt = document.createElement('span');
  helpBtnTxt.textContent = 'Shortcuts';
  helpBtn.append(helpBtnTxt, createKbd('?'));

  const closeLegend = () => {
    if (!helpOpen) return false;
    helpOpen = false;
    legendPopover.hidden = true;
    helpBtn.setAttribute('aria-expanded', 'false');
    return true;
  };

  const toggleLegend = () => {
    helpOpen = !helpOpen;
    legendPopover.hidden = !helpOpen;
    helpBtn.setAttribute('aria-expanded', helpOpen ? 'true' : 'false');
  };

  const legendPopover = buildShortcutLegendPopover(closeLegend);
  helpBtn.addEventListener('click', toggleLegend);
  helpWrap.append(helpBtn, legendPopover);

  topActions.append(switcher.element, privacyToggleBtn, gbbBtn, helpWrap);
  topBar.append(headingCopy, topActions);

  // Two-Column Body: Controls Left + Sticky KPI Rail Right
  const layout = document.createElement('div');
  layout.className = 'tsc-workbench-layout';

  const controlsHost = document.createElement('div');
  controlsHost.className = 'tsc-workbench-controls';

  const rail = document.createElement('aside');
  rail.className = 'tsc-workbench-rail';
  rail.setAttribute('aria-label', 'Live job calculation readout');

  const kpiCard = document.createElement('div');
  kpiCard.className = 'tsc-sticky-kpi-card';
  kpiCard.setAttribute('aria-live', 'polite');

  const kpiHead = document.createElement('div');
  kpiHead.className = 'tsc-kpi-head';
  const kpiLabel = document.createElement('span');
  kpiLabel.className = 'tsc-kpi-label';
  const kpiBadge = document.createElement('span');
  kpiBadge.className = 'shop-stamp is-verified';
  kpiHead.append(kpiLabel, kpiBadge);

  const kpiValue = document.createElement('div');
  kpiValue.id = 'tscWorkbenchKpiTotal';
  kpiValue.className = 'tsc-kpi-total tsc-tabular-nums';

  const kpiMarginBadge = document.createElement('div');
  kpiMarginBadge.id = 'tscWorkbenchMarginBadge';
  kpiMarginBadge.className = 'tsc-kpi-margin-badge tsc-tabular-nums';

  const kpiRowsHost = document.createElement('div');
  kpiRowsHost.className = 'tsc-workbench-rows';

  const kpiFormulaNote = document.createElement('p');
  kpiFormulaNote.id = 'tscWorkbenchFormulaLine';
  kpiFormulaNote.className = 'tsc-workbench-formula tsc-tabular-nums';
  kpiFormulaNote.hidden = true;

  const railActionsRow = document.createElement('div');
  railActionsRow.className = 'tsc-workbench-rail-actions';

  const railCommitBtn = document.createElement('button');
  railCommitBtn.type = 'button';
  railCommitBtn.id = 'tscWorkbenchCommitBtn';
  railCommitBtn.className = 'tsc-workbench-commit-btn';
  railCommitBtn.setAttribute('data-btn', 'cta');
  const railCommitText = document.createElement('span');
  railCommitBtn.append(railCommitText, createKbd('⌘↵'));

  const railLoopBtn = document.createElement('button');
  railLoopBtn.type = 'button';
  railLoopBtn.id = 'tscWorkbenchLoopBtn';
  railLoopBtn.className = 'tsc-workbench-commit-btn';
  railLoopBtn.setAttribute('data-btn', 'nav');
  const railLoopText = document.createElement('span');
  railLoopBtn.appendChild(railLoopText);

  railActionsRow.append(railCommitBtn, railLoopBtn);

  const commitNote = document.createElement('p');
  commitNote.id = 'tscWorkbenchCommitStatus';
  commitNote.className = 'tsc-inline-note tsc-tabular-nums';
  commitNote.setAttribute('aria-live', 'polite');

  const snapListWrap = document.createElement('div');
  snapListWrap.className = 'tsc-workbench-snapshots';
  const snapTitle = document.createElement('span');
  snapTitle.className = 'tsc-control-label';
  snapTitle.textContent = 'Recent Saved Snapshots';
  const snapList = document.createElement('ul');
  snapList.className = 'tsc-snapshot-list';

  const snapExportRow = document.createElement('div');
  snapExportRow.className = 'tsc-snapshot-actions';

  const triggerDownload = (filename, content, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportJsonBtn = document.createElement('button');
  exportJsonBtn.type = 'button';
  exportJsonBtn.id = 'tscExportSnapshotsJson';
  exportJsonBtn.className = 'tsc-snapshot-export-btn';
  exportJsonBtn.setAttribute('data-btn', 'nav');
  exportJsonBtn.textContent = 'Export JSON';
  exportJsonBtn.addEventListener('click', () => {
    triggerDownload('trueshopcalc-snapshots.json', exportSnapshotsAsJson(snapshots), 'application/json;charset=utf-8');
    commitStatusText = `Exported ${snapshots.length} snapshot${snapshots.length === 1 ? '' : 's'} (JSON)`;
    commitNote.textContent = commitStatusText;
  });

  const exportCsvBtn = document.createElement('button');
  exportCsvBtn.type = 'button';
  exportCsvBtn.id = 'tscExportSnapshotsCsv';
  exportCsvBtn.className = 'tsc-snapshot-export-btn';
  exportCsvBtn.setAttribute('data-btn', 'nav');
  exportCsvBtn.textContent = 'Export CSV';
  exportCsvBtn.addEventListener('click', () => {
    triggerDownload('trueshopcalc-snapshots.csv', exportSnapshotsAsCsv(snapshots), 'text/csv;charset=utf-8');
    commitStatusText = `Exported ${snapshots.length} snapshot${snapshots.length === 1 ? '' : 's'} (CSV)`;
    commitNote.textContent = commitStatusText;
  });

  snapExportRow.append(exportJsonBtn, exportCsvBtn);

  const snapStorageNote = document.createElement('p');
  snapStorageNote.className = 'tsc-snapshot-note';
  snapStorageNote.textContent = 'Saved locally on this device (up to 12 snapshots). Export JSON/CSV to archive or share.';

  snapListWrap.append(snapTitle, snapList, snapExportRow, snapStorageNote);

  kpiCard.append(kpiHead, kpiValue, kpiMarginBadge, kpiRowsHost, kpiFormulaNote, railActionsRow, commitNote, snapListWrap);
  rail.appendChild(kpiCard);

  layout.append(controlsHost, rail);

  // Sticky Mobile Bottom KPI Bar
  const mobileBar = document.createElement('div');
  mobileBar.className = 'tsc-workbench-mobile-bar';
  mobileBar.setAttribute('aria-label', 'Live total action bar');

  const mobileBarMeta = document.createElement('div');
  mobileBarMeta.className = 'tsc-mobile-kpi-meta';
  const mobileBarLabel = document.createElement('span');
  mobileBarLabel.className = 'tsc-mobile-kpi-label';
  const mobileBarValue = document.createElement('strong');
  mobileBarValue.className = 'tsc-mobile-kpi-value tsc-tabular-nums';
  mobileBarMeta.append(mobileBarLabel, mobileBarValue);

  const mobileActionsWrap = document.createElement('div');
  mobileActionsWrap.className = 'tsc-mobile-kpi-actions';

  const mobileCommitBtn = document.createElement('button');
  mobileCommitBtn.type = 'button';
  mobileCommitBtn.className = 'tsc-mobile-kpi-cta';
  mobileCommitBtn.setAttribute('data-btn', 'cta');

  const mobileLoopBtn = document.createElement('button');
  mobileLoopBtn.type = 'button';
  mobileLoopBtn.className = 'tsc-mobile-kpi-cta';
  mobileLoopBtn.setAttribute('data-btn', 'nav');

  mobileActionsWrap.append(mobileCommitBtn, mobileLoopBtn);
  mobileBar.append(mobileBarMeta, mobileActionsWrap);

  section.append(topBar, layout, mobileBar);
  hostEl.replaceChildren(section);

  // Active control handles for keyboard shortcuts and live badge/summary updates
  let activeBindings = {
    selectPresetByIndex: () => false,
    stepPrimary: () => {},
    switches: [],
    updateDynamicUi: () => {}
  };

  function getCurrentResult() {
    if (activeTool === 'quote') return computeQuoteWorkbench(quoteState);
    if (activeTool === 'dispatch') return computeDispatchWorkbench(dispatchState);
    return computeJobCostingWorkbench(costingState);
  }

  function renderSnapshotList() {
    if (!snapshots.length) {
      snapListWrap.hidden = true;
      snapList.replaceChildren();
      return;
    }
    snapListWrap.hidden = false;
    const nodes = snapshots.slice(0, 4).map((snap) => {
      const li = document.createElement('li');
      li.className = 'tsc-snapshot-item tsc-tabular-nums';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = snap.summary;
      const valSpan = document.createElement('strong');
      valSpan.textContent = privacyMaskActive ? '••••••' : snap.value;
      li.append(titleSpan, valSpan);
      return li;
    });
    snapList.replaceChildren(...nodes);
  }

  function updateAllOutputs() {
    const res = getCurrentResult();
    const activeTabMeta = TOOL_TABS.find((t) => t.value === activeTool) || TOOL_TABS[0];

    kpiLabel.textContent = res.headlineLabel;
    kpiValue.textContent = res.headlineValue;
    kpiBadge.textContent = privacyMaskActive ? 'MARGIN MASKED' : res.statusText;
    kpiBadge.className = `shop-stamp ${privacyMaskActive ? 'is-verified' : (res.statusTone === 'warn' ? 'is-warn' : 'is-verified')}`;

    if (res.marginBadgeText) {
      kpiMarginBadge.hidden = false;
      kpiMarginBadge.textContent = privacyMaskActive
        ? 'Est. Pre-Tax GM: •••• (Hidden)'
        : `Est. Pre-Tax GM: ${res.marginBadgeText}`;
    } else {
      kpiMarginBadge.hidden = true;
      kpiMarginBadge.textContent = '';
    }

    const rowsToRender = privacyMaskActive
      ? res.rows.filter((r) => !r.isInternal)
      : res.rows;

    const rowNodes = rowsToRender.map((r) => {
      const row = document.createElement('div');
      row.className = 'tsc-workbench-row';
      const k = document.createElement('span');
      k.textContent = r.label;
      const v = document.createElement('strong');
      v.className = 'tsc-tabular-nums';
      v.textContent = r.value;
      row.append(k, v);
      return row;
    });
    kpiRowsHost.replaceChildren(...rowNodes);

    if (res.formulaLine) {
      kpiFormulaNote.hidden = false;
      kpiFormulaNote.textContent = `Reconcile: ${res.formulaLine}`;
    } else {
      kpiFormulaNote.hidden = true;
      kpiFormulaNote.textContent = '';
    }

    railCommitText.textContent = activeTabMeta.cta;
    railLoopText.textContent = activeTabMeta.loopCta;
    mobileBarLabel.textContent = privacyMaskActive
      ? res.headlineLabel
      : (res.marginBadgeText
        ? `${res.headlineLabel} · Est. Pre-Tax GM ${res.grossMarginPctLabel || res.marginBadgeText.split(' · ')[0]}`
        : res.headlineLabel);
    mobileBarValue.textContent = res.headlineValue;
    mobileCommitBtn.textContent = activeTabMeta.cta;
    mobileLoopBtn.textContent = activeTabMeta.loopCta;
    commitNote.textContent = commitStatusText;

    activeBindings.updateDynamicUi(res);
    renderSnapshotList();
  }

  function handleCommit() {
    const res = getCurrentResult();
    const label = activeTool === 'quote'
      ? `Quote · ${quoteState.trade} ${quoteState.scope}`
      : activeTool === 'dispatch'
        ? `Dispatch · ${dispatchState.truckId} (${dispatchState.arrivalWindow})`
        : `Cost · ${costingState.targetMarginPct}% Target GM`;
    const saved = saveWorkbenchSnapshot({
      tool: activeTool,
      summary: label,
      value: res.headlineValue,
      ...(activeTool === 'quote' ? {
        grossProfitCents: res.grossProfitCents,
        grossMarginBps: res.grossMarginBps,
        grossMarginPctLabel: res.grossMarginPctLabel
      } : {})
    });
    snapshots = saved.list;
    const actionVerb = activeTool === 'quote'
      ? 'Quote locked'
      : activeTool === 'dispatch'
        ? 'Dispatch assigned'
        : 'Cost snapshot saved';
    commitStatusText = `${actionVerb} (${saved.record.id}) · ${res.headlineValue}`;
    updateAllOutputs();
  }

  function handleLoopTransition() {
    const activeTabMeta = TOOL_TABS.find((t) => t.value === activeTool) || TOOL_TABS[0];
    const nextToolKey = activeTabMeta.nextTool;
    if (!nextToolKey) return;

    const currentRes = getCurrentResult();
    if (activeTool === 'quote' && nextToolKey === 'dispatch') {
      const matchedTruck = quoteState.trade === 'Electrical' ? 'T3' : quoteState.trade === 'Plumbing' ? 'T4' : 'T1';
      dispatchState = {
        ...dispatchState,
        truckId: matchedTruck,
        durationHours: Math.min(14, Math.max(0.5, Number(quoteState.laborHours) || 2)),
        urgency: quoteState.afterHours ? 'Emergency' : dispatchState.urgency,
        loadoutTag: `${currentRes.specSummary} · Quote ${currentRes.headlineValue}`,
        customerName: quoteState.customerName || dispatchState.customerName || ''
      };
      commitStatusText = `Carried ${dispatchState.durationHours.toFixed(1)}h & ${currentRes.specSummary} (${currentRes.headlineValue}) to Dispatch`;
    } else if (activeTool === 'dispatch' && nextToolKey === 'costing') {
      const crewHours = Math.min(200, Math.max(0.5, (Number(dispatchState.durationHours) || 2) * (dispatchState.twoTechAssist ? 2 : 1)));
      costingState = {
        ...costingState,
        actualHours: crewHours,
        materialDollars: Math.min(100000, Math.max(0, Number(quoteState.materialDollars) || costingState.materialDollars)),
        varianceNotes: `${dispatchState.truckId} (${dispatchState.arrivalWindow}) · ${dispatchState.loadoutTag}`.slice(0, 120),
        customerName: dispatchState.customerName || costingState.customerName || ''
      };
      commitStatusText = `Carried ${crewHours.toFixed(1)} crew-hrs & $${costingState.materialDollars.toFixed(0)} mat. to Job Cost`;
    } else if (activeTool === 'costing' && nextToolKey === 'quote') {
      quoteState = {
        ...quoteState,
        laborHours: Math.min(120, Math.max(0.5, Number(costingState.actualHours) || quoteState.laborHours)),
        materialDollars: Math.min(100000, Math.max(0, Number(costingState.materialDollars) || quoteState.materialDollars)),
        customerName: costingState.customerName || quoteState.customerName || ''
      };
      commitStatusText = `Carried ${quoteState.laborHours.toFixed(1)}h & $${quoteState.materialDollars.toFixed(0)} mat. to Quote`;
    } else {
      commitStatusText = `Switched to ${TOOL_TABS.find((t) => t.value === nextToolKey).label}`;
    }

    activeTool = nextToolKey;
    switcher.setValue(nextToolKey, false);
    renderToolPanel();
    updateAllOutputs();
  }

  railCommitBtn.addEventListener('click', handleCommit);
  mobileCommitBtn.addEventListener('click', handleCommit);
  railLoopBtn.addEventListener('click', handleLoopTransition);
  mobileLoopBtn.addEventListener('click', handleLoopTransition);

  function renderQuotePanel() {
    const frag = document.createDocumentFragment();

    // 1. Primary Trade & Scope Segmented Pills
    const topGrid = document.createElement('div');
    topGrid.className = 'tsc-workbench-grid-2';

    const tradeGroup = createSegmentedRadioGroup({
      id: 'tscQuoteTradeGroup',
      label: 'Trade / Category',
      options: QUOTE_TRADES,
      value: quoteState.trade,
      onChange: (nextTrade) => {
        quoteState.trade = nextTrade;
        renderTradePresets();
        updateAllOutputs();
      }
    });

    const scopeGroup = createSegmentedRadioGroup({
      id: 'tscQuoteScopeGroup',
      label: 'Service Scope',
      options: QUOTE_SCOPES,
      value: quoteState.scope,
      onChange: (nextScope) => {
        quoteState.scope = nextScope;
        updateAllOutputs();
      }
    });

    topGrid.append(tradeGroup.element, scopeGroup.element);

    // 2. Dynamic Trade Presets Host
    const presetsGrid = document.createElement('div');
    presetsGrid.id = 'tscQuoteTradePresetsHost';
    presetsGrid.className = 'tsc-workbench-grid-2';

    let primaryPresetCtrl = null;
    function renderTradePresets() {
      const cfg = QUOTE_TRADE_PRESETS[quoteState.trade] || QUOTE_TRADE_PRESETS.HVAC;
      primaryPresetCtrl = createSegmentedRadioGroup({
        id: `tscQuotePreset_${cfg.primaryKey}`,
        label: cfg.primaryLabel,
        options: cfg.primaryOptions,
        value: quoteState[cfg.primaryKey],
        shortcutStart: 1,
        onChange: (val) => {
          quoteState[cfg.primaryKey] = val;
          updateAllOutputs();
        }
      });

      const secondaryCtrl = createSegmentedRadioGroup({
        id: `tscQuotePreset_${cfg.secondaryKey}`,
        label: cfg.secondaryLabel,
        options: cfg.secondaryOptions,
        value: quoteState[cfg.secondaryKey],
        onChange: (val) => {
          quoteState[cfg.secondaryKey] = val;
          updateAllOutputs();
        }
      });

      presetsGrid.replaceChildren(primaryPresetCtrl.element, secondaryCtrl.element);
    }
    renderTradePresets();

    // 3. Steppers: Labor Hours (+0.5h, +1h, +2h, +4h) & Equipment/Material ($)
    const steppersGrid = document.createElement('div');
    steppersGrid.className = 'tsc-workbench-grid-2';

    const laborStepper = createHybridStepper({
      id: 'tscQuoteLaborHours',
      label: 'Labor Hours',
      value: quoteState.laborHours,
      min: 0.5,
      max: 120,
      step: 0.5,
      decimals: 1,
      suffix: 'h',
      showStepKbd: true,
      presets: [
        { label: '+0.5h', value: 0.5, mode: 'add' },
        { label: '+1h', value: 1, mode: 'add' },
        { label: '+2h', value: 2, mode: 'add' },
        { label: '+4h', value: 4, mode: 'add' }
      ],
      onChange: (val) => {
        quoteState.laborHours = val;
        updateAllOutputs();
      }
    });

    const materialStepper = createHybridStepper({
      id: 'tscQuoteMaterialCost',
      label: 'Equipment / Material Base',
      value: quoteState.materialDollars,
      min: 0,
      max: 100000,
      step: 25,
      decimals: 2,
      prefix: '$',
      presets: [
        { label: '+$100', value: 100, mode: 'add' },
        { label: '+$250', value: 250, mode: 'add' },
        { label: '+$500', value: 500, mode: 'add' },
        { label: '+$1,000', value: 1000, mode: 'add' }
      ],
      onChange: (val) => {
        quoteState.materialDollars = val;
        updateAllOutputs();
      }
    });

    steppersGrid.append(laborStepper.element, materialStepper.element);

    // 4. Tactile Toggle Switch Cards
    const togglesHost = document.createElement('div');
    togglesHost.className = 'tsc-workbench-toggles';

    const swAfterHours = createToggleSwitchCard({
      id: 'tscQuoteSwAfterHours',
      label: 'After-Hours / Weekend Rate',
      checked: quoteState.afterHours,
      kbdText: 'Alt+1',
      onChange: (flag) => {
        quoteState.afterHours = flag;
        updateAllOutputs();
      }
    });

    const swPermit = createToggleSwitchCard({
      id: 'tscQuoteSwPermit',
      label: 'Permit & Inspection Fee',
      checked: quoteState.permitFee,
      kbdText: 'Alt+2',
      onChange: (flag) => {
        quoteState.permitFee = flag;
        updateAllOutputs();
      }
    });

    const swWaiveDiag = createToggleSwitchCard({
      id: 'tscQuoteSwWaiveDiag',
      label: 'Waive Diagnostic w/ Repair',
      checked: quoteState.waiveDiagnostic,
      kbdText: 'Alt+3',
      onChange: (flag) => {
        quoteState.waiveDiagnostic = flag;
        updateAllOutputs();
      }
    });

    togglesHost.append(swAfterHours.element, swPermit.element, swWaiveDiag.element);

    // 5. Collapsed Secondary Overrides Drawer (Customer & Export details + Tax Split / Markup / Notes)
    const drawer = createOverridesDrawer({
      id: 'tscQuoteOverridesDrawer',
      title: 'Customer & Export Details (Optional Name, Phone, Address, Reg 1521 Tax & Notes)'
    });

    const customerRow = document.createElement('div');
    customerRow.className = 'tsc-workbench-grid-2';

    const custNameField = createTextField({
      id: 'tscCustName',
      label: 'Customer Name',
      value: quoteState.customerName || '',
      placeholder: 'Optional Homeowner Name',
      onInput: (val) => {
        quoteState.customerName = val;
      }
    });

    const custPhoneField = createTextField({
      id: 'tscCustPhone',
      label: 'Customer Phone / Address',
      value: quoteState.customerPhone || '',
      placeholder: 'Optional Phone or Street Address',
      onInput: (val) => {
        quoteState.customerPhone = val;
      }
    });

    customerRow.append(custNameField.element, custPhoneField.element);

    const taxModeGroup = createSegmentedRadioGroup({
      id: 'tscQuoteTaxMode',
      label: 'Local Tax Split Override (CDTFA Reg 1521)',
      options: QUOTE_TAX_MODES,
      value: quoteState.taxMode,
      onChange: (mode) => {
        quoteState.taxMode = mode;
        updateAllOutputs();
      }
    });

    const overrideRow = document.createElement('div');
    overrideRow.className = 'tsc-workbench-grid-2';

    const taxPctStepper = createHybridStepper({
      id: 'tscQuoteTaxPct',
      label: 'Local Tax Rate (%)',
      value: quoteState.taxPct,
      min: 0,
      max: 15,
      step: 0.25,
      decimals: 2,
      suffix: '%',
      onChange: (val) => {
        quoteState.taxPct = val;
        updateAllOutputs();
      }
    });

    const markupStepper = createHybridStepper({
      id: 'tscQuoteMarkupPct',
      label: 'Custom Parts Markup (%)',
      value: quoteState.partsMarkupPct,
      min: 0,
      max: 200,
      step: 5,
      decimals: 0,
      suffix: '%',
      onChange: (val) => {
        quoteState.partsMarkupPct = val;
        updateAllOutputs();
      }
    });

    overrideRow.append(taxPctStepper.element, markupStepper.element);

    const notesField = createTextField({
      id: 'tscQuoteNotes',
      label: 'Work-Order Notes',
      value: quoteState.customerNotes,
      placeholder: 'Optional site access, condenser model, or permit note',
      onInput: (val) => {
        quoteState.customerNotes = val;
        updateAllOutputs();
      }
    });

    drawer.bodyEl.append(customerRow, taxModeGroup.element, overrideRow, notesField.element);

    frag.append(topGrid, presetsGrid, steppersGrid, togglesHost, drawer.element);
    controlsHost.replaceChildren(frag);

    activeBindings = {
      selectPresetByIndex: (idx) => (primaryPresetCtrl ? primaryPresetCtrl.selectIndex(idx, true) : false),
      stepPrimary: (delta) => laborStepper.stepBy(delta, true),
      switches: [swAfterHours, swPermit, swWaiveDiag],
      updateDynamicUi: (res) => {
        swAfterHours.setBadge(res.toggleBadges.afterHours.text, res.toggleBadges.afterHours.tone);
        swPermit.setBadge(res.toggleBadges.permitFee.text, res.toggleBadges.permitFee.tone);
        swWaiveDiag.setBadge(res.toggleBadges.waiveDiagnostic.text, res.toggleBadges.waiveDiagnostic.tone);
        drawer.setActiveSummary(res.overrideSummary);
      }
    };
  }

  function renderDispatchPanel() {
    const frag = document.createDocumentFragment();

    const truckGroup = createSegmentedRadioGroup({
      id: 'tscDispatchTruckGroup',
      label: 'Truck / Tech Crew',
      options: DISPATCH_TRUCKS.map((t) => ({ value: t.value, label: t.label })),
      value: dispatchState.truckId,
      mobileGrid2x2: true,
      shortcutStart: 1,
      onChange: (val) => {
        dispatchState.truckId = val;
        updateAllOutputs();
      }
    });

    const urgencyWindowGrid = document.createElement('div');
    urgencyWindowGrid.className = 'tsc-workbench-grid-2';

    const urgencyGroup = createSegmentedRadioGroup({
      id: 'tscDispatchUrgencyGroup',
      label: 'Dispatch Urgency',
      options: DISPATCH_URGENCIES,
      value: dispatchState.urgency,
      onChange: (val) => {
        dispatchState.urgency = val;
        updateAllOutputs();
      }
    });

    const windowGroup = createSegmentedRadioGroup({
      id: 'tscDispatchWindowGroup',
      label: 'Arrival Window',
      options: DISPATCH_WINDOWS,
      value: dispatchState.arrivalWindow,
      mobileGrid2x2: true,
      onChange: (val) => {
        dispatchState.arrivalWindow = val;
        updateAllOutputs();
      }
    });

    urgencyWindowGrid.append(urgencyGroup.element, windowGroup.element);

    const durationStepper = createHybridStepper({
      id: 'tscDispatchDuration',
      label: 'Estimated Job Duration (Hours)',
      value: dispatchState.durationHours,
      min: 0.5,
      max: 14,
      step: 0.5,
      decimals: 1,
      suffix: 'h',
      showStepKbd: true,
      presets: [
        { label: '1h', value: 1, mode: 'set' },
        { label: '2h', value: 2, mode: 'set' },
        { label: '4h', value: 4, mode: 'set' },
        { label: 'Full Day', value: 8, mode: 'set' }
      ],
      onChange: (val) => {
        dispatchState.durationHours = val;
        updateAllOutputs();
      }
    });

    const togglesHost = document.createElement('div');
    togglesHost.className = 'tsc-workbench-toggles';

    const swTwoTech = createToggleSwitchCard({
      id: 'tscDispatchSwTwoTech',
      label: '2-Tech Assist Required',
      checked: dispatchState.twoTechAssist,
      kbdText: 'Alt+1',
      onChange: (flag) => {
        dispatchState.twoTechAssist = flag;
        updateAllOutputs();
      }
    });

    const swParts = createToggleSwitchCard({
      id: 'tscDispatchSwParts',
      label: 'Parts Confirmed on Truck',
      checked: dispatchState.partsConfirmed,
      kbdText: 'Alt+2',
      onChange: (flag) => {
        dispatchState.partsConfirmed = flag;
        updateAllOutputs();
      }
    });

    const swSms = createToggleSwitchCard({
      id: 'tscDispatchSwSms',
      label: 'SMS On-My-Way Trigger',
      checked: dispatchState.smsOnMyWay,
      kbdText: 'Alt+3',
      onChange: (flag) => {
        dispatchState.smsOnMyWay = flag;
        updateAllOutputs();
      }
    });

    togglesHost.append(swTwoTech.element, swParts.element, swSms.element);

    const drawer = createOverridesDrawer({
      id: 'tscDispatchOverridesDrawer',
      title: 'Customer & Dispatch Overrides (Optional Name, Address, Gate Codes & Drive Buffer)'
    });

    const custRow = document.createElement('div');
    custRow.className = 'tsc-workbench-grid-2';

    const custNameField = createTextField({
      id: 'tscDispatchCustName',
      label: 'Client Name / Site',
      value: dispatchState.customerName || '',
      placeholder: 'Optional client name',
      onInput: (val) => {
        dispatchState.customerName = val;
      }
    });

    const gateField = createTextField({
      id: 'tscDispatchGateCode',
      label: 'Gate / Access Code',
      value: dispatchState.gateCode,
      placeholder: 'e.g. #4419 side alley lockbox',
      onInput: (val) => {
        dispatchState.gateCode = val;
        updateAllOutputs();
      }
    });

    custRow.append(custNameField.element, gateField.element);

    const drawerGrid = document.createElement('div');
    drawerGrid.className = 'tsc-workbench-grid-2';

    const loadoutField = createTextField({
      id: 'tscDispatchLoadoutTag',
      label: 'Equipment Loadout Tag',
      value: dispatchState.loadoutTag,
      placeholder: 'e.g. Recovery tank + 40ft ladder',
      onInput: (val) => {
        dispatchState.loadoutTag = val;
        updateAllOutputs();
      }
    });

    const driveStepper = createHybridStepper({
      id: 'tscDispatchDriveBuffer',
      label: 'Manual Drive-Time Buffer (Minutes)',
      value: dispatchState.driveBufferMin,
      min: 0,
      max: 180,
      step: 5,
      decimals: 0,
      inputMode: 'numeric',
      suffix: 'm',
      onChange: (val) => {
        dispatchState.driveBufferMin = val;
        updateAllOutputs();
      }
    });

    drawerGrid.append(loadoutField.element, driveStepper.element);

    drawer.bodyEl.append(custRow, drawerGrid);

    frag.append(truckGroup.element, urgencyWindowGrid, durationStepper.element, togglesHost, drawer.element);
    controlsHost.replaceChildren(frag);

    activeBindings = {
      selectPresetByIndex: (idx) => truckGroup.selectIndex(idx, true),
      stepPrimary: (delta) => durationStepper.stepBy(delta, true),
      switches: [swTwoTech, swParts, swSms],
      updateDynamicUi: (res) => {
        swTwoTech.setBadge(res.toggleBadges.twoTechAssist.text, res.toggleBadges.twoTechAssist.tone);
        swParts.setBadge(res.toggleBadges.partsConfirmed.text, res.toggleBadges.partsConfirmed.tone);
        swSms.setBadge(res.toggleBadges.smsOnMyWay.text, res.toggleBadges.smsOnMyWay.tone);
        drawer.setActiveSummary(res.overrideSummary);
      }
    };
  }

  function renderCostingPanel() {
    const frag = document.createDocumentFragment();

    const marginPresets = [35, 45, 55, 65];
    const marginStepper = createHybridStepper({
      id: 'tscCostTargetMargin',
      label: 'Target Gross Margin (%)',
      value: costingState.targetMarginPct,
      min: 10,
      max: 85,
      step: 1,
      decimals: 0,
      inputMode: 'numeric',
      suffix: '%',
      showStepKbd: true,
      presets: marginPresets.map((pct, idx) => ({
        label: `${pct}%`,
        value: pct,
        mode: 'set',
        kbd: String(idx + 1)
      })),
      onChange: (val) => {
        costingState.targetMarginPct = val;
        updateAllOutputs();
      }
    });

    const steppersGrid = document.createElement('div');
    steppersGrid.className = 'tsc-workbench-grid-2';

    const hoursStepper = createHybridStepper({
      id: 'tscCostActualHours',
      label: 'Actual Labor Hours',
      value: costingState.actualHours,
      min: 0.5,
      max: 200,
      step: 0.5,
      decimals: 1,
      suffix: 'h',
      presets: [
        { label: '+0.5h', value: 0.5, mode: 'add' },
        { label: '+1h', value: 1, mode: 'add' },
        { label: '+2h', value: 2, mode: 'add' }
      ],
      onChange: (val) => {
        costingState.actualHours = val;
        updateAllOutputs();
      }
    });

    const materialStepper = createHybridStepper({
      id: 'tscCostMaterialSpend',
      label: 'Material Spend ($)',
      value: costingState.materialDollars,
      min: 0,
      max: 100000,
      step: 25,
      decimals: 2,
      prefix: '$',
      presets: [
        { label: '+$50', value: 50, mode: 'add' },
        { label: '+$100', value: 100, mode: 'add' },
        { label: '+$250', value: 250, mode: 'add' },
        { label: '+$500', value: 500, mode: 'add' }
      ],
      onChange: (val) => {
        costingState.materialDollars = val;
        updateAllOutputs();
      }
    });

    steppersGrid.append(hoursStepper.element, materialStepper.element);

    const togglesHost = document.createElement('div');
    togglesHost.className = 'tsc-workbench-toggles';

    const swBurdened = createToggleSwitchCard({
      id: 'tscCostSwBurdened',
      label: 'Include Burdened Labor Rate',
      checked: costingState.burdenedLabor,
      kbdText: 'Alt+1',
      onChange: (flag) => {
        costingState.burdenedLabor = flag;
        updateAllOutputs();
      }
    });

    const swCommission = createToggleSwitchCard({
      id: 'tscCostSwCommission',
      label: 'Apply Sales Commission',
      checked: costingState.salesCommission,
      kbdText: 'Alt+2',
      onChange: (flag) => {
        costingState.salesCommission = flag;
        updateAllOutputs();
      }
    });

    const swWarranty = createToggleSwitchCard({
      id: 'tscCostSwWarranty',
      label: 'Warranty Reserve Holdback',
      checked: costingState.warrantyReserve,
      kbdText: 'Alt+3',
      onChange: (flag) => {
        costingState.warrantyReserve = flag;
        updateAllOutputs();
      }
    });

    togglesHost.append(swBurdened.element, swCommission.element, swWarranty.element);

    const drawer = createOverridesDrawer({
      id: 'tscCostOverridesDrawer',
      title: 'Customer & Cost Overrides (Optional Client Name, Overhead %, Subcontractor Adj. & Notes)'
    });

    const custRow = document.createElement('div');
    custRow.className = 'tsc-workbench-grid-2';

    const custNameField = createTextField({
      id: 'tscCostCustName',
      label: 'Client / Project Name',
      value: costingState.customerName || '',
      placeholder: 'Optional project name',
      onInput: (val) => {
        costingState.customerName = val;
      }
    });

    const overheadStepper = createHybridStepper({
      id: 'tscCostOverheadPct',
      label: 'Overhead Allocation (%)',
      value: costingState.overheadPct,
      min: 0,
      max: 50,
      step: 1,
      decimals: 0,
      inputMode: 'numeric',
      suffix: '%',
      onChange: (val) => {
        costingState.overheadPct = val;
        updateAllOutputs();
      }
    });

    custRow.append(custNameField.element, overheadStepper.element);

    const drawerGrid = document.createElement('div');
    drawerGrid.className = 'tsc-workbench-grid-2';

    const subStepper = createHybridStepper({
      id: 'tscCostSubFlat',
      label: 'Subcontractor Flat-Rate ($)',
      value: costingState.subcontractorDollars,
      min: 0,
      max: 50000,
      step: 50,
      decimals: 2,
      prefix: '$',
      onChange: (val) => {
        costingState.subcontractorDollars = val;
        updateAllOutputs();
      }
    });

    const varianceField = createTextField({
      id: 'tscCostVarianceNotes',
      label: 'Job Variance Notes',
      value: costingState.varianceNotes,
      placeholder: 'Optional note on extra copper runs or crane rental',
      onInput: (val) => {
        costingState.varianceNotes = val;
        updateAllOutputs();
      }
    });

    drawerGrid.append(subStepper.element, varianceField.element);

    drawer.bodyEl.append(custRow, drawerGrid);

    frag.append(marginStepper.element, steppersGrid, togglesHost, drawer.element);
    controlsHost.replaceChildren(frag);

    activeBindings = {
      selectPresetByIndex: (idx) => {
        if (idx < 0 || idx >= marginPresets.length) return false;
        marginStepper.setValue(marginPresets[idx], true);
        return true;
      },
      stepPrimary: (delta) => marginStepper.stepBy(delta, true),
      switches: [swBurdened, swCommission, swWarranty],
      updateDynamicUi: (res) => {
        swBurdened.setBadge(res.toggleBadges.burdenedLabor.text, res.toggleBadges.burdenedLabor.tone);
        swCommission.setBadge(res.toggleBadges.salesCommission.text, res.toggleBadges.salesCommission.tone);
        swWarranty.setBadge(res.toggleBadges.warrantyReserve.text, res.toggleBadges.warrantyReserve.tone);
        drawer.setActiveSummary(res.overrideSummary);
      }
    };
  }

  function renderToolPanel() {
    if (activeTool === 'quote') renderQuotePanel();
    else if (activeTool === 'dispatch') renderDispatchPanel();
    else renderCostingPanel();
  }

  renderToolPanel();
  updateAllOutputs();

  const detachShortcuts = attachToolShortcuts({
    isActive: () => Boolean(
      section.isConnected
      && !section.closest('.is-locked, [hidden]')
      && !document.body.classList.contains('is-modal-open')
    ),
    onSelectNumber: (idx) => activeBindings.selectPresetByIndex(idx),
    onStepPrimary: (delta) => activeBindings.stepPrimary(delta),
    onToggleSwitch: (idx) => {
      const sw = activeBindings.switches[idx];
      if (sw) sw.toggle();
    },
    onCommit: handleCommit,
    onToggleHelp: toggleLegend,
    onCloseHelp: closeLegend
  });

  // Additional keydown listener for 'h' and 'g' shortcuts
  const handleExtraShortcuts = (event) => {
    if (!section.isConnected || section.closest('.is-locked, [hidden]') || document.body.classList.contains('is-modal-open')) {
      return;
    }
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable)) {
      return;
    }
    if (event.key === 'h' || event.key === 'H') {
      event.preventDefault();
      togglePrivacyMask();
    } else if (event.key === 'g' || event.key === 'G') {
      event.preventDefault();
      openPresentationModal();
    }
  };
  document.addEventListener('keydown', handleExtraShortcuts);

  return {
    element: section,
    setTool: (toolKey) => {
      if (!TOOL_TABS.some((t) => t.value === toolKey)) return;
      activeTool = toolKey;
      switcher.setValue(toolKey, false);
      renderToolPanel();
      updateAllOutputs();
    },
    setTrade: (trade) => {
      if (!QUOTE_TRADES.some((t) => t.value === trade)) return;
      quoteState.trade = trade;
      if (activeTool === 'quote') renderToolPanel();
      updateAllOutputs();
    },
    destroy: () => {
      detachShortcuts();
      document.removeEventListener('keydown', handleExtraShortcuts);
    }
  };
}
