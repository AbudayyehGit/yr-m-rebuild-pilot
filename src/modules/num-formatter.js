// TrueShopCalc — Global Event-Delegated Numeric Input Formatter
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

function toCentsExact(num) {
  if (!Number.isFinite(num)) return 0;
  const fixed = num.toFixed(6);
  const neg = fixed.startsWith('-');
  const abs = neg ? fixed.slice(1) : fixed;
  const [intPart, fracRaw = ''] = abs.split('.');
  const frac = fracRaw.padEnd(3, '0');
  const base = BigInt(intPart || '0') * 100n + BigInt(frac.slice(0, 2));
  const rounded = Number(frac[2] || '0') >= 5 ? base + 1n : base;
  return Number(neg ? -rounded : rounded);
}

function initGlobalNumFormatter() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (window.__tscNumFormatterMounted) return;
  window.__tscNumFormatterMounted = true;

  document.addEventListener('focusin', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('.tsc-num-input') : null;
    if (!el) return;
    const raw = parseRawNumber(el.value);
    el.value = raw === 0 ? '' : String(raw);
    requestAnimationFrame(() => el.select());
  });

  document.addEventListener('focusout', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('.tsc-num-input') : null;
    if (!el) return;
    const dec = Number(el.dataset.decimals ?? 2);
    let raw = parseRawNumber(el.value);
    if (el.dataset.min !== undefined && el.dataset.min !== '') {
      const minVal = Number(el.dataset.min);
      if (Number.isFinite(minVal)) raw = Math.max(minVal, raw);
    }
    if (el.dataset.max !== undefined && el.dataset.max !== '') {
      const maxVal = Number(el.dataset.max);
      if (Number.isFinite(maxVal)) raw = Math.min(maxVal, raw);
    }
    el.dataset.cents = String(toCentsExact(raw));
    el.value = formatDisplayNumber(raw, dec);
  });
}

// Auto-mount once when loaded in browser context
initGlobalNumFormatter();
