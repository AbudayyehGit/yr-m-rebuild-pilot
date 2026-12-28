// YouRadius.com — Global Event-Delegated Numeric Input Formatter
// AI_ENABLED = false | Preserves exact string/cent parsing for all dynamic calculators

export function parseRawNumber(value) {
  const n = parseFloat(String(value ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function formatDisplayNumber(num, decimals = 2) {
  const safe = Number.isFinite(num) ? num : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export function initGlobalNumFormatter() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (window.__yrNumFormatterMounted) return;
  window.__yrNumFormatterMounted = true;

  document.addEventListener('focusin', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('.yr-num-input') : null;
    if (!el) return;
    const raw = parseRawNumber(el.value);
    el.value = raw === 0 ? '' : String(raw);
    requestAnimationFrame(() => el.select());
  });

  document.addEventListener('focusout', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('.yr-num-input') : null;
    if (!el) return;
    const dec = Number(el.dataset.decimals ?? 2);
    const raw = parseRawNumber(el.value);
    el.dataset.cents = String(Math.round(raw * 100));
    el.value = formatDisplayNumber(raw, dec);
  });
}

// Auto-mount once when loaded in browser context
initGlobalNumFormatter();
