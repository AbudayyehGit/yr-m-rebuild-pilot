export const AI_ENABLED = false;
export const toCents = (val) => Math.round((Number(val) || 0) * 100);
export const formatUSD = (cents) => `$${(cents / 100).toFixed(2)}`;

const QUEUE_KEY = "yr_audit_queue";
const BAG_KEY = "yr_bag";
const AUDIT_CREDIT_CENTS = 4900;

export function readAuditQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}

export function clearAuditQueue() {
  localStorage.removeItem(QUEUE_KEY);
  renderAdminQueue();
}

export function exportAuditQueueJSON() {
  const blob = new Blob([JSON.stringify(readAuditQueue(), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "youradius-audit-queue.json";
  a.click();
  URL.revokeObjectURL(url);
}

export function renderAdminQueue() {
  const dump = document.getElementById("admin-queue-dump");
  if (dump) {
    dump.textContent = JSON.stringify(readAuditQueue(), null, 2);
  }
}

const DEFAULT_CATALOG = [
  {
    sku: "yr-audit-49",
    name: "$49 Sheet & Quote Audit",
    trade: "all",
    priceCents: 4900,
    creditEligible: false,
    turnaroundHours: 72,
    creditWindowDays: 30,
    route: "./portal.html#audit",
  },
  {
    sku: "yr-quote-builder-diy",
    name: "DIY Custom Quote Builder",
    trade: "all",
    priceCents: 19900,
    creditEligible: true,
    route: "./tools/quote-builder.html",
  },
  {
    sku: "yr-calc-hvac",
    name: "HVAC Changeout & Tier Calculator",
    trade: "hvac",
    priceCents: 7900,
    creditEligible: true,
    route: "./tools/hvac-calc.html",
  },
  {
    sku: "yr-calc-electrical",
    name: "Electrical Service & Conduit Calculator",
    trade: "electrical",
    priceCents: 7900,
    creditEligible: true,
    route: "./tools/electrical-calc.html",
  },
  {
    sku: "yr-calc-plumbing",
    name: "Plumbing Repipe & Flat-Rate Calculator",
    trade: "plumbing",
    priceCents: 7900,
    creditEligible: true,
    route: "./tools/plumbing-calc.html",
  },
  {
    sku: "yr-logops-toolbox",
    name: "LogOps Toolbox (5–25 Trucks)",
    trade: "all",
    priceCents: 29900,
    creditEligible: true,
    route: "./tools/logops-toolbox.html",
  },
];

let activeCatalog = DEFAULT_CATALOG.slice();
let activeFilter = "all";
let selectedSku = "yr-calc-hvac";

function readBag() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BAG_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeBag(items) {
  localStorage.setItem(BAG_KEY, JSON.stringify(items));
}

function matchesFilter(item, filter) {
  if (filter === "all") return true;
  if (filter === "packages") return item.trade === "all";
  return item.trade === filter;
}

function renderPDP() {
  const titleEl = document.getElementById("yr-pdp-title");
  const descEl = document.getElementById("yr-pdp-desc");
  const priceEl = document.getElementById("yr-pdp-price");
  const termEl = document.getElementById("yr-pdp-term");
  const openLink = document.getElementById("yr-pdp-open");
  if (!titleEl) return;

  const item = activeCatalog.find((entry) => entry.sku === selectedSku) || activeCatalog[0];
  if (!item) return;

  titleEl.textContent = item.name;
  if (descEl) {
    descEl.textContent = item.creditEligible
      ? `Exact integer-cent calculator/tool (${item.sku}). Full $49.00 Sheet & Quote Audit fee credits 100% within 30 days.`
      : `72-hour turnaround review (${item.sku}). 100% credited within 30 days toward eligible standalone tools or toolboxes.`;
  }
  if (priceEl) priceEl.textContent = formatUSD(item.priceCents);
  if (termEl) {
    termEl.textContent = item.creditEligible
      ? `${formatUSD(Math.max(0, item.priceCents - AUDIT_CREDIT_CENTS))} w/ credit`
      : `${item.turnaroundHours || 72}h SLA`;
  }
  if (openLink) {
    const rawRoute = String(item.route || "./portal.html#audit");
    openLink.href = rawRoute.startsWith("./") || rawRoute.startsWith("../") ? rawRoute : "./portal.html#audit";
  }
}

function renderBag() {
  const listEl = document.getElementById("yr-bag-list");
  const subEl = document.getElementById("yr-bag-subtotal");
  const creditEl = document.getElementById("yr-bag-credit");
  const totalEl = document.getElementById("yr-bag-total");
  const creditToggle = document.getElementById("yr-bag-credit-toggle");
  const navCount = document.getElementById("yr-nav-bag-count");
  const bag = readBag();

  if (navCount) {
    navCount.textContent = bag.length ? ` (${bag.length})` : "";
  }
  if (!listEl) return;

  const frag = document.createDocumentFragment();
  if (bag.length === 0) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = "72h Sheet & Quote Audit (default)";
    const price = document.createElement("strong");
    price.textContent = formatUSD(AUDIT_CREDIT_CENTS);
    li.append(span, price);
    frag.append(li);
  } else {
    bag.forEach((sku, idx) => {
      const item = activeCatalog.find((entry) => entry.sku === sku);
      if (!item) return;
      const li = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = `${item.name} — ${formatUSD(item.priceCents)}`;
      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.textContent = "Remove";
      rmBtn.addEventListener("click", () => {
        const next = readBag();
        next.splice(idx, 1);
        writeBag(next);
        renderBag();
      });
      li.append(label, rmBtn);
      frag.append(li);
    });
  }
  listEl.replaceChildren(frag);

  const items = bag
    .map((sku) => activeCatalog.find((entry) => entry.sku === sku))
    .filter(Boolean);
  const subtotal = items.length
    ? items.reduce((sum, item) => sum + item.priceCents, 0)
    : AUDIT_CREDIT_CENTS;
  const hasEligible = items.some((item) => item.creditEligible);
  const applyCredit = Boolean(creditToggle && creditToggle.checked && hasEligible);
  const credit = applyCredit ? Math.min(AUDIT_CREDIT_CENTS, subtotal) : 0;
  const total = Math.max(0, subtotal - credit);

  if (subEl) subEl.textContent = formatUSD(subtotal);
  if (creditEl) creditEl.textContent = `-${formatUSD(credit)}`;
  if (totalEl) totalEl.textContent = formatUSD(total);
}

function buildCatalogCard(item) {
  const card = document.createElement("article");
  card.className = "yr-sku-card";
  if (item.sku === selectedSku) card.classList.add("is-selected");
  card.dataset.sku = String(item.sku || "");
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");

  const top = document.createElement("div");
  const meta = document.createElement("p");
  meta.className = "yr-sku-meta";
  const tradeLabel = item.trade && item.trade !== "all" ? String(item.trade).toUpperCase() : "All Trades";
  meta.textContent = `${tradeLabel} · ${String(item.sku || "")}`;

  const title = document.createElement("h3");
  title.textContent = String(item.name || "");

  const priceRow = document.createElement("p");
  priceRow.className = "yr-sku-price";
  const cents = Number.isInteger(item.priceCents) ? item.priceCents : 0;
  priceRow.textContent = formatUSD(cents);

  const terms = document.createElement("p");
  terms.className = "yr-sku-terms";
  if (item.creditEligible) {
    const net = Math.max(0, cents - AUDIT_CREDIT_CENTS);
    terms.textContent = `${formatUSD(net)} net w/ $49 credit`;
  } else {
    const hrs = Number(item.turnaroundHours) || 72;
    const days = Number(item.creditWindowDays) || 30;
    terms.textContent = `${hrs}h turnaround · ${days}-day credit`;
  }

  top.append(meta, title, priceRow, terms);

  const actions = document.createElement("div");
  actions.className = "yr-sku-actions";
  const selectNote = document.createElement("span");
  selectNote.textContent = item.sku === selectedSku ? "Selected" : "Select";
  const link = document.createElement("a");
  const rawRoute = String(item.route || "./portal.html#audit");
  link.href = rawRoute.startsWith("./") || rawRoute.startsWith("../") ? rawRoute : "./portal.html#audit";
  link.textContent = item.creditEligible ? "Open tool" : "Queue audit";
  link.addEventListener("click", (e) => e.stopPropagation());
  actions.append(selectNote, link);

  const selectCard = () => {
    selectedSku = item.sku;
    renderCatalog();
    renderPDP();
  };
  card.addEventListener("click", selectCard);
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      selectCard();
    }
  });

  card.append(top, actions);
  return card;
}

function renderCatalog() {
  const catalogTargets = document.querySelectorAll('[data-bind="catalog"]');
  const countEl = document.getElementById("yr-catalog-count");
  const visible = activeCatalog.filter((item) => matchesFilter(item, activeFilter));

  if (countEl) {
    countEl.textContent = `SHOWING ${visible.length} OF ${activeCatalog.length}`;
  }
  if (!catalogTargets.length) return;

  catalogTargets.forEach((container) => {
    const frag = document.createDocumentFragment();
    visible.forEach((item) => {
      frag.append(buildCatalogCard(item));
    });
    container.replaceChildren(frag);
  });
}

function initLivePreview() {
  const root = document.querySelector("[data-live-preview]");
  if (!root || root.dataset.yrBound) return;
  root.dataset.yrBound = "true";

  const presets = {
    hvac: { parts: 1480.0, labor: 1086.21 },
    electrical: { parts: 1120.0, labor: 1290.0 },
    plumbing: { parts: 950.0, labor: 980.0 },
  };
  const tierMultipliers = {
    standard: 1.0,
    pro: 1.25,
    premier: 1.55,
  };

  let currentTrade = "hvac";
  let currentTier = "standard";

  const partsInput = document.getElementById("yr-prev-parts");
  const laborInput = document.getElementById("yr-prev-labor");
  const taxOut = document.getElementById("yr-prev-tax");
  const totalOut = document.getElementById("yr-prev-total");
  const marginOut = document.getElementById("yr-prev-margin");

  const recompute = () => {
    const mult = tierMultipliers[currentTier] || 1.0;
    const baseParts = toCents(partsInput ? partsInput.value : 0);
    const baseLabor = toCents(laborInput ? laborInput.value : 0);
    const parts = Math.round(baseParts * mult);
    const labor = Math.round(baseLabor * mult);
    const subtotal = parts + labor;
    // CDTFA Reg 1521: 9.50% LA tax on parts only; $0.00 tax on labor
    const tax = Math.round((parts * 95) / 1000);
    const total = subtotal + tax;
    const estCost = Math.round(parts * 0.62) + Math.round(labor * 0.54);
    const marginPct = subtotal > 0 ? ((subtotal - estCost) / subtotal) * 100 : 0;

    if (taxOut) taxOut.textContent = formatUSD(tax);
    if (totalOut) totalOut.textContent = formatUSD(total);
    if (marginOut) {
      const status = marginPct >= 38 ? "Healthy" : marginPct >= 28 ? "Watch" : "Low";
      marginOut.textContent = `${marginPct.toFixed(1)}% Margin · ${status}`;
    }
  };

  root.querySelectorAll("[data-preview-trade]").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentTrade = btn.dataset.previewTrade || "hvac";
      root.querySelectorAll("[data-preview-trade]").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
        b.setAttribute("aria-pressed", String(b === btn));
      });
      const preset = presets[currentTrade];
      if (preset && partsInput && laborInput) {
        partsInput.value = preset.parts.toFixed(2);
        laborInput.value = preset.labor.toFixed(2);
      }
      recompute();
    });
  });

  root.querySelectorAll("[data-preview-tier]").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentTier = btn.dataset.previewTier || "standard";
      root.querySelectorAll("[data-preview-tier]").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
        b.setAttribute("aria-pressed", String(b === btn));
      });
      recompute();
    });
  });

  if (partsInput) partsInput.addEventListener("input", recompute);
  if (laborInput) laborInput.addEventListener("input", recompute);

  recompute();
}

function initCatalogAndBag() {
  document.querySelectorAll(".yr-filter-btn").forEach((btn) => {
    if (btn.dataset.yrBound) return;
    btn.dataset.yrBound = "true";
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter || "all";
      document.querySelectorAll(".yr-filter-btn").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
        b.setAttribute("aria-pressed", String(b === btn));
      });
      renderCatalog();
    });
  });

  const addBagBtn = document.getElementById("yr-pdp-add-bag");
  if (addBagBtn && !addBagBtn.dataset.yrBound) {
    addBagBtn.dataset.yrBound = "true";
    addBagBtn.addEventListener("click", () => {
      const next = readBag();
      if (!next.includes(selectedSku)) next.push(selectedSku);
      writeBag(next);
      const creditToggle = document.getElementById("yr-bag-credit-toggle");
      if (creditToggle && next.some((sku) => activeCatalog.find((e) => e.sku === sku)?.creditEligible)) {
        creditToggle.checked = true;
      }
      renderBag();
    });
  }

  const creditToggle = document.getElementById("yr-bag-credit-toggle");
  if (creditToggle && !creditToggle.dataset.yrBound) {
    creditToggle.dataset.yrBound = "true";
    creditToggle.addEventListener("change", renderBag);
  }

  renderCatalog();
  renderPDP();
  renderBag();
}

async function hydrateStarterData() {
  const corridorTargets = document.querySelectorAll('[data-bind="corridors"]');
  const catalogTargets = document.querySelectorAll('[data-bind="catalog"]');
  if (!corridorTargets.length && !catalogTargets.length) return;
  try {
    const base = document.body.dataset.route?.startsWith("tools-") ? "../STARTER_DATA.json" : "./STARTER_DATA.json";
    const res = await fetch(base);
    if (!res.ok) return;
    const data = await res.json();
    if (corridorTargets.length && Array.isArray(data.corridors)) {
      const text = `${data.corridors.join(", ")}.`;
      corridorTargets.forEach((el) => { el.textContent = text; });
    }
    if (Array.isArray(data.catalog) && data.catalog.length) {
      activeCatalog = data.catalog;
      if (!activeCatalog.some((e) => e.sku === selectedSku)) {
        selectedSku = activeCatalog[0].sku;
      }
      renderCatalog();
      renderPDP();
      renderBag();
    }
  } catch {
    // Keep static fallback content
  }
}

const form = document.getElementById("audit-intake-form");
if (form && !form.dataset.yrBound) {
  form.dataset.yrBound = "true";
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const queue = readAuditQueue();
    queue.push({ ...data, queuedAt: new Date().toISOString() });
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    const status = document.getElementById("audit-status");
    if (status) status.textContent = "Queued locally for $49 Sheet & Quote Audit review.";
    form.reset();
    renderAdminQueue();
  });
}

const exportBtn = document.getElementById("admin-export-btn");
if (exportBtn && !exportBtn.dataset.yrBound) {
  exportBtn.dataset.yrBound = "true";
  exportBtn.addEventListener("click", exportAuditQueueJSON);
}

const clearBtn = document.getElementById("admin-clear-btn");
if (clearBtn && !clearBtn.dataset.yrBound) {
  clearBtn.dataset.yrBound = "true";
  clearBtn.addEventListener("click", clearAuditQueue);
}

initLivePreview();
initCatalogAndBag();
renderAdminQueue();
hydrateStarterData();
