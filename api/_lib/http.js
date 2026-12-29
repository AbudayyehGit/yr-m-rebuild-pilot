const ALLOWED_ROUTES = new Set([
  '/',
  '/catalog',
  '/la',
  '/hvac',
  '/plumbing',
  '/electrical',
  '/portal',
  '/admin'
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sendOk(res, data = {}, statusCode = 200, extraTopLevel = null) {
  const payload = extraTopLevel && typeof extraTopLevel === 'object'
    ? { ok: true, ...extraTopLevel, data }
    : { ok: true, data };
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function sendError(res, statusCode, code, message, extra = null) {
  const payload = {
    ok: false,
    error: {
      code: String(code || 'SERVER_ERROR'),
      message: String(message || 'Unexpected error')
    }
  };
  if (extra && typeof extra === 'object') {
    payload.data = extra;
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function isValidEmail(email) {
  return EMAIL_RE.test(String(email || '').trim());
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase().slice(0, 160);
}

export function normalizeRoute(route) {
  const value = String(route || '/').trim();
  const base = value.split('?')[0].split('#')[0];
  return ALLOWED_ROUTES.has(base) ? base : '/';
}

export function scrubFormulaString(value, maxLen = 160) {
  const raw = String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
  if (!raw) return '';
  if (/^[=+\-@]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

export function slugifyShopName(name) {
  const cleaned = String(name || 'shop')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'shop';
}

export function resolveOrigin(req) {
  const configured = process.env.APP_URL ? String(process.env.APP_URL).trim() : '';
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const headers = req && req.headers ? req.headers : {};
  const rawHost = String(headers['x-forwarded-host'] || headers.host || 'localhost:3000').split(',')[0].trim();
  const host = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost) ? rawHost : 'localhost:3000';
  const proto = String(headers['x-forwarded-proto'] || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')).split(',')[0].trim();
  const safeProto = proto === 'http' || proto === 'https' ? proto : 'https';
  return `${safeProto}://${host}`;
}

export function getQueryParams(req) {
  const rawUrl = String((req && req.url) || '/');
  try {
    return new URL(rawUrl, 'http://localhost').searchParams;
  } catch (_err) {
    return new URLSearchParams();
  }
}

export function parseJsonBody(req) {
  if (req && req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return Promise.resolve(req.body);
  }
  if (req && typeof req.body === 'string') {
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch (_err) {
      return Promise.resolve(null);
    }
  }
  if (req && Buffer.isBuffer(req.body)) {
    try {
      return Promise.resolve(JSON.parse(req.body.toString('utf8')));
    } catch (_err) {
      return Promise.resolve(null);
    }
  }
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_err) {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

export async function readRawBody(req) {
  if (req && Buffer.isBuffer(req.rawBody)) return req.rawBody;
  if (req && typeof req.rawBody === 'string') return Buffer.from(req.rawBody, 'utf8');
  if (req && Buffer.isBuffer(req.body)) return req.body;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export function parseCookies(req) {
  const header = req && req.headers ? String(req.headers.cookie || '') : '';
  const map = new Map();
  if (!header) return map;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      map.set(key, decodeURIComponent(val));
    } catch (_err) {
      map.set(key, val);
    }
  }
  return map;
}

export function appendSetCookie(res, cookieStr) {
  const existing = typeof res.getHeader === 'function' ? res.getHeader('Set-Cookie') : undefined;
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieStr]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}
