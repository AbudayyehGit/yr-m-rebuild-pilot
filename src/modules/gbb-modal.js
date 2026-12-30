// TrueShopCalc — Good / Better / Best Homeowner Presentation Modal
// AI_ENABLED = false | Strict Same-Origin CSP (zero innerHTML / zero inline styles)

import { divRoundHalfUp } from '../core/core-engine.js';
import { fmtUSDCents } from '../modules/dom-helpers.js';

export function openGbbModal({ toolKey, state, result, onSelectTier }) {
  const existing = document.getElementById('tscGbbModalBackdrop');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'tscGbbModalBackdrop';
  backdrop.className = 'modal-backdrop open portal-gate-overlay';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'tscGbbTitle');

  const card = document.createElement('div');
  card.className = 'modal-card auth-gate-card tsc-gbb-card';

  const header = document.createElement('div');
  header.className = 'auth-gate-header';

  const headerCopy = document.createElement('div');
  headerCopy.className = 'auth-gate-header-copy';

  const eyebrow = document.createElement('div');
  eyebrow.className = 'sec-tag';
  eyebrow.textContent = 'Homeowner Presentation · Good / Better / Best';

  const title = document.createElement('h3');
  title.id = 'tscGbbTitle';
  title.textContent = toolKey === 'quote'
    ? `${state.trade} System Options & Protection`
    : toolKey === 'dispatch'
      ? 'Service Priority Options'
      : 'Job Investment Options';

  headerCopy.append(eyebrow, title);
  header.appendChild(headerCopy);

  const desc = document.createElement('p');
  desc.className = 'auth-gate-desc';
  desc.textContent = 'Present these verified investment options clearly to the customer. All internal cost and margin metrics are masked.';

  // Compute 3 tiers (Good = Base/Repair, Better = Recommended Upgrade, Best = Premium / Comprehensive Protection)
  const baseCents = result.totalCents || result.totalTicketCents || result.recommendedSellCents || 150000;
  const tiers = [
    {
      key: 'good',
      badge: 'Standard Repair / Base',
      priceCents: divRoundHalfUp(baseCents * 8200, 10000),
      summary: toolKey === 'quote' ? 'Core component repair / standard manufacturer warranty' : toolKey === 'dispatch' ? 'Scheduled Standard Arrival Window' : 'Standard Scope & Labor Estimate'
    },
    {
      key: 'better',
      badge: 'Recommended Upgrade',
      priceCents: baseCents,
      summary: toolKey === 'quote' ? `${state.specSummary || 'Full System Replacement'} with 2-Year Maintenance Agreement` : toolKey === 'dispatch' ? 'Priority Same-Day Dispatch w/ Parts on Truck' : 'Complete Scope + Burdened Labor & Warranty Holdback',
      highlight: true
    },
    {
      key: 'best',
      badge: 'Ultimate Protection + Extension',
      priceCents: divRoundHalfUp(baseCents * 13500, 10000),
      summary: toolKey === 'quote' ? 'Complete System + Surge Protection + 10-Year Labor Warranty' : toolKey === 'dispatch' ? 'Emergency 2-Tech Priority Assist + Guaranteed 2-Hour Window' : 'Comprehensive Project Scope + Extended Warranty & Priority Service'
    }
  ];

  const grid = document.createElement('div');
  grid.className = 'tsc-gbb-grid';

  tiers.forEach((t) => {
    const tierCard = document.createElement('article');
    tierCard.className = `tsc-gbb-tier ${t.highlight ? 'is-highlight' : ''}`;

    const badgeEl = document.createElement('span');
    badgeEl.className = 'shop-stamp is-verified';
    badgeEl.textContent = t.badge;

    const priceEl = document.createElement('div');
    priceEl.className = 'tsc-gbb-price tsc-tabular-nums';
    priceEl.textContent = fmtUSDCents(t.priceCents);

    const summaryEl = document.createElement('p');
    summaryEl.className = 'tsc-gbb-summary';
    summaryEl.textContent = t.summary;

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'pkg-select-btn';
    selectBtn.setAttribute('data-btn', 'cta');
    selectBtn.textContent = t.key === 'good'
      ? 'Select Standard'
      : t.key === 'better'
        ? 'Select Recommended'
        : 'Select Ultimate';
    selectBtn.addEventListener('click', () => {
      if (typeof onSelectTier === 'function') {
        onSelectTier(t);
      }
      dismiss();
    });

    tierCard.append(badgeEl, priceEl, summaryEl, selectBtn);
    grid.appendChild(tierCard);
  });

  const actions = document.createElement('div');
  actions.className = 'auth-gate-actions';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('data-btn', 'nav');
  closeBtn.textContent = 'Close Presentation';

  const dismiss = () => {
    document.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    document.body.classList.remove('is-modal-open');
  };

  closeBtn.addEventListener('click', dismiss);
  actions.appendChild(closeBtn);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
    }
  };

  card.append(header, desc, grid, actions);
  backdrop.appendChild(card);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) dismiss();
  });

  document.body.appendChild(backdrop);
  document.body.classList.add('is-modal-open');
  document.addEventListener('keydown', onKeyDown, true);
  closeBtn.focus();
}
