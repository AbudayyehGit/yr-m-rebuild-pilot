const fmtUSD = (val) => val.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const routeConfigs = {
  '/': { routeTag: '3 · Homepage Hero · Zero-AI · Exact Penny Math', headline: 'Turn shop spreadsheets into field quote tools.', subhead: 'Built for 3–10 truck Los Angeles HVAC, electrical, and plumbing shops—lock in your exact margins, CDTFA Reg 1521 parts-only tax, and unlimited tech seats for one flat fee.', defaultTrade: 'HVAC', pdpEyebrow: '5 · PDP · LA HVAC Rules · CDTFA Reg 1521', pdpTitle: 'LA HVAC Quote Calculator', pdpDesc: 'Fast field quote builder for tonnage sizing, Good/Better/Best options, permit fees, and LA district parts-only tax.', pdpSample: '$2,706.81' },
  '/la': { routeTag: '3 · Greater LA Hub · CDTFA Reg 1521 · 9.50% District Tax', headline: 'Los Angeles trade quote tools built from your exact sheet.', subhead: 'Serving 3–10 truck HVAC, electrical, and plumbing shops across Los Angeles County—exact Reg 1521 parts-only tax and zero per-seat SaaS rent.', defaultTrade: 'HVAC', pdpEyebrow: '5 · PDP · Los Angeles County Tax Rules', pdpTitle: 'LA Multi-Trade Quote Engine', pdpDesc: 'Locks in LA County 9.50% parts-only tax, $0 installation labor tax, and your exact markup tiers across every truck.', pdpSample: '$2,706.81' },
  '/hvac': { routeTag: '3 · LA HVAC Route · Heat Pump & Changeout Math', headline: 'Turn HVAC pricing sheets into fast field quote tools.', subhead: 'Built for 3–10 truck LA HVAC shops—tonnage sizing, Good/Better/Best equipment tiers, permit fees, and CDTFA Reg 1521 parts-only tax.', defaultTrade: 'HVAC', pdpEyebrow: '5 · PDP · LA HVAC Rules · CDTFA Reg 1521', pdpTitle: 'LA HVAC Quote Calculator', pdpDesc: 'Fast field quote builder for tonnage sizing, Good/Better/Best options, permit fees, and LA district parts-only tax.', pdpSample: '$2,706.81' },
  '/electrical': { routeTag: '3 · LA Electrical Route · Panel & EV Charger Math', headline: 'Turn electrical bid sheets into exact field quote tools.', subhead: 'Built for 3–10 truck LA electrical contractors—200A panel upgrades, EV charger circuits, wire markups, and CDTFA Reg 1521 parts-only tax.', defaultTrade: 'Electrical', pdpEyebrow: '5 · PDP · LA Electrical Rules · CDTFA Reg 1521', pdpTitle: 'LA Electrical Quote Calculator', pdpDesc: 'Deterministic panel upgrade, subpanel, and EV circuit estimator with LA parts-only tax and protected labor margins.', pdpSample: '$3,792.40' },
  '/plumbing': { routeTag: '3 · LA Plumbing Route · Repipe & Water Heater Math', headline: 'Turn plumbing rate sheets into exact field quote tools.', subhead: 'Built for 3–10 truck LA plumbing shops—PEX repipes, tankless water heaters, sewer lateral bids, and CDTFA Reg 1521 parts-only tax.', defaultTrade: 'Plumbing', pdpEyebrow: '5 · PDP · LA Plumbing Rules · CDTFA Reg 1521', pdpTitle: 'LA Plumbing Quote Calculator', pdpDesc: 'Exact fixture-count repipe and tankless water heater quote builder with Reg 1521 parts-only tax and Good/Better/Best tiers.', pdpSample: '$3,897.31' }
};
const tradeBases = { HVAC: { parts: 1480, labor: 1086.21 }, Electrical: { parts: 1920, labor: 1690.00 }, Plumbing: { parts: 1640, labor: 2101.51 } };
let activeTrade = 'HVAC';
let activeMult = 1.0;
function applyRoutePreset(routePath, pushUrl = false) {
  const cfg = routeConfigs[routePath] || routeConfigs['/'];
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setText('heroRouteTag', cfg.routeTag);
  setText('heroHeadline', cfg.headline);
  setText('heroSubhead', cfg.subhead);
  setText('pdpEyebrow', cfg.pdpEyebrow);
  setText('pdpTitle', cfg.pdpTitle);
  setText('pdpDesc', cfg.pdpDesc);
  setText('pdpSample', cfg.pdpSample);
  document.querySelectorAll('[data-route]').forEach(el => { el.classList.toggle('active', el.getAttribute('data-route') === routePath); });
  const tradeBtn = document.querySelector(`.seg-btn[data-trade="${cfg.defaultTrade}"]`);
  if (tradeBtn) setTrade(tradeBtn, cfg.defaultTrade);
  const tradeSelect = document.getElementById('tradeSelect');
  if (tradeSelect && ['HVAC', 'Electrical', 'Plumbing'].includes(cfg.defaultTrade)) { tradeSelect.value = cfg.defaultTrade; }
  if (pushUrl && window.history && window.location.protocol.startsWith('http')) {
    try { window.history.replaceState({}, '', routePath); } catch (e) {}
  }
}
function recalcQuote() {
  const partsInput = document.getElementById('partsInput');
  const laborInput = document.getElementById('laborInput');
  if (!partsInput || !laborInput) return;
  const parts = Math.max(0, parseFloat(partsInput.value) || 0);
  const labor = Math.max(0, parseFloat(laborInput.value) || 0);
  const partsCents = toCentsRoundHalfUp(parts);
  const laborCents = toCentsRoundHalfUp(labor);
  const taxCents = divRoundHalfUp(partsCents * 950, 10000);
  const subtotalCents = partsCents + laborCents;
  const totalCents = subtotalCents + taxCents;
  const estCost = parts * 0.62 + labor * 0.54;
  const subtotal = subtotalCents / 100;
  const marginPct = subtotal > 0 ? (((subtotal - estCost) / subtotal) * 100).toFixed(1) : '0.0';
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setText('taxOut', fmtUSD(taxCents / 100));
  setText('totalOut', fmtUSD(totalCents / 100));
  setText('marginOut', `${marginPct}% Margin · Healthy`);
}
function setTrade(btn, trade) {
  activeTrade = trade;
  btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  applyPresetValues();
}
function setTier(tier) {
  activeMult = tier === 'pro' ? 1.25 : tier === 'prem' ? 1.55 : 1.0;
  ['tierStd', 'tierPro', 'tierPrem'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.remove('tier-active'); });
  const target = document.getElementById(tier === 'pro' ? 'tierPro' : tier === 'prem' ? 'tierPrem' : 'tierStd');
  if (target) target.classList.add('tier-active');
  applyPresetValues();
}
function applyPresetValues() {
  const base = tradeBases[activeTrade];
  const partsInput = document.getElementById('partsInput');
  const laborInput = document.getElementById('laborInput');
  if (partsInput) partsInput.value = (base.parts * activeMult).toFixed(2);
  if (laborInput) laborInput.value = (base.labor * (1 + (activeMult - 1) * 0.4)).toFixed(2);
  recalcQuote();
}
function openPdfModal() {
  const partsInput = document.getElementById('partsInput');
  const laborInput = document.getElementById('laborInput');
  const parts = Math.max(0, parseFloat(partsInput ? partsInput.value : 0) || 0);
  const labor = Math.max(0, parseFloat(laborInput ? laborInput.value : 0) || 0);
  const partsCents = toCentsRoundHalfUp(parts);
  const laborCents = toCentsRoundHalfUp(labor);
  const taxCents = divRoundHalfUp(partsCents * 950, 10000);
  const totalCents = partsCents + laborCents + taxCents;
  const tierLabel = activeMult === 1.25 ? 'Pro' : activeMult === 1.55 ? 'Premier' : 'Standard';
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setText('pdfTitle', `LA ${activeTrade} Proposal — ${tierLabel}`);
  setText('pdfParts', fmtUSD(partsCents / 100));
  setText('pdfLabor', fmtUSD(laborCents / 100));
  setText('pdfTax', fmtUSD(taxCents / 100));
  setText('pdfTotal', fmtUSD(totalCents / 100));
  const modal = document.getElementById('pdfModal');
  if (modal) modal.classList.add('open');
}
function closePdfModal() {
  const modal = document.getElementById('pdfModal');
  if (modal) modal.classList.remove('open');
}
function filterTools(btn, countLabel) {
  document.querySelectorAll('#sec-search .filter-pill').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const res = document.getElementById('resultCount');
  if (res) res.textContent = countLabel;
}
function toCentsRoundHalfUp(amount) {
  const scaled = amount * 100;
  const q = Math.trunc(scaled);
  const r = scaled - q;
  if (r >= 0.5) return q + 1;
  if (r <= -0.5) return q - 1;
  return q;
}
function divRoundHalfUp(numerator, denominator) {
  const q = Math.trunc(numerator / denominator);
  const r = numerator % denominator;
  if (r !== 0 && Math.abs(r) * 2 >= Math.abs(denominator)) {
    return q + (numerator >= 0 ? 1 : -1);
  }
  return q;
}
let currentPackage = { name: '72h Sheet & Quote Audit', priceCents: 3900 };
function selectPackage(name, price) {
  const priceCents = Number.isInteger(price) ? price : toCentsRoundHalfUp(price);
  currentPackage = { name, priceCents };
  const bagName = document.getElementById('bagItemName');
  if (bagName) bagName.textContent = name;
  updateBagDisplay();
}
function updateBagDisplay() {
  const applyCreditEl = document.getElementById('applyCredit');
  const applyCredit = applyCreditEl ? applyCreditEl.checked : false;
  const creditCents = (currentPackage.priceCents > 3900 && applyCredit) ? 3900 : 0;
  const dueCents = Math.max(0, currentPackage.priceCents - creditCents);
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setText('bagSubtotal', fmtUSD(currentPackage.priceCents / 100));
  setText('bagCredit', creditCents > 0 ? '-' + fmtUSD(creditCents / 100) : '$0.00');
  setText('bagTotal', fmtUSD(dueCents / 100));
  setText('checkoutSubmitBtn', `Stage Preview Order — ${fmtUSD(dueCents / 100)}`);
}
function setScaleMode(mode) {
  const canvas = document.getElementById('yrCanvas');
  if (!canvas) return;
  if (mode === 'fit' && window.innerWidth >= 980) {
    document.body.classList.add('fit-screen');
    document.getElementById('btnFit')?.classList.add('active');
    document.getElementById('btnActual')?.classList.remove('active');
    applyFitScale();
  } else {
    document.body.classList.remove('fit-screen');
    document.getElementById('btnActual')?.classList.add('active');
    document.getElementById('btnFit')?.classList.remove('active');
    canvas.style.transform = '';
  }
}
function applyFitScale() {
  const canvas = document.getElementById('yrCanvas');
  if (!canvas || !document.body.classList.contains('fit-screen') || window.innerWidth < 980) return;
  const scale = Math.min((window.innerWidth - 24) / 980, (window.innerHeight - 60) / 1745, 1);
  canvas.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', () => {
  const canvas = document.getElementById('yrCanvas');
  if (!canvas) return;
  if (window.innerWidth < 980) {
    document.body.classList.remove('fit-screen');
    canvas.style.transform = '';
  } else {
    applyFitScale();
  }
});
function bindStrictCspListeners() {
  document.querySelectorAll('.viewport-toolbar [data-route]').forEach(btn => {
    btn.addEventListener('click', () => applyRoutePreset(btn.getAttribute('data-route'), true));
  });
  const btnActual = document.getElementById('btnActual');
  const btnFit = document.getElementById('btnFit');
  if (btnActual) btnActual.addEventListener('click', () => setScaleMode('actual'));
  if (btnFit) btnFit.addEventListener('click', () => setScaleMode('fit'));
  document.querySelectorAll('.seg-btn[data-trade]').forEach(btn => {
    btn.addEventListener('click', () => setTrade(btn, btn.getAttribute('data-trade')));
  });
  const tierStd = document.getElementById('tierStd');
  const tierPro = document.getElementById('tierPro');
  const tierPrem = document.getElementById('tierPrem');
  if (tierStd) tierStd.addEventListener('click', () => setTier('std'));
  if (tierPro) tierPro.addEventListener('click', () => setTier('pro'));
  if (tierPrem) tierPrem.addEventListener('click', () => setTier('prem'));
  const partsInput = document.getElementById('partsInput');
  const laborInput = document.getElementById('laborInput');
  if (partsInput) partsInput.addEventListener('input', recalcQuote);
  if (laborInput) laborInput.addEventListener('input', recalcQuote);
  const pdfModal = document.getElementById('pdfModal');
  if (pdfModal) {
    pdfModal.addEventListener('click', (event) => { if (event.target === pdfModal) closePdfModal(); });
  }
  const closePdfBtn = document.getElementById('closePdfBtn');
  if (closePdfBtn) closePdfBtn.addEventListener('click', closePdfModal);
  const previewPdfBtn = document.getElementById('previewPdfBtn');
  if (previewPdfBtn) previewPdfBtn.addEventListener('click', openPdfModal);
  const applyCredit = document.getElementById('applyCredit');
  if (applyCredit) applyCredit.addEventListener('change', updateBagDisplay);
  const checkoutForm = document.querySelector('.checkout-form');
  if (checkoutForm) {
    checkoutForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const totalText = document.getElementById('bagTotal')?.textContent || '$39.00';
      const status = document.getElementById('checkoutStatus');
      if (status) status.textContent = `Order staged for ${totalText}`;
    });
  }
  document.querySelectorAll('[data-audit-cta]').forEach(el => {
    el.addEventListener('click', () => selectPackage('72h Sheet Audit', 39));
  });
  const addToBagBtn = document.getElementById('addToBagBtn');
  if (addToBagBtn) {
    addToBagBtn.addEventListener('click', () => {
      const title = document.getElementById('pdpTitle')?.textContent || 'LA HVAC Quote Calculator';
      selectPackage(title, 595);
    });
  }
  const resetBagBtn = document.getElementById('resetBagBtn');
  if (resetBagBtn) resetBagBtn.addEventListener('click', () => selectPackage('72h Sheet Audit', 39));
  const filterMap = [
    ['filterAll', '4 of 4', null],
    ['filterHvac', '1 of 4', '/hvac'],
    ['filterElec', '1 of 4', '/electrical'],
    ['filterPlumb', '1 of 4', '/plumbing'],
    ['filterPkg', '4 of 4', null]
  ];
  filterMap.forEach(([id, label, route]) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => { filterTools(btn, label); if (route) applyRoutePreset(route, true); });
    }
  });
}
document.addEventListener('DOMContentLoaded', () => {
  bindStrictCspListeners();
  const canvas = document.getElementById('yrCanvas');
  const attrRoute = canvas ? canvas.getAttribute('data-initial-route') : null;
  const initialRoute = attrRoute || window.__INITIAL_ROUTE__ || (routeConfigs[window.location.pathname] ? window.location.pathname : '/');
  applyRoutePreset(initialRoute, false);
  updateBagDisplay();
});
