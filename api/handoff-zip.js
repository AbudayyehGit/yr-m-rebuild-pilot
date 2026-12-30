import { resolveActor } from './_lib/auth.js';
import { getQueryParams, sendError } from './_lib/http.js';
import { buildHandoffZipBuffer } from './_lib/handoff-zip-builder.js';
import { getServerOrder, seedDemoOrdersInStore } from './_lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const actor = resolveActor(req);
  if (!actor.isAdmin && !actor.buyerEmail) {
    return sendError(res, 401, 'UNAUTHORIZED', 'Authentication required to download handoff bundle');
  }

  const query = getQueryParams(req);
  const orderId = String(query.get('orderId') || '').trim();
  if (!orderId) {
    return sendError(res, 400, 'MISSING_ORDER_ID', 'Query parameter orderId is required');
  }

  let order = getServerOrder(orderId);
  if (!order && actor.isAdmin && orderId.startsWith('DEMO-')) {
    seedDemoOrdersInStore();
    order = getServerOrder(orderId);
  }
  if (!order) {
    return sendError(res, 404, 'ORDER_NOT_FOUND', 'Order not found');
  }

  const ownerMatch = Boolean(actor.buyerEmail && order.buyer_email && actor.buyerEmail === order.buyer_email.toLowerCase());
  if (!actor.isAdmin && !ownerMatch) {
    return sendError(res, 403, 'FORBIDDEN', 'You do not have access to this handoff bundle');
  }

  if (!String(order.sku || '').startsWith('TSC-BLD-')) {
    return sendError(res, 400, 'NOT_A_BUILD_ORDER', 'Handoff bundle is available for build SKUs only');
  }
  if (order.balance_due_cents > 0) {
    return sendError(res, 402, 'PAYMENT_REQUIRED', 'Final 50% balance must be paid before downloading the handoff bundle');
  }
  if (order.status !== 'HANDED_OFF') {
    return sendError(res, 409, 'NOT_HANDED_OFF', 'Order must reach HANDED_OFF status before bundle download');
  }

  try {
    const { buffer, filename } = await buildHandoffZipBuffer(order);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(buffer);
  } catch (err) {
    return sendError(res, 500, 'ZIP_GENERATION_FAILED', err instanceof Error ? err.message : 'Unable to generate handoff bundle');
  }
}
