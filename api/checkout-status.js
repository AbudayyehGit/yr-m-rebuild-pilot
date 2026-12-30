import { AUDIT_ITEM } from '../src/core/core-engine.js';
import { getCatalogItemBySku } from '../src/data/catalog-data.js';
import { resolveActor } from './_lib/auth.js';
import { getQueryParams, normalizeEmail, sendError, sendOk } from './_lib/http.js';
import { getStripeClient } from './_lib/stripe.js';
import {
  computeAuditSlaDueAt,
  getServerOrder,
  getServerOrderBySessionId,
  markAuditOrderRedeemed,
  sanitizeOrderForActor,
  saveServerOrder,
  upsertUserIdentity
} from './_lib/store.js';

export async function syncOrderFromStripeSession(sessionOrId, existingOrder) {
  let session = null;
  if (sessionOrId && typeof sessionOrId === 'object' && sessionOrId.id) {
    session = sessionOrId;
  } else {
    const sessionId = String(sessionOrId || '').trim();
    if (!sessionId.startsWith('cs_')) return existingOrder;
    const stripe = getStripeClient();
    if (!stripe) return existingOrder;
    if (
      existingOrder
      && existingOrder.milestone_1_status === 'PAID'
      && (existingOrder.milestone_2_status === 'PAID' || existingOrder.milestone_2_status === 'NONE')
    ) {
      return existingOrder;
    }
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['payment_intent']
      });
    } catch (_err) {
      return existingOrder;
    }
  }

  if (!session || session.payment_status !== 'paid') {
    return existingOrder;
  }

  const meta = session.metadata || {};
  const isMilestone2 = meta.milestone === '2';
  const orderId = String(meta.order_id || (existingOrder && existingOrder.orderId) || session.id);
  const target = existingOrder || getServerOrder(orderId);
  const piObj = session.payment_intent && typeof session.payment_intent === 'object' ? session.payment_intent : null;
  const piId = piObj ? String(piObj.id || '') : String(session.payment_intent || '');
  const paymentMethodId = piObj && typeof piObj.payment_method === 'string'
    ? piObj.payment_method
    : (piObj && piObj.payment_method && piObj.payment_method.id ? String(piObj.payment_method.id) : (target && target.payment_method_id) || '');
  const customerId = String(session.customer || (piObj && piObj.customer) || (target && target.stripe_customer_id) || '');

  if (isMilestone2 && target) {
    return saveServerOrder({
      ...target,
      stripe_customer_id: customerId,
      payment_method_id: paymentMethodId,
      milestone_2_payment_intent_id: piId || target.milestone_2_payment_intent_id,
      milestone_2_status: 'PAID',
      amount_paid_cents: target.subtotal_cents,
      balance_due_cents: 0,
      balanceDueCents: 0,
      status: 'HANDED_OFF',
      state: 'HANDED_OFF'
    });
  }

  const sku = String(meta.sku || (target && target.sku) || '');
  const item = getCatalogItemBySku(sku);
  if (!item) return target;

  const buyerEmail = normalizeEmail(meta.buyer_email || session.customer_email || (target && target.buyer_email) || '');
  const shopName = String(meta.shop_name || (target && target.shopName) || '');
  const trade = String(meta.trade || (target && target.trade) || 'Multi-Trade');
  const expectedM1 = Number(meta.milestone_1_cents ?? item.depositCents);
  const creditAppliedCents = Number(meta.credit_applied_cents || 0);
  const milestone2Cents = Number(meta.milestone_2_cents ?? item.balanceCents);
  const isBuildSku = sku.startsWith('TSC-BLD-');
  const amountMatches = Number.isSafeInteger(expectedM1) && session.amount_total === expectedM1;
  const hasUpload = meta.has_optional_upload === 'true' || Boolean(target && target.has_optional_upload);

  let nextStatus = 'RECONCILIATION_REVIEW';
  let slaDueAt = target ? target.sla_due_at : null;
  if (amountMatches) {
    if (sku === AUDIT_ITEM.sku) {
      nextStatus = hasUpload ? 'AUDIT_IN_PROGRESS' : 'AWAITING_SHEET';
      slaDueAt = hasUpload ? (slaDueAt || computeAuditSlaDueAt()) : null;
    } else if (isBuildSku) {
      nextStatus = hasUpload ? 'IN_BUILD' : 'AWAITING_SHEET';
    } else {
      nextStatus = 'paid';
    }
    if (creditAppliedCents > 0 && meta.audit_order_id) {
      markAuditOrderRedeemed(meta.audit_order_id);
    }
  }

  if (buyerEmail) {
    upsertUserIdentity({ email: buyerEmail, shopName, trade, stripeCustomerId: customerId });
  }

  return saveServerOrder({
    ...(target || {}),
    orderId,
    sku,
    order_tier: String(meta.order_tier || (target && target.order_tier) || ''),
    trade,
    tradeRoute: String(meta.trade_route || (target && target.tradeRoute) || '/'),
    shopName,
    buyer_email: buyerEmail,
    contactEmail: buyerEmail,
    subtotal_cents: item.amountCents,
    subtotalCents: item.amountCents,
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
    stripe_customer_id: customerId,
    stripe_payment_intent_id: piId,
    payment_method_id: paymentMethodId,
    creditRedeemed: Boolean(amountMatches && creditAppliedCents > 0 && meta.audit_order_id),
    credit_status: sku === AUDIT_ITEM.sku ? 'ACTIVE' : (creditAppliedCents > 0 ? 'APPLIED' : 'NONE'),
    sla_due_at: slaDueAt,
    status: nextStatus,
    state: nextStatus,
    timestamp: (target && target.timestamp) || new Date().toISOString()
  });
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const query = getQueryParams(req);
  const sessionId = String(query.get('session_id') || '').trim();
  if (!sessionId) {
    return sendError(res, 400, 'MISSING_SESSION_ID', 'Query parameter session_id is required');
  }

  let order = getServerOrderBySessionId(sessionId);
  order = await syncOrderFromStripeSession(sessionId, order);
  if (!order) {
    return sendError(res, 404, 'ORDER_NOT_FOUND', 'Order not found for session_id');
  }

  const actor = resolveActor(req);
  const sanitized = sanitizeOrderForActor(order, actor);
  return sendOk(res, { order: sanitized });
}
