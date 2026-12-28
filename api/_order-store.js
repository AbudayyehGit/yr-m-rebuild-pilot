import { AUDIT_ITEM } from '../src/core/core-engine.js';

const ordersById = new Map();
const processedEventIds = new Set();
const processedSessionIds = new Set();
const redeemedAuditIds = new Set();

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function saveServerOrder(order) {
  ordersById.set(order.orderId, { ...order });
  if (order.stripeSessionId) {
    processedSessionIds.add(order.stripeSessionId);
  }
  return ordersById.get(order.orderId);
}

export function getServerOrder(orderId) {
  return ordersById.get(String(orderId || '').trim()) || null;
}

export function hasProcessedWebhook(eventId, sessionId) {
  return (eventId && processedEventIds.has(eventId))
    || (sessionId && processedSessionIds.has(sessionId));
}

export function markWebhookProcessed(eventId, sessionId) {
  if (eventId) processedEventIds.add(eventId);
  if (sessionId) processedSessionIds.add(sessionId);
}

export function isEligibleAuditOrder(auditOrderId, nowMs = Date.now()) {
  const id = String(auditOrderId || '').trim();
  if (!id || redeemedAuditIds.has(id)) return false;
  const order = ordersById.get(id);
  if (!order) return false;
  if (order.sku !== AUDIT_ITEM.sku) return false;
  if (order.state !== 'paid' && order.state !== 'AWAITING_SHEET') return false;
  const createdMs = Date.parse(order.timestamp || '');
  if (!Number.isFinite(createdMs)) return false;
  return nowMs - createdMs <= THIRTY_DAYS_MS;
}

export function markAuditOrderRedeemed(auditOrderId) {
  const id = String(auditOrderId || '').trim();
  if (!id) return false;
  redeemedAuditIds.add(id);
  const existing = ordersById.get(id);
  if (existing) {
    ordersById.set(id, { ...existing, creditRedeemed: true });
  }
  return true;
}
