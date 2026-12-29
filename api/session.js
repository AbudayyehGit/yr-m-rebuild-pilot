import crypto from 'node:crypto';
import {
  getAdminClaimHash,
  setAdminClaimHash,
  upsertUserIdentity
} from './_lib/store.js';
import {
  appendSetCookie,
  isValidEmail,
  normalizeEmail,
  parseJsonBody,
  scrubFormulaString,
  sendError,
  sendOk
} from './_lib/http.js';
import {
  ADMIN_COOKIE_NAME,
  PORTAL_COOKIE_NAME,
  hasStableSigningSecret,
  isAdminSecretConfigured,
  isServerlessRuntime,
  issueAdminSessionCookie,
  issuePortalSessionCookie,
  resolveActor,
  safeEqual,
  verifySameOriginMutation
} from './_lib/auth.js';
import { getStripeClient, isStripeSandboxMode } from './_lib/stripe.js';

function clearCookie(res, name, req) {
  const headers = req && req.headers ? req.headers : {};
  const proto = String(headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const host = String(headers['x-forwarded-host'] || headers.host || '').split(':')[0].toLowerCase();
  const isLocalHttp = proto === 'http' || (!proto && (host === 'localhost' || host === '127.0.0.1'));
  const attrs = isLocalHttp
    ? 'Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
    : 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0';
  appendSetCookie(res, `${name}=; ${attrs}`);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPasswordHash(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derivedHex = crypto.scryptSync(password, salt, 64).toString('hex');
  return safeEqual(derivedHex, expectedHex);
}

function getServerlessSetupNotice() {
  if (!isServerlessRuntime()) return '';
  if (!hasStableSigningSecret()) {
    return 'Hosting environment secrets are missing. Add ADMIN_SECRET and STRIPE_SECRET_KEY in your Vercel Project Settings -> Environment Variables and redeploy.';
  }
  if (!isAdminSecretConfigured()) {
    return 'ADMIN_SECRET is not set in Vercel Environment Variables. Configure ADMIN_SECRET in Project Settings -> Environment Variables for consistent multi-function admin sign-in.';
  }
  return '';
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const actor = resolveActor(req);
    return sendOk(res, {
      isAdmin: actor.isAdmin,
      buyerEmail: actor.buyerEmail,
      authMethod: actor.authMethod,
      adminSecretConfigured: isAdminSecretConfigured(),
      adminClaimed: Boolean(getAdminClaimHash()),
      stripeConfigured: Boolean(getStripeClient()),
      stripeSandboxMode: isStripeSandboxMode(),
      stableSigningSecret: hasStableSigningSecret(),
      setupNotice: getServerlessSetupNotice()
    });
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  if (!verifySameOriginMutation(req)) {
    return sendError(res, 403, 'CSRF_REJECTED', 'Cross-origin mutation rejected');
  }

  const body = await parseJsonBody(req);
  if (!body || typeof body !== 'object') {
    return sendError(res, 400, 'INVALID_JSON', 'Invalid JSON payload');
  }

  const action = String(body.action || '').trim();

  if (action === 'portal_login') {
    const email = normalizeEmail(body.email || '');
    if (!isValidEmail(email)) {
      return sendError(res, 400, 'INVALID_EMAIL', 'Enter a valid account email address');
    }
    const trade = scrubFormulaString(body.trade || 'all', 40) || 'all';
    upsertUserIdentity({ email, trade });
    const portalToken = issuePortalSessionCookie(res, email, undefined, req);
    return sendOk(res, {
      buyerEmail: email,
      portalToken,
      isAdmin: resolveActor(req).isAdmin
    });
  }

  if (action === 'portal_logout') {
    clearCookie(res, PORTAL_COOKIE_NAME, req);
    return sendOk(res, { loggedOut: true });
  }

  if (action === 'admin_claim') {
    if (isServerlessRuntime() && !hasStableSigningSecret()) {
      return sendError(
        res,
        503,
        'ENV_SECRETS_MISSING',
        'Add ADMIN_SECRET and STRIPE_SECRET_KEY in Vercel Project Settings -> Environment Variables and redeploy before signing in to /admin.'
      );
    }
    if (isAdminSecretConfigured()) {
      return sendError(res, 409, 'ADMIN_SECRET_SET', 'ADMIN_SECRET is configured via environment; use Admin Sign-In instead.');
    }
    if (getAdminClaimHash()) {
      return sendError(res, 409, 'ADMIN_ALREADY_CLAIMED', 'Admin password is already set. Use Admin Sign-In.');
    }
    const password = String(body.password || '');
    if (password.length < 8 || password.length > 160) {
      return sendError(res, 400, 'WEAK_PASSWORD', 'Choose an admin password of at least 8 characters.');
    }
    const hashed = hashPassword(password);
    setAdminClaimHash(hashed);
    const adminToken = issueAdminSessionCookie(res, undefined, req);
    return sendOk(res, {
      isAdmin: true,
      adminClaimed: true,
      adminToken
    });
  }

  if (action === 'admin_login') {
    if (isServerlessRuntime() && !hasStableSigningSecret()) {
      return sendError(
        res,
        503,
        'ENV_SECRETS_MISSING',
        'Add ADMIN_SECRET and STRIPE_SECRET_KEY in Vercel Project Settings -> Environment Variables and redeploy before signing in to /admin.'
      );
    }
    const supplied = String(body.secret ?? body.password ?? '').trim();
    if (!supplied) {
      return sendError(res, 400, 'MISSING_CREDENTIALS', 'Enter the admin password or token.');
    }
    const configuredSecret = process.env.ADMIN_SECRET ? String(process.env.ADMIN_SECRET).trim() : '';
    const claimedHash = getAdminClaimHash();

    let authorized = false;
    if (configuredSecret) {
      authorized = safeEqual(supplied, configuredSecret);
    } else if (claimedHash) {
      authorized = verifyPasswordHash(supplied, claimedHash);
    } else {
      return sendError(res, 409, 'ADMIN_SETUP_REQUIRED', 'No admin password is set yet. Complete first-run admin setup.');
    }

    if (!authorized) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', 'Invalid admin password or token.');
    }

    const adminToken = issueAdminSessionCookie(res, undefined, req);
    return sendOk(res, {
      isAdmin: true,
      adminToken
    });
  }

  if (action === 'admin_logout') {
    clearCookie(res, ADMIN_COOKIE_NAME, req);
    return sendOk(res, { loggedOut: true });
  }

  return sendError(res, 400, 'UNKNOWN_ACTION', 'Unsupported session action');
}
