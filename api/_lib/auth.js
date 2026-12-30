import crypto from 'node:crypto';
import { appendSetCookie, getQueryParams, normalizeEmail, parseCookies } from './http.js';
import { getServerOrderBySessionId } from './store.js';

const EPHEMERAL_SESSION_KEY = globalThis.__TRUESHOPCALC_EPHEMERAL_SESSION_KEY__
  || (globalThis.__TRUESHOPCALC_EPHEMERAL_SESSION_KEY__ = crypto.randomBytes(32).toString('hex'));
export const PORTAL_COOKIE_NAME = 'tsc_portal_session';
export const ADMIN_COOKIE_NAME = 'tsc_admin_session';

function getSigningSecret() {
  const configured = process.env.SESSION_SECRET ? String(process.env.SESSION_SECRET).trim() : '';
  if (configured) return configured;
  const adminSecret = process.env.ADMIN_SECRET ? String(process.env.ADMIN_SECRET).trim() : '';
  const stripeSecret = process.env.STRIPE_SECRET_KEY ? String(process.env.STRIPE_SECRET_KEY).trim() : '';
  if (adminSecret || stripeSecret) {
    return crypto
      .createHash('sha256')
      .update(`trueshopcalc-session-v1:${adminSecret}:${stripeSecret}`)
      .digest('hex');
  }
  return EPHEMERAL_SESSION_KEY;
}

function getAdminSecret() {
  return process.env.ADMIN_SECRET ? String(process.env.ADMIN_SECRET).trim() : '';
}

export function isAdminSecretConfigured() {
  return getAdminSecret().length > 0;
}

export function hasStableSigningSecret() {
  return Boolean(
    (process.env.SESSION_SECRET && String(process.env.SESSION_SECRET).trim())
    || (process.env.ADMIN_SECRET && String(process.env.ADMIN_SECRET).trim())
    || (process.env.STRIPE_SECRET_KEY && String(process.env.STRIPE_SECRET_KEY).trim())
  );
}

export function isServerlessRuntime() {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordHash(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derivedHex = crypto.scryptSync(password, salt, 64).toString('hex');
  return safeEqual(derivedHex, expectedHex);
}

function signPayload(payloadObj) {
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) return null;
    return parsed;
  } catch (_err) {
    return null;
  }
}

function buildCookieAttributes(req, maxAgeSec = 1800) {
  const headers = req && req.headers ? req.headers : {};
  const proto = String(headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const host = String(headers['x-forwarded-host'] || headers.host || '').split(':')[0].toLowerCase();
  const isLocalHttp = proto === 'http' || (!proto && (host === 'localhost' || host === '127.0.0.1'));
  if (isLocalHttp) {
    return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
  }
  return `Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`;
}

export function issuePortalSessionCookie(res, email, ttlMs = 30 * 60 * 1000, req = null) {
  const token = signPayload({
    typ: 'portal',
    email: normalizeEmail(email),
    exp: Date.now() + ttlMs
  });
  appendSetCookie(res, `${PORTAL_COOKIE_NAME}=${encodeURIComponent(token)}; ${buildCookieAttributes(req, 1800)}`);
  return token;
}

export function issueAdminSessionCookie(res, ttlMs = 30 * 60 * 1000, req = null) {
  const token = signPayload({
    typ: 'admin',
    role: 'admin',
    exp: Date.now() + ttlMs
  });
  appendSetCookie(res, `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}; ${buildCookieAttributes(req, 1800)}`);
  return token;
}

export function resolveActor(req) {
  const headers = req && req.headers ? req.headers : {};
  const cookies = parseCookies(req);
  const authHeader = String(headers.authorization || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const xAdminToken = String(headers['x-admin-token'] || '').trim();
  const xPortalToken = String(headers['x-portal-token'] || '').trim();
  const adminCookie = cookies.get(ADMIN_COOKIE_NAME) || '';
  const portalCookie = cookies.get(PORTAL_COOKIE_NAME) || '';
  const adminSecret = getAdminSecret();

  let isAdmin = false;
  let authMethod = 'anonymous';
  let viaCookie = false;

  if (adminSecret && (safeEqual(bearerToken, adminSecret) || safeEqual(xAdminToken, adminSecret))) {
    isAdmin = true;
    authMethod = 'admin_token';
  } else if (bearerToken) {
    const verifiedBearer = verifySignedToken(bearerToken);
    if (verifiedBearer && verifiedBearer.typ === 'admin' && verifiedBearer.role === 'admin') {
      isAdmin = true;
      authMethod = 'admin_session_bearer';
    }
  }

  if (!isAdmin && xAdminToken) {
    const verifiedHeader = verifySignedToken(xAdminToken);
    if (verifiedHeader && verifiedHeader.typ === 'admin' && verifiedHeader.role === 'admin') {
      isAdmin = true;
      authMethod = 'admin_session_header';
    }
  }

  if (!isAdmin && adminCookie) {
    if (adminSecret && safeEqual(adminCookie, adminSecret)) {
      isAdmin = true;
      authMethod = 'admin_cookie';
      viaCookie = true;
    } else {
      const verifiedCookie = verifySignedToken(adminCookie);
      if (verifiedCookie && verifiedCookie.typ === 'admin' && verifiedCookie.role === 'admin') {
        isAdmin = true;
        authMethod = 'admin_session_cookie';
        viaCookie = true;
      }
    }
  }

  let buyerEmail = null;
  if (portalCookie) {
    const parsedPortal = verifySignedToken(portalCookie);
    if (parsedPortal && parsedPortal.typ === 'portal' && parsedPortal.email) {
      buyerEmail = normalizeEmail(parsedPortal.email);
      if (!isAdmin) {
        authMethod = 'portal_cookie';
        viaCookie = true;
      }
    }
  }
  if (!buyerEmail && xPortalToken) {
    const parsedHeader = verifySignedToken(xPortalToken);
    if (parsedHeader && parsedHeader.typ === 'portal' && parsedHeader.email) {
      buyerEmail = normalizeEmail(parsedHeader.email);
      if (!isAdmin) authMethod = 'portal_header';
    }
  }
  if (!buyerEmail && bearerToken) {
    const parsedBearer = verifySignedToken(bearerToken);
    if (parsedBearer && parsedBearer.typ === 'portal' && parsedBearer.email) {
      buyerEmail = normalizeEmail(parsedBearer.email);
      if (!isAdmin) authMethod = 'portal_bearer';
    }
  }
  if (!buyerEmail) {
    const query = getQueryParams(req);
    const sessionLookupId = String(headers['x-stripe-session-id'] || query.get('session_id') || '').trim();
    if (sessionLookupId) {
      const matchedOrder = getServerOrderBySessionId(sessionLookupId);
      if (matchedOrder && matchedOrder.buyer_email) {
        buyerEmail = normalizeEmail(matchedOrder.buyer_email);
        if (!isAdmin) authMethod = 'stripe_session_lookup';
      }
    }
  }

  return {
    isAdmin,
    buyerEmail,
    authMethod,
    viaCookie
  };
}

export function verifySameOriginMutation(req) {
  const headers = req && req.headers ? req.headers : {};
  if (headers['x-requested-with']) return true;
  const origin = String(headers.origin || '').trim();
  if (!origin) return true;
  const host = String(headers['x-forwarded-host'] || headers.host || '').split(',')[0].trim();
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch (_err) {
    return false;
  }
}
