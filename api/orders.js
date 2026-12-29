import { AUDIT_ITEM, BUILD_OFFERS } from '../src/core/core-engine.js';
import { resolveActor, verifySameOriginMutation } from './_lib/auth.js';
import {
  getQueryParams,
  parseJsonBody,
  scrubFormulaString,
  sendError,
  sendOk
} from './_lib/http.js';
import {
  computeAuditSlaDueAt,
  computeCreditExpiryAt,
  deleteDemoOrders,
  extendAuditCreditWindow,
  findEligibleAuditOrderForEmail,
  getServerOrder,
  listAllOrders,
  listOrdersByEmail,
  sanitizeOrderForActor,
  saveServerOrder,
  updateOrderIntake
} from './_lib/store.js';

const ACTIVE_BUILD_STATES = new Set([
  'pending_payment',
  'paid',
  'AWAITING_SHEET',
  'IN_BUILD',
  'READY_FOR_HANDOFF'
]);

const PAID_LIKE_STATES = new Set([
  'paid',
  'AWAITING_SHEET',
  'AUDIT_IN_PROGRESS',
  'IN_BUILD',
  'READY_FOR_HANDOFF',
  'HANDED_OFF',
  'DELIVERED',
  'COMPLETED'
]);

export default async function handler(req, res) {
  const actor = resolveActor(req);

  if (req.method === 'GET') {
    if (!actor.isAdmin && !actor.buyerEmail) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Sign in to view orders');
    }
    const query = getQueryParams(req);
    const scope = String(query.get('scope') || '').trim();

    if (scope === 'all') {
      if (!actor.isAdmin) {
        return sendError(res, 403, 'FORBIDDEN', 'Admin authorization required');
      }
      const all = listAllOrders();
      const sanitized = all.map((order) => sanitizeOrderForActor(order, actor));
      const buildSlotLocked = all.some(
        (o) => String(o.sku || '').startsWith('YR-BLD-') && ACTIVE_BUILD_STATES.has(o.status || o.state)
      );
      const paidCount = all.filter((o) => PAID_LIKE_STATES.has(o.status || o.state)).length;
      const reviewCount = all.filter((o) => (o.status || o.state) === 'RECONCILIATION_REVIEW').length;
      return sendOk(res, {
        orders: sanitized,
        buildSlotLocked,
        counts: {
          total: all.length,
          paid: paidCount,
          review: reviewCount
        }
      });
    }

    if (!actor.buyerEmail) {
      return sendOk(res, { orders: [], eligibleAudit: null, buildSlotLocked: false });
    }
    const mine = listOrdersByEmail(actor.buyerEmail);
    const eligibleAudit = findEligibleAuditOrderForEmail(actor.buyerEmail);
    const buildSlotLocked = mine.some(
      (o) => String(o.sku || '').startsWith('YR-BLD-') && ACTIVE_BUILD_STATES.has(o.status || o.state)
    );
    return sendOk(res, {
      orders: mine.map((order) => sanitizeOrderForActor(order, actor)),
      buildSlotLocked,
      eligibleAudit: eligibleAudit
        ? {
            orderId: eligibleAudit.orderId,
            creditCents: AUDIT_ITEM.amountCents,
            creditExpiresAt: computeCreditExpiryAt(eligibleAudit)
          }
        : null
    });
  }

  if (req.method !== 'POST') {
    return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  if (!actor.isAdmin && !actor.buyerEmail) {
    return sendError(res, 401, 'UNAUTHORIZED', 'Authentication required');
  }
  if (actor.viaCookie && !verifySameOriginMutation(req)) {
    return sendError(res, 403, 'CSRF_REJECTED', 'Cross-origin cookie mutation rejected');
  }

  const body = await parseJsonBody(req);
  if (!body || typeof body !== 'object') {
    return sendError(res, 400, 'INVALID_JSON', 'Invalid JSON payload');
  }

  const action = String(body.action || '').trim();

  if (action === 'seed_demo_orders' || action === 'clear_demo_orders') {
    if (!actor.isAdmin) {
      return sendError(res, 403, 'FORBIDDEN', 'Admin authorization required');
    }
    if (action === 'clear_demo_orders') {
      const removed = deleteDemoOrders();
      return sendOk(res, { removed });
    }
    const buildOffer = BUILD_OFFERS[0];
    const creditCents = AUDIT_ITEM.amountCents;
    const depositAfterCredit = Math.max(0, buildOffer.depositCents - creditCents);
    const nowIso = new Date().toISOString();
    const auditDemo = saveServerOrder({
      orderId: 'DEMO-AUD-001',
      sku: AUDIT_ITEM.sku,
      order_tier: 'audit',
      trade: 'HVAC',
      tradeRoute: '/hvac',
      shopName: 'Valley Air Demo (Sample)',
      buyer_email: 'demo-hvac@valleyair.example',
      attachmentName: 'sample-hvac-rate-sheet.csv',
      subtotal_cents: AUDIT_ITEM.amountCents,
      credit_applied_cents: 0,
      milestone_1_cents: AUDIT_ITEM.amountCents,
      amount_paid_cents: AUDIT_ITEM.amountCents,
      balance_due_cents: 0,
      milestone_1_status: 'PAID',
      milestone_2_status: 'NONE',
      credit_status: 'ACTIVE',
      sla_due_at: computeAuditSlaDueAt(),
      status: 'AUDIT_IN_PROGRESS',
      state: 'AUDIT_IN_PROGRESS',
      is_demo: true,
      timestamp: nowIso
    });
    const activeBuildDemo = saveServerOrder({
      orderId: 'DEMO-BLD-001',
      sku: buildOffer.sku,
      order_tier: 'build',
      trade: 'Electrical',
      tradeRoute: '/electrical',
      shopName: 'Apex Panel Demo (Sample)',
      buyer_email: 'demo-electrical@apexpanel.example',
      attachmentName: 'sample-electrical-sheet.xlsx',
      subtotal_cents: buildOffer.amountCents,
      credit_applied_cents: creditCents,
      milestone_1_cents: depositAfterCredit,
      amount_paid_cents: depositAfterCredit,
      balance_due_cents: buildOffer.balanceCents,
      milestone_1_status: 'PAID',
      milestone_2_status: 'UNPAID',
      credit_status: 'APPLIED',
      status: 'IN_BUILD',
      state: 'IN_BUILD',
      is_demo: true,
      timestamp: nowIso
    });
    const handedOffDemo = saveServerOrder({
      orderId: 'DEMO-BLD-002',
      sku: buildOffer.sku,
      order_tier: 'build',
      trade: 'Plumbing',
      tradeRoute: '/plumbing',
      shopName: 'Pacific Pipe Demo (Sample)',
      buyer_email: 'demo-plumbing@pacificpipe.example',
      attachmentName: 'sample-plumbing-repipe.csv',
      subtotal_cents: buildOffer.amountCents,
      credit_applied_cents: 0,
      milestone_1_cents: buildOffer.depositCents,
      amount_paid_cents: buildOffer.amountCents,
      balance_due_cents: 0,
      milestone_1_status: 'PAID',
      milestone_2_status: 'PAID',
      credit_status: 'NONE',
      status: 'HANDED_OFF',
      state: 'HANDED_OFF',
      is_demo: true,
      timestamp: nowIso
    });
    return sendOk(res, {
      seeded: [
        sanitizeOrderForActor(auditDemo, actor),
        sanitizeOrderForActor(activeBuildDemo, actor),
        sanitizeOrderForActor(handedOffDemo, actor)
      ]
    });
  }

  const orderId = String(body.orderId || '').trim();
  if (!orderId) {
    return sendError(res, 400, 'MISSING_ORDER_ID', 'orderId is required');
  }

  const order = getServerOrder(orderId);
  if (!order) {
    return sendError(res, 404, 'ORDER_NOT_FOUND', 'Order not found');
  }

  if (action === 'save_intake') {
    const ownerMatch = Boolean(actor.buyerEmail && order.buyer_email && actor.buyerEmail === order.buyer_email);
    if (!actor.isAdmin && !ownerMatch) {
      return sendError(res, 403, 'FORBIDDEN', 'You cannot update another account order');
    }
    const attachmentName = body.attachmentName !== undefined ? scrubFormulaString(body.attachmentName, 120) : undefined;
    const rawIntake = body.intake && typeof body.intake === 'object' ? body.intake : null;
    const intake = rawIntake
      ? {
          trade: scrubFormulaString(rawIntake.trade || '', 40),
          trucks: scrubFormulaString(rawIntake.trucks || '', 24),
          notes: scrubFormulaString(rawIntake.notes || '', 160)
        }
      : undefined;

    const updated = updateOrderIntake(orderId, { attachmentName, intake });
    if (updated && attachmentName && updated.status === 'AWAITING_SHEET') {
      const nextStatus = updated.sku === AUDIT_ITEM.sku ? 'AUDIT_IN_PROGRESS' : 'IN_BUILD';
      const transitioned = saveServerOrder({
        ...updated,
        status: nextStatus,
        state: nextStatus,
        sla_due_at: updated.sku === AUDIT_ITEM.sku ? computeAuditSlaDueAt() : updated.sla_due_at
      });
      return sendOk(res, { order: sanitizeOrderForActor(transitioned, actor) });
    }
    return sendOk(res, { order: sanitizeOrderForActor(updated, actor) });
  }

  if (!actor.isAdmin) {
    return sendError(res, 403, 'FORBIDDEN', 'Admin authorization required');
  }

  if (action === 'mark_ready') {
    if (!String(order.sku || '').startsWith('YR-BLD-')) {
      return sendError(res, 400, 'NOT_A_BUILD_ORDER', 'Only build orders can move to READY_FOR_HANDOFF');
    }
    const updated = saveServerOrder({
      ...order,
      milestone_1_status: 'PAID',
      status: 'READY_FOR_HANDOFF',
      state: 'READY_FOR_HANDOFF'
    });
    return sendOk(res, { order: sanitizeOrderForActor(updated, actor) });
  }

  if (action === 'extend_audit_credit') {
    const updated = extendAuditCreditWindow(orderId, 14);
    if (!updated) {
      return sendError(res, 400, 'NOT_AN_AUDIT_ORDER', 'Credit window extension applies to Audit orders only');
    }
    return sendOk(res, { order: sanitizeOrderForActor(updated, actor) });
  }

  if (action === 'mark_delivered') {
    if (order.sku !== AUDIT_ITEM.sku) {
      return sendError(res, 400, 'NOT_AN_AUDIT_ORDER', 'Only Audit orders can be marked DELIVERED');
    }
    const updated = saveServerOrder({
      ...order,
      status: 'DELIVERED',
      state: 'DELIVERED'
    });
    return sendOk(res, { order: sanitizeOrderForActor(updated, actor) });
  }

  return sendError(res, 400, 'UNKNOWN_ACTION', 'Unsupported order action');
}
