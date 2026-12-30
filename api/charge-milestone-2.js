import { resolveActor, verifySameOriginMutation } from './_lib/auth.js';
import { parseJsonBody, resolveOrigin, sendError, sendOk } from './_lib/http.js';
import { getStripeClient } from './_lib/stripe.js';
import { getServerOrder, sanitizeOrderForActor, saveServerOrder } from './_lib/store.js';

function isAuthOrDeclineError(err) {
  if (!err) return false;
  const code = String(err.code || '').toLowerCase();
  const declineCode = String(err.decline_code || '').toLowerCase();
  return code === 'authentication_required'
    || code === 'card_declined'
    || declineCode === 'authentication_required'
    || err.type === 'StripeCardError';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const actor = resolveActor(req);
  if (!actor.isAdmin) {
    return sendError(res, 401, 'UNAUTHORIZED', 'Admin authorization required');
  }
  if (actor.viaCookie && !verifySameOriginMutation(req)) {
    return sendError(res, 403, 'CSRF_REJECTED', 'Cross-origin cookie mutation rejected');
  }

  const body = await parseJsonBody(req);
  if (!body || typeof body !== 'object') {
    return sendError(res, 400, 'INVALID_JSON', 'Invalid JSON payload');
  }

  const orderId = String(body.orderId || '').trim();
  if (!orderId) {
    return sendError(res, 400, 'MISSING_ORDER_ID', 'orderId is required');
  }

  const order = getServerOrder(orderId);
  if (!order) {
    return sendError(res, 404, 'ORDER_NOT_FOUND', 'Order not found');
  }
  if (!String(order.sku || '').startsWith('TSC-BLD-')) {
    return sendError(res, 400, 'NOT_A_BUILD_ORDER', 'Milestone 2 capture applies only to build SKUs');
  }
  if (order.milestone_1_status !== 'PAID') {
    return sendError(res, 409, 'MILESTONE_1_UNPAID', 'Milestone 1 must be paid before capturing Milestone 2');
  }
  if (order.status !== 'READY_FOR_HANDOFF') {
    return sendError(res, 409, 'NOT_READY_FOR_HANDOFF', 'Order must be in READY_FOR_HANDOFF status');
  }
  if (!Number.isSafeInteger(order.balance_due_cents) || order.balance_due_cents <= 0) {
    return sendError(res, 409, 'ZERO_BALANCE_DUE', 'Order has no remaining balance due');
  }
  if (!order.stripe_customer_id || !order.payment_method_id) {
    return sendError(res, 409, 'MISSING_PAYMENT_METHOD', 'Order lacks a saved Stripe customer or reusable payment method');
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return sendError(res, 503, 'STRIPE_NOT_CONFIGURED', 'Stripe is not configured in this environment');
  }

  const idempotencyKey = `m2_${order.orderId}_${order.balance_due_cents}`;
  try {
    const intent = await stripe.paymentIntents.create({
      amount: order.balance_due_cents,
      currency: 'usd',
      customer: order.stripe_customer_id,
      payment_method: order.payment_method_id,
      off_session: true,
      confirm: true,
      metadata: {
        order_id: order.orderId,
        sku: order.sku,
        milestone: '2',
        buyer_email: order.buyer_email
      }
    }, { idempotencyKey });

    if (intent.status === 'succeeded') {
      const updated = saveServerOrder({
        ...order,
        amount_paid_cents: order.subtotal_cents,
        balance_due_cents: 0,
        balanceDueCents: 0,
        milestone_2_status: 'PAID',
        milestone_2_payment_intent_id: intent.id,
        status: 'HANDED_OFF',
        state: 'HANDED_OFF'
      });
      return sendOk(res, {
        status: 'succeeded',
        order: sanitizeOrderForActor(updated, actor)
      }, 200, { status: 'succeeded' });
    }

    const origin = resolveOrigin(req);
    const fallbackSession = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer: order.stripe_customer_id,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            unit_amount: order.balance_due_cents,
            product_data: {
              name: `Milestone 2 Final Balance (${order.sku})`,
              tax_code: 'txcd_10103001',
              description: `Final 50% handoff balance for Order ${order.orderId}`
            }
          },
          quantity: 1
        }
      ],
      metadata: {
        order_id: order.orderId,
        sku: order.sku,
        milestone: '2',
        buyer_email: order.buyer_email
      },
      success_url: `${origin}/portal?session_id={CHECKOUT_SESSION_ID}&checkout=success`,
      cancel_url: `${origin}/portal?checkout=cancelled`
    });
    const updated = saveServerOrder({
      ...order,
      milestone_2_status: 'ACTION_REQUIRED',
      milestone_2_payment_intent_id: intent.id,
      milestone_2_payment_url: fallbackSession.url || ''
    });
    return sendOk(res, {
      status: 'action_required',
      paymentUrl: fallbackSession.url,
      order: sanitizeOrderForActor(updated, actor)
    }, 200, { status: 'action_required', paymentUrl: fallbackSession.url });
  } catch (err) {
    if (isAuthOrDeclineError(err)) {
      const origin = resolveOrigin(req);
      const fallbackSession = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer: order.stripe_customer_id,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              unit_amount: order.balance_due_cents,
              product_data: {
                name: `Milestone 2 Final Balance (${order.sku})`,
                tax_code: 'txcd_10103001',
                description: `Final 50% handoff balance for Order ${order.orderId}`
              }
            },
            quantity: 1
          }
        ],
        metadata: {
          order_id: order.orderId,
          sku: order.sku,
          milestone: '2',
          buyer_email: order.buyer_email
        },
        success_url: `${origin}/portal?session_id={CHECKOUT_SESSION_ID}&checkout=success`,
        cancel_url: `${origin}/portal?checkout=cancelled`
      });
      const updated = saveServerOrder({
        ...order,
        milestone_2_status: 'ACTION_REQUIRED',
        milestone_2_payment_url: fallbackSession.url || ''
      });
      return sendOk(res, {
        status: 'action_required',
        paymentUrl: fallbackSession.url,
        order: sanitizeOrderForActor(updated, actor)
      }, 200, { status: 'action_required', paymentUrl: fallbackSession.url });
    }
    return sendError(res, 502, 'MILESTONE_2_FAILED', err instanceof Error ? err.message : 'Off-session capture failed');
  }
}
