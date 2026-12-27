export const AI_ENABLED = false;
export const formatUSD = (cents) => `$${(cents / 100).toFixed(2)}`;

const DEFAULT_BAG_KEY = "yr_bag";
const DEFAULT_CREDIT_CENTS = 4900;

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

function safeRoute(raw) {
  const s = String(raw || "./portal.html#audit");
  return s.startsWith("./") || s.startsWith("../") || s.startsWith("/") ? s : "./portal.html#audit";
}

function matchesFilter(item, filter) {
  if (filter === "all") return true;
  if (filter === "packages") return item.trade === "all";
  return item.trade === filter;
}

export function mountCatalog(root, options = {}) {
  if (!root || root.dataset.yrCatalogBound === "true") return;
  root.dataset.yrCatalogBound = "true";

  const bagKey = options.bagKey || DEFAULT_BAG_KEY;
  const creditCents = Number.isInteger(options.creditCents) ? options.creditCents : DEFAULT_CREDIT_CENTS;
  const dataUrl = options.dataUrl || "./STARTER_DATA.json";

  let catalog = Array.isArray(options.catalog) && options.catalog.length
    ? options.catalog.slice()
    : DEFAULT_CATALOG.slice();
  let filter = "all";
  let selectedSku = catalog[2]?.sku || catalog[0]?.sku || "";

  const q = (sel) => root.querySelector(sel);
  const readBag = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(bagKey) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const writeBag = (items) => {
    localStorage.setItem(bagKey, JSON.stringify(items));
  };

  function renderList() {
    const listEl = q("[data-yr-catalog-list]");
    const countEl = q("#yr-catalog-count");
    const visible = catalog.filter((item) => matchesFilter(item, filter));

    if (countEl) countEl.textContent = `Showing ${visible.length} of ${catalog.length}`;
    if (!listEl) return;

    const frag = document.createDocumentFragment();
    visible.forEach((item) => {
      const article = document.createElement("article");
      article.dataset.sku = item.sku;
      article.setAttribute("aria-selected", String(item.sku === selectedSku));

      const meta = document.createElement("p");
      const tradeLabel = item.trade && item.trade !== "all" ? item.trade.toUpperCase() : "All Trades";
      meta.textContent = `${tradeLabel} · ${item.sku}`;

      const heading = document.createElement("h3");
      heading.textContent = item.name;

      const price = document.createElement("p");
      price.textContent = formatUSD(item.priceCents);

      const note = document.createElement("p");
      note.textContent = item.creditEligible
        ? `${formatUSD(Math.max(0, item.priceCents - creditCents))} net w/ ${formatUSD(creditCents)} credit`
        : `${item.turnaroundHours || 72}h turnaround · ${item.creditWindowDays || 30}-day credit`;

      const controls = document.createElement("div");
      const selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.textContent = item.sku === selectedSku ? "Selected" : "Select";
      selectBtn.setAttribute("aria-pressed", String(item.sku === selectedSku));
      selectBtn.addEventListener("click", () => {
        selectedSku = item.sku;
        renderList();
        renderSelected();
      });

      const link = document.createElement("a");
      link.href = safeRoute(item.route);
      link.textContent = item.creditEligible ? "Open Tool" : "Queue Audit";

      controls.append(selectBtn, document.createTextNode(" "), link);
      article.append(meta, heading, price, note, controls);
      frag.append(article);
    });
    listEl.replaceChildren(frag);
  }

  function renderSelected() {
    const item = catalog.find((entry) => entry.sku === selectedSku) || catalog[0];
    if (!item) return;

    const nameEl = q("[data-yr-selected-name]");
    const metaEl = q("[data-yr-selected-meta]");
    const descEl = q("[data-yr-selected-desc]");
    const priceEl = q("[data-yr-selected-price]");
    const netEl = q("[data-yr-selected-net]");
    const openEl = q("[data-yr-open-tool]");

    const tradeLabel = item.trade && item.trade !== "all" ? item.trade.toUpperCase() : "All Trades";
    if (nameEl) nameEl.textContent = item.name;
    if (metaEl) metaEl.textContent = `${tradeLabel} · ${item.sku}`;
    if (descEl) {
      descEl.textContent = item.creditEligible
        ? `Exact integer-cent tool. Full ${formatUSD(creditCents)} Sheet & Quote Audit fee credits 100% within 30 days.`
        : `${item.turnaroundHours || 72}-hour turnaround review. 100% credited within ${item.creditWindowDays || 30} days toward eligible tools or toolboxes.`;
    }
    if (priceEl) priceEl.textContent = formatUSD(item.priceCents);
    if (netEl) {
      netEl.textContent = item.creditEligible
        ? `${formatUSD(Math.max(0, item.priceCents - creditCents))} net w/ ${formatUSD(creditCents)} audit credit (30 days)`
        : `${item.turnaroundHours || 72}h turnaround · ${item.creditWindowDays || 30}-day credit`;
    }
    if (openEl) {
      openEl.href = safeRoute(item.route);
      openEl.textContent = item.creditEligible ? "Open Tool" : "Queue Audit";
    }
  }

  function renderBag() {
    const listEl = q("[data-yr-bag-list]");
    const subEl = q("[data-yr-bag-subtotal]");
    const creditEl = q("[data-yr-bag-credit]");
    const totalEl = q("[data-yr-bag-total]");
    const toggleEl = q("[data-yr-credit-toggle]");
    if (!listEl) return;

    const bag = readBag();
    const frag = document.createDocumentFragment();

    if (bag.length === 0) {
      const li = document.createElement("li");
      li.textContent = `72h Sheet & Quote Audit (default) — ${formatUSD(creditCents)}`;
      frag.append(li);
    } else {
      bag.forEach((sku, idx) => {
        const item = catalog.find((entry) => entry.sku === sku);
        if (!item) return;
        const li = document.createElement("li");
        const label = document.createElement("span");
        label.textContent = `${item.name} — ${formatUSD(item.priceCents)} `;
        const rm = document.createElement("button");
        rm.type = "button";
        rm.textContent = "Remove";
        rm.addEventListener("click", () => {
          const next = readBag();
          next.splice(idx, 1);
          writeBag(next);
          renderBag();
        });
        li.append(label, rm);
        frag.append(li);
      });
    }
    listEl.replaceChildren(frag);

    const items = bag.map((sku) => catalog.find((entry) => entry.sku === sku)).filter(Boolean);
    const subtotal = items.length ? items.reduce((sum, item) => sum + item.priceCents, 0) : creditCents;
    const hasEligible = items.some((item) => item.creditEligible);
    const credit = toggleEl?.checked && hasEligible ? Math.min(creditCents, subtotal) : 0;

    if (subEl) subEl.textContent = formatUSD(subtotal);
    if (creditEl) creditEl.textContent = `-${formatUSD(credit)}`;
    if (totalEl) totalEl.textContent = formatUSD(Math.max(0, subtotal - credit));
  }

  root.querySelectorAll("[data-yr-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      filter = btn.dataset.yrFilter || "all";
      root.querySelectorAll("[data-yr-filter]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      renderList();
    });
  });

  const addBtn = q("[data-yr-add-bag]");
  if (addBtn) {
    addBtn.addEventListener("click", () => {
      const next = readBag();
      if (!next.includes(selectedSku)) next.push(selectedSku);
      writeBag(next);
      renderBag();
    });
  }

  const toggleEl = q("[data-yr-credit-toggle]");
  if (toggleEl) toggleEl.addEventListener("change", renderBag);

  renderList();
  renderSelected();
  renderBag();

  fetch(dataUrl)
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (Array.isArray(data?.catalog) && data.catalog.length) {
        catalog = data.catalog;
        if (!catalog.some((e) => e.sku === selectedSku)) selectedSku = catalog[0].sku;
        renderList();
        renderSelected();
        renderBag();
      }
    })
    .catch(() => {
      // Retain built-in DEFAULT_CATALOG fallback
    });
}

document.querySelectorAll("[data-yr-catalog-root]").forEach((el) => mountCatalog(el));
