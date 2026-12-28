import Stripe from 'stripe';
import { AUDIT_ITEM } from '../src/core/core-engine.js';
import { getCatalogItemBySku } from '../src/data/catalog-data.js';
import {
  hasProcessedWebhook,
  markAuditOrderRedeemed,
  markWebhookProcessed,
  saveServerOrder
} from './_order-store.js';

export const config = {
  api: {
    bodyParser: false
  }
};

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readRawBody(req) {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  if (typeof req.rawBody === 'string') return Buffer.from(req.rawBody, 'utf8');
  if (Buffer.isBuffer(req.body)) return req.body;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY ? String(process.env.STRIPE_SECRET_KEY).trim() : '';
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ? String(process.env.STRIPE_WEBHOOK_SECRET).trim() : '';
  if (!secretKey || !webhookSecret) {
    return sendJson(res, 503, { error: 'Stripe webhook is not configured' });
  }

  const sig = req.headers['stripe-signature'];
  if (!sig || typeof sig !== 'string') {
    return sendJson(res, 400, { error: 'Missing stripe-signature header' });
  }

  const rawBody = await readRawBody(req);
  const stripe = new Stripe(secretKey);

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    return sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Invalid webhook signature'
    });
  }

  if (event.type !== 'checkout.session.completed') {
    return sendJson(res, 200, { received: true, ignored: true });
  }

  const session = event.data && event.data.object ? event.data.object : {};
  const meta = session.metadata || {};
  if (hasProcessedWebhook(event.id, session.id)) {
    return sendJson(res, 200, { received: true, duplicate: true });
  }

  const item = getCatalogItemBySku(meta.sku);
  const expectedDueTodayCents = Number(meta.dueTodayCents);
  const subtotalCents = Number(meta.subtotalCents);
  const creditAppliedCents = Number(meta.creditAppliedCents);
  const balanceDueCents = Number(meta.balanceDueCents);
  const amountMatches = Boolean(item)
    && Number.isSafeInteger(expectedDueTodayCents)
    && session.amount_total === expectedDueTodayCents;

  const hasUploadedFile = meta.hasUploadedFile === 'true';
  let nextState = 'RECONCILIATION_REVIEW';
  if (amountMatches) {
    nextState = meta.sku === AUDIT_ITEM.sku && !hasUploadedFile
      ? 'AWAITING_SHEET'
      : 'paid';
    if (meta.auditOrderId) {
      markAuditOrderRedeemed(meta.auditOrderId);
    }
  }

  const orderRecord = saveServerOrder({
    orderId: String(meta.orderId || session.id),
    sku: String(meta.sku || ''),
    tradeRoute: String(meta.tradeRoute || '/'),
    shopName: String(meta.shopName || ''),
    contactEmail: String(meta.contactEmail || session.customer_email || ''),
    subtotalCents: Number.isSafeInteger(subtotalCents) ? subtotalCents : 0,
    creditAppliedCents: Number.isSafeInteger(creditAppliedCents) ? creditAppliedCents : 0,
    dueTodayCents: Number.isSafeInteger(expectedDueTodayCents) ? expectedDueTodayCents : Number(session.amount_total || 0),
    balanceDueCents: Number.isSafeInteger(balanceDueCents) ? balanceDueCents : 0,
    stripeSessionId: String(session.id || ''),
    creditRedeemed: Boolean(amountMatches && meta.auditOrderId),
    state: nextState,
    timestamp: new Date().toISOString()
  });

  markWebhookProcessed(event.id, session.id);

  return sendJson(res, 200, {
    received: true,
    orderId: orderRecord.orderId,
    state: orderRecord.state
  });
}
