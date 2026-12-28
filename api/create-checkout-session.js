import crypto from 'node:crypto';
import Stripe from 'stripe';
import { AUDIT_ITEM, FOUNDER_CREDIT_CENTS } from '../src/core/core-engine.js';
import { getCatalogItemBySku } from '../src/data/catalog-data.js';
import { isEligibleAuditOrder, saveServerOrder } from './_order-store.js';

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

function normalizeRoute(route) {
  const value = String(route || '/').trim();
  return ALLOWED_ROUTES.has(value) ? value : '/';
}

function resolveOrigin(req) {
  const configured = process.env.APP_URL ? String(process.env.APP_URL).trim() : '';
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
  const host = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost) ? rawHost : 'localhost:3000';
  const proto = String(req.headers['x-forwarded-proto'] || (host.startsWith('localhost') ? 'http' : 'https')).split(',')[0].trim();
  const safeProto = proto === 'http' || proto === 'https' ? proto : 'https';
  return `${safeProto}://${host}`;
}

function parseJsonBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') {
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch (_err) {
      return Promise.resolve(null);
    }
  }
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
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

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const body = await parseJsonBody(req);
  if (!body || typeof body !== 'object') {
    return sendJson(res, 400, { error: 'Invalid JSON payload' });
  }

  const skuInput = String(body.sku || '').trim();
  const item = getCatalogItemBySku(skuInput);
  if (!item) {
    return sendJson(res, 400, { error: 'Unknown SKU' });
  }

  const tradeRoute = normalizeRoute(body.tradeRoute);
  const shopName = String(body.shopName || '').trim().slice(0, 120);
  const contactEmail = String(body.contactEmail || '').trim().slice(0, 160);
  const auditOrderId = String(body.auditOrderId || '').trim().slice(0, 80);
  const applyAuditCredit = body.applyAuditCredit === true;
  const hasUploadedFile = body.hasUploadedFile === true;

  if (!shopName || !EMAIL_RE.test(contactEmail)) {
    return sendJson(res, 400, { error: 'Valid shopName and contactEmail are required' });
  }

  const isBuildSku = item.sku.startsWith('YR-BLD-');
  const isToolOrBuildSku = isBuildSku || item.sku.startsWith('YR-TOOL-');
  const baseChargeCents = item.depositCents;
  const eligiblePriorAuditCredit = isToolOrBuildSku && applyAuditCredit && isEligibleAuditOrder(auditOrderId);
  const eligibleFounderCredit = !eligiblePriorAuditCredit && isToolOrBuildSku && applyAuditCredit && !auditOrderId;
  const creditAppliedCents = eligiblePriorAuditCredit
    ? AUDIT_ITEM.amountCents
    : (eligibleFounderCredit ? FOUNDER_CREDIT_CENTS : 0);
  const dueTodayCents = Math.max(0, baseChargeCents - creditAppliedCents);
  const balanceDueCents = item.balanceCents;
  const orderId = `YR-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

  const secretKey = process.env.STRIPE_SECRET_KEY ? String(process.env.STRIPE_SECRET_KEY).trim() : '';
  if (!secretKey) {
    return sendJson(res, 503, {
      error: 'Stripe is not configured in this preview environment.',
      code: 'STRIPE_NOT_CONFIGURED',
      orderId,
      sku: item.sku,
      subtotalCents: item.amountCents,
      creditAppliedCents,
      dueTodayCents,
      balanceDueCents
    });
  }

  const origin = resolveOrigin(req);
  const stripe = new Stripe(secretKey);

  try {
    const sessionParams = {
      mode: 'payment',
      customer_email: contactEmail,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            unit_amount: dueTodayCents,
            product_data: {
              name: `${item.name} (${item.sku})`,
              description: item.billing === 'split_50_50'
                ? '50% Milestone 1 Deposit (Remaining 50% due at handoff)'
                : item.sku === AUDIT_ITEM.sku
                  ? 'One-time Sheet & Quote Audit ($99.00 credited toward any tool within 30 days)'
                  : 'One-time Trade Tool License'
            }
          },
          quantity: 1
        }
      ],
      metadata: {
        orderId,
        sku: item.sku,
        tradeRoute,
        shopName,
        contactEmail,
        subtotalCents: String(item.amountCents),
        creditAppliedCents: String(creditAppliedCents),
        dueTodayCents: String(dueTodayCents),
        balanceDueCents: String(balanceDueCents),
        auditOrderId: eligiblePriorAuditCredit ? auditOrderId : '',
        hasUploadedFile: String(hasUploadedFile)
      },
      success_url: `${origin}/portal?session_id={CHECKOUT_SESSION_ID}&sku=${encodeURIComponent(item.sku)}`,
      cancel_url: `${origin}${tradeRoute}?checkout=cancelled&sku=${encodeURIComponent(item.sku)}`
    };

    if (isBuildSku) {
      sessionParams.payment_intent_data = { setup_future_usage: 'off_session' };
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    saveServerOrder({
      orderId,
      sku: item.sku,
      tradeRoute,
      shopName,
      contactEmail,
      subtotalCents: item.amountCents,
      creditAppliedCents,
      dueTodayCents,
      balanceDueCents,
      stripeSessionId: session.id,
      state: 'pending_payment',
      timestamp: new Date().toISOString()
    });

    return sendJson(res, 200, {
      sessionId: session.id,
      url: session.url,
      orderId,
      sku: item.sku,
      dueTodayCents,
      balanceDueCents,
      creditAppliedCents
    });
  } catch (err) {
    return sendJson(res, 502, {
      error: err instanceof Error ? err.message : 'Failed to create Stripe Checkout Session'
    });
  }
}
