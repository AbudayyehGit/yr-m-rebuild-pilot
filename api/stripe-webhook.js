import { AUDIT_ITEM } from '../src/core/core-engine.js';
import { getCatalogItemBySku } from '../src/data/catalog-data.js';
import { normalizeEmail, readRawBody, sendError, sendOk } from './_lib/http.js';
import { getStripeClient, getStripeWebhookSecret } from './_lib/stripe.js';
import {
  computeAuditSlaDueAt,
  getServerOrder,
  getServerOrderByPaymentIntentId,
  getServerOrderBySessionId,
  hasProcessedWebhook,
  markAuditOrderRedeemed,
  markWebhookProcessed,
  saveServerOrder,
  upsertUserIdentity
} from './_lib/store.js';

export const config = {
  api: {
    bodyParser: false
  }
};

function handleCheckoutSessionCompleted(session) {
  const meta = session.metadata || {};
  const isMilestone2 = meta.milestone === '2';
  const orderId = String(meta.order_id || session.id);
  const existing = getServerOrder(orderId) || getServerOrderBySessionId(session.id);

  if (isMilestone2) {
    const target = existing || getServerOrderByPaymentIntentId(String(session.payment_intent || ''));
    if (target) {
      saveServerOrder({
        ...target,
        amount_paid_cents: target.subtotal_cents,
        balance_due_cents: 0,
        balanceDueCents: 0,
        milestone_2_status: 'PAID',
        milestone_2_payment_intent_id: String(session.payment_intent || target.milestone_2_payment_intent_id || ''),
        status: 'HANDED_OFF',
        state: 'HANDED_OFF'
      });
    }
    return { orderId: target ? target.orderId : orderId, status: 'HANDED_OFF' };
  }

  const sku = String(meta.sku || (existing && existing.sku) || '');
  const item = getCatalogItemBySku(sku);
  const buyerEmail = normalizeEmail(meta.buyer_email || session.customer_email || (existing && existing.buyer_email) || '');
  const shopName = String(meta.shop_name || (existing && existing.shopName) || '');
  const trade = String(meta.trade || (existing && existing.trade) || 'Multi-Trade');
  const expectedM1 = Number(meta.milestone_1_cents ?? (item ? item.depositCents : session.amount_total));
  const creditAppliedCents = Number(meta.credit_applied_cents || 0);
  const milestone2Cents = Number(meta.milestone_2_cents ?? (item ? item.balanceCents : 0));
  const subtotalCents = item ? item.amountCents : Number(session.amount_total || 0) + creditAppliedCents + milestone2Cents;
  const amountMatches = Boolean(item)
    && Number.isSafeInteger(expectedM1)
    && session.amount_total === expectedM1;
  const hasUpload = meta.has_optional_upload === 'true' || Boolean(existing && existing.has_optional_upload);
  const isBuildSku = sku.startsWith('TSC-BLD-');

  let nextStatus = 'RECONCILIATION_REVIEW';
  let slaDueAt = null;
  if (amountMatches) {
    if (sku === AUDIT_ITEM.sku) {
      nextStatus = hasUpload ? 'AUDIT_IN_PROGRESS' : 'AWAITING_SHEET';
      slaDueAt = hasUpload ? computeAuditSlaDueAt() : null;
    } else if (isBuildSku) {
      nextStatus = hasUpload ? 'IN_BUILD' : 'AWAITING_SHEET';
    } else {
      nextStatus = 'paid';
    }
    if (creditAppliedCents > 0 && meta.audit_order_id) {
      markAuditOrderRedeemed(meta.audit_order_id);
    }
  }

  upsertUserIdentity({
    email: buyerEmail,
    shopName,
    trade,
    stripeCustomerId: String(session.customer || '')
  });

  saveServerOrder({
    orderId,
    sku,
    order_tier: String(meta.order_tier || (existing && existing.order_tier) || ''),
    trade,
    tradeRoute: String(meta.trade_route || (existing && existing.tradeRoute) || '/'),
    shopName,
    buyer_email: buyerEmail,
    contactEmail: buyerEmail,
    subtotal_cents: subtotalCents,
    subtotalCents,
    credit_applied_cents: Number.isSafeInteger(creditAppliedCents) ? creditAppliedCents : 0,
    creditAppliedCents: Number.isSafeInteger(creditAppliedCents) ? creditAppliedCents : 0,
    milestone_1_cents: Number.isSafeInteger(expectedM1) ? expectedM1 : Number(session.amount_total || 0),
    dueTodayCents: Number.isSafeInteger(expectedM1) ? expectedM1 : Number(session.amount_total || 0),
    amount_paid_cents: Number(session.amount_total || 0),
    balance_due_cents: Number.isSafeInteger(milestone2Cents) ? milestone2Cents : 0,
    balanceDueCents: Number.isSafeInteger(milestone2Cents) ? milestone2Cents : 0,
    milestone_1_status: amountMatches ? 'PAID' : 'REVIEW',
    milestone_2_status: isBuildSku ? 'UNPAID' : 'NONE',
    stripe_session_id: String(session.id || ''),
    stripe_customer_id: String(session.customer || ''),
    stripe_payment_intent_id: String(session.payment_intent || ''),
    creditRedeemed: Boolean(amountMatches && creditAppliedCents > 0 && meta.audit_order_id),
    credit_status: sku === AUDIT_ITEM.sku ? 'ACTIVE' : (creditAppliedCents > 0 ? 'APPLIED' : 'NONE'),
    sla_due_at: slaDueAt,
    status: nextStatus,
    state: nextStatus,
    timestamp: (existing && existing.timestamp) || new Date().toISOString()
  });

  return { orderId, status: nextStatus };
}

function handlePaymentIntentSucceeded(intent) {
  const meta = intent.metadata || {};
  const isMilestone2 = meta.milestone === '2';
  const target = getServerOrder(String(meta.order_id || ''))
    || getServerOrderByPaymentIntentId(String(intent.id || ''));
  if (!target) {
    return { orderId: meta.order_id || null, status: 'IGNORED_UNKNOWN_ORDER' };
  }

  const paymentMethodId = typeof intent.payment_method === 'string'
    ? intent.payment_method
    : (intent.payment_method && intent.payment_method.id ? intent.payment_method.id : target.payment_method_id);

  if (isMilestone2) {
    saveServerOrder({
      ...target,
      stripe_customer_id: String(intent.customer || target.stripe_customer_id || ''),
      payment_method_id: String(paymentMethodId || ''),
      milestone_2_payment_intent_id: String(intent.id || ''),
      milestone_2_status: 'PAID',
      amount_paid_cents: target.subtotal_cents,
      balance_due_cents: 0,
      balanceDueCents: 0,
      status: 'HANDED_OFF',
      state: 'HANDED_OFF'
    });
    return { orderId: target.orderId, status: 'HANDED_OFF' };
  }

  saveServerOrder({
    ...target,
    stripe_customer_id: String(intent.customer || target.stripe_customer_id || ''),
    stripe_payment_intent_id: String(intent.id || target.stripe_payment_intent_id || ''),
    payment_method_id: String(paymentMethodId || ''),
    milestone_1_status: 'PAID'
  });
  return { orderId: target.orderId, status: target.status };
}

function handlePaymentIntentFailed(intent) {
  const meta = intent.metadata || {};
  const target = getServerOrder(String(meta.order_id || ''))
    || getServerOrderByPaymentIntentId(String(intent.id || ''));
  if (!target) return { orderId: meta.order_id || null, status: 'IGNORED_UNKNOWN_ORDER' };
  if (meta.milestone === '2') {
    saveServerOrder({
      ...target,
      milestone_2_status: 'ACTION_REQUIRED',
      milestone_2_payment_intent_id: String(intent.id || target.milestone_2_payment_intent_id || '')
    });
    return { orderId: target.orderId, status: 'ACTION_REQUIRED' };
  }
  saveServerOrder({
    ...target,
    milestone_1_status: 'FAILED',
    status: 'failed',
    state: 'failed'
  });
  return { orderId: target.orderId, status: 'failed' };
}

function handleInvoicePaid(invoice) {
  const meta = invoice.metadata || (invoice.subscription_details && invoice.subscription_details.metadata) || {};
  const target = getServerOrder(String(meta.order_id || ''))
    || getServerOrderByPaymentIntentId(String(invoice.payment_intent || ''));
  if (!target) return { orderId: meta.order_id || null, status: 'IGNORED_UNKNOWN_ORDER' };
  if (meta.milestone === '2' || target.milestone_2_status === 'ACTION_REQUIRED') {
    saveServerOrder({
      ...target,
      milestone_2_status: 'PAID',
      amount_paid_cents: target.subtotal_cents,
      balance_due_cents: 0,
      balanceDueCents: 0,
      status: 'HANDED_OFF',
      state: 'HANDED_OFF'
    });
    return { orderId: target.orderId, status: 'HANDED_OFF' };
  }
  return { orderId: target.orderId, status: target.status };
}

function handleChargeRefunded(charge) {
  const target = getServerOrderByPaymentIntentId(String(charge.payment_intent || ''));
  if (!target) return { orderId: null, status: 'IGNORED_UNKNOWN_ORDER' };
  saveServerOrder({
    ...target,
    status: 'REFUNDED',
    state: 'REFUNDED',
    credit_status: target.sku === AUDIT_ITEM.sku ? 'VOID' : target.credit_status
  });
  return { orderId: target.orderId, status: 'REFUNDED' };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const stripe = getStripeClient();
  const webhookSecret = getStripeWebhookSecret();
  if (!stripe || !webhookSecret) {
    return sendError(res, 503, 'WEBHOOK_NOT_CONFIGURED', 'Stripe webhook is not configured');
  }

  const sig = req.headers['stripe-signature'];
  if (!sig || typeof sig !== 'string') {
    return sendError(res, 400, 'MISSING_SIGNATURE', 'Missing stripe-signature header');
  }

  const rawBody = await readRawBody(req);
  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    return sendError(res, 400, 'INVALID_SIGNATURE', err instanceof Error ? err.message : 'Invalid webhook signature');
  }

  const obj = event.data && event.data.object ? event.data.object : {};
  const sessionKey = event.type === 'checkout.session.completed' ? String(obj.id || '') : '';
  if (hasProcessedWebhook(event.id, sessionKey)) {
    return sendOk(res, { received: true, duplicate: true });
  }

  let outcome = { ignored: true };
  switch (event.type) {
    case 'checkout.session.completed':
      outcome = handleCheckoutSessionCompleted(obj);
      break;
    case 'payment_intent.succeeded':
      outcome = handlePaymentIntentSucceeded(obj);
      break;
    case 'payment_intent.payment_failed':
      outcome = handlePaymentIntentFailed(obj);
      break;
    case 'invoice.paid':
      outcome = handleInvoicePaid(obj);
      break;
    case 'charge.refunded':
      outcome = handleChargeRefunded(obj);
      break;
    default:
      return sendOk(res, { received: true, ignored: true });
  }

  markWebhookProcessed(event.id, sessionKey);
  return sendOk(res, { received: true, eventType: event.type, ...outcome });
}
