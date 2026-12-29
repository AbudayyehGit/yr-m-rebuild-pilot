import { resolveActor } from './_lib/auth.js';
import { getQueryParams, sendError, sendOk } from './_lib/http.js';
import { getServerOrderBySessionId, sanitizeOrderForActor } from './_lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const query = getQueryParams(req);
  const sessionId = String(query.get('session_id') || '').trim();
  if (!sessionId) {
    return sendError(res, 400, 'MISSING_SESSION_ID', 'Query parameter session_id is required');
  }

  const order = getServerOrderBySessionId(sessionId);
  if (!order) {
    return sendError(res, 404, 'ORDER_NOT_FOUND', 'Order not found for session_id');
  }

  const actor = resolveActor(req);
  const sanitized = sanitizeOrderForActor(order, actor);
  return sendOk(res, { order: sanitized });
}
