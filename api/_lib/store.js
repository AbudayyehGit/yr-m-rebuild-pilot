import { AUDIT_ITEM, BUILD_OFFERS } from '../../src/core/core-engine.js';
import { normalizeEmail } from './http.js';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

function getBackingStore() {
  if (!globalThis.__tscServerStore) {
    globalThis.__tscServerStore = {
      ordersById: new Map(),
      orderIdBySessionId: new Map(),
      orderIdByPaymentIntentId: new Map(),
      usersByEmail: new Map(),
      processedEventIds: new Set(),
      processedSessionIds: new Set(),
      redeemedAuditIds: new Set(),
      adminClaimHash: ''
    };
  }
  return globalThis.__tscServerStore;
}

export function getUserIdentity(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const found = getBackingStore().usersByEmail.get(normalized);
  return found ? { ...found } : null;
}

export function upsertUserIdentity({ email, shopName = '', trade = 'all', stripeCustomerId = '', passwordHash = '' }) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const store = getBackingStore();
  const prev = store.usersByEmail.get(normalized) || {
    email: normalized,
    shopName: '',
    trade: 'all',
    stripeCustomerId: '',
    passwordHash: '',
    createdAt: new Date().toISOString()
  };
  const next = {
    ...prev,
    email: normalized,
    shopName: shopName || prev.shopName,
    trade: trade || prev.trade,
    stripeCustomerId: stripeCustomerId || prev.stripeCustomerId,
    passwordHash: passwordHash || prev.passwordHash || '',
    updatedAt: new Date().toISOString()
  };
  store.usersByEmail.set(normalized, next);
  return { ...next };
}

export function saveServerOrder(order) {
  if (!order || !order.orderId) {
    throw new Error('Order record requires orderId');
  }
  const store = getBackingStore();
  const prev = store.ordersById.get(order.orderId) || {};
  const buyerEmail = normalizeEmail(order.buyer_email || order.contactEmail || prev.buyer_email || prev.contactEmail || '');
  const nowIso = new Date().toISOString();

  const merged = {
    ...prev,
    ...order,
    id: order.orderId,
    orderId: order.orderId,
    buyer_email: buyerEmail,
    contactEmail: buyerEmail,
    shopName: String(order.shopName ?? prev.shopName ?? '').trim(),
    trade: String(order.trade ?? prev.trade ?? 'Multi-Trade').trim(),
    tradeRoute: String(order.tradeRoute ?? prev.tradeRoute ?? '/'),
    stripe_session_id: String(order.stripe_session_id ?? order.stripeSessionId ?? prev.stripe_session_id ?? '').trim(),
    stripeSessionId: String(order.stripe_session_id ?? order.stripeSessionId ?? prev.stripe_session_id ?? '').trim(),
    stripe_customer_id: String(order.stripe_customer_id ?? prev.stripe_customer_id ?? '').trim(),
    stripe_payment_intent_id: String(order.stripe_payment_intent_id ?? prev.stripe_payment_intent_id ?? '').trim(),
    payment_method_id: String(order.payment_method_id ?? prev.payment_method_id ?? '').trim(),
    milestone_2_payment_intent_id: String(order.milestone_2_payment_intent_id ?? prev.milestone_2_payment_intent_id ?? '').trim(),
    milestone_2_payment_url: String(order.milestone_2_payment_url ?? prev.milestone_2_payment_url ?? '').trim(),
    milestone_1_status: String(order.milestone_1_status ?? prev.milestone_1_status ?? 'PENDING'),
    milestone_2_status: String(order.milestone_2_status ?? prev.milestone_2_status ?? 'NONE'),
    credit_status: String(order.credit_status ?? prev.credit_status ?? (order.sku === AUDIT_ITEM.sku ? 'ACTIVE' : 'NONE')),
    credit_extended_days: Number.isSafeInteger(order.credit_extended_days)
      ? order.credit_extended_days
      : (Number.isSafeInteger(prev.credit_extended_days) ? prev.credit_extended_days : 0),
    amount_paid_cents: Number.isSafeInteger(order.amount_paid_cents)
      ? order.amount_paid_cents
      : (Number.isSafeInteger(prev.amount_paid_cents) ? prev.amount_paid_cents : 0),
    subtotal_cents: Number.isSafeInteger(order.subtotal_cents)
      ? order.subtotal_cents
      : (Number.isSafeInteger(order.subtotalCents) ? order.subtotalCents : (prev.subtotal_cents || 0)),
    subtotalCents: Number.isSafeInteger(order.subtotalCents)
      ? order.subtotalCents
      : (Number.isSafeInteger(order.subtotal_cents) ? order.subtotal_cents : (prev.subtotalCents || 0)),
    credit_applied_cents: Number.isSafeInteger(order.credit_applied_cents)
      ? order.credit_applied_cents
      : (Number.isSafeInteger(order.creditAppliedCents) ? order.creditAppliedCents : (prev.credit_applied_cents || 0)),
    creditAppliedCents: Number.isSafeInteger(order.creditAppliedCents)
      ? order.creditAppliedCents
      : (Number.isSafeInteger(order.credit_applied_cents) ? order.credit_applied_cents : (prev.creditAppliedCents || 0)),
    milestone_1_cents: Number.isSafeInteger(order.milestone_1_cents)
      ? order.milestone_1_cents
      : (Number.isSafeInteger(order.dueTodayCents) ? order.dueTodayCents : (prev.milestone_1_cents || 0)),
    dueTodayCents: Number.isSafeInteger(order.dueTodayCents)
      ? order.dueTodayCents
      : (Number.isSafeInteger(order.milestone_1_cents) ? order.milestone_1_cents : (prev.dueTodayCents || 0)),
    balance_due_cents: Number.isSafeInteger(order.balance_due_cents)
      ? order.balance_due_cents
      : (Number.isSafeInteger(order.balanceDueCents) ? order.balanceDueCents : (prev.balance_due_cents || 0)),
    balanceDueCents: Number.isSafeInteger(order.balanceDueCents)
      ? order.balanceDueCents
      : (Number.isSafeInteger(order.balance_due_cents) ? order.balance_due_cents : (prev.balanceDueCents || 0)),
    status: String(order.status ?? order.state ?? prev.status ?? 'pending_payment'),
    state: String(order.state ?? order.status ?? prev.state ?? 'pending_payment'),
    is_demo: Boolean(order.is_demo ?? prev.is_demo ?? false),
    timestamp: order.timestamp || prev.timestamp || nowIso,
    updatedAt: nowIso
  };

  store.ordersById.set(merged.orderId, merged);
  if (merged.stripe_session_id) {
    store.orderIdBySessionId.set(merged.stripe_session_id, merged.orderId);
  }
  if (merged.stripe_payment_intent_id) {
    store.orderIdByPaymentIntentId.set(merged.stripe_payment_intent_id, merged.orderId);
  }
  if (merged.milestone_2_payment_intent_id) {
    store.orderIdByPaymentIntentId.set(merged.milestone_2_payment_intent_id, merged.orderId);
  }
  return { ...merged };
}

export function getServerOrder(orderId) {
  const id = String(orderId || '').trim();
  if (!id) return null;
  const found = getBackingStore().ordersById.get(id);
  return found ? { ...found } : null;
}

export function getServerOrderBySessionId(sessionId) {
  const sid = String(sessionId || '').trim();
  if (!sid) return null;
  const store = getBackingStore();
  const orderId = store.orderIdBySessionId.get(sid);
  if (!orderId) return null;
  const found = store.ordersById.get(orderId);
  return found ? { ...found } : null;
}

export function getServerOrderByPaymentIntentId(paymentIntentId) {
  const pi = String(paymentIntentId || '').trim();
  if (!pi) return null;
  const store = getBackingStore();
  const orderId = store.orderIdByPaymentIntentId.get(pi);
  if (!orderId) return null;
  const found = store.ordersById.get(orderId);
  return found ? { ...found } : null;
}

export function getAdminClaimHash() {
  return String(getBackingStore().adminClaimHash || '');
}

export function setAdminClaimHash(hash) {
  getBackingStore().adminClaimHash = String(hash || '');
}

export function listAllOrders() {
  const results = [];
  for (const order of getBackingStore().ordersById.values()) {
    results.push({ ...order });
  }
  return results.sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0));
}

export function listOrdersByEmail(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) return [];
  const results = [];
  for (const order of getBackingStore().ordersById.values()) {
    if (order.buyer_email === normalized) results.push({ ...order });
  }
  return results.sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0));
}

export function deleteDemoOrders() {
  const store = getBackingStore();
  let removed = 0;
  for (const [orderId, order] of store.ordersById.entries()) {
    if (!order || order.is_demo !== true) continue;
    store.ordersById.delete(orderId);
    if (order.stripe_session_id) store.orderIdBySessionId.delete(order.stripe_session_id);
    if (order.stripe_payment_intent_id) store.orderIdByPaymentIntentId.delete(order.stripe_payment_intent_id);
    if (order.milestone_2_payment_intent_id) store.orderIdByPaymentIntentId.delete(order.milestone_2_payment_intent_id);
    store.redeemedAuditIds.delete(orderId);
    removed += 1;
  }
  return removed;
}

export function seedDemoOrdersInStore() {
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
  return [auditDemo, activeBuildDemo, handedOffDemo];
}

export function updateOrderIntake(orderId, { attachmentName, intake } = {}) {
  const id = String(orderId || '').trim();
  const store = getBackingStore();
  const existing = store.ordersById.get(id);
  if (!existing) return null;
  const next = {
    ...existing,
    attachmentName: attachmentName !== undefined ? String(attachmentName || '') : (existing.attachmentName || ''),
    intake: intake !== undefined ? intake : (existing.intake || null),
    has_optional_upload: Boolean(attachmentName || existing.attachmentName || existing.has_optional_upload),
    updatedAt: new Date().toISOString()
  };
  store.ordersById.set(id, next);
  return { ...next };
}

export function hasProcessedWebhook(eventId, sessionId = '') {
  const store = getBackingStore();
  return Boolean(
    (eventId && store.processedEventIds.has(eventId))
    || (sessionId && store.processedSessionIds.has(sessionId))
  );
}

export function markWebhookProcessed(eventId, sessionId = '') {
  const store = getBackingStore();
  if (eventId) store.processedEventIds.add(eventId);
  if (sessionId) store.processedSessionIds.add(sessionId);
}

function isAuditOrderWithinWindow(order, nowMs = Date.now()) {
  if (!order || order.sku !== AUDIT_ITEM.sku) return false;
  if (order.creditRedeemed || order.credit_status === 'REDEEMED') return false;
  const paidStatuses = new Set(['paid', 'AWAITING_SHEET', 'AUDIT_IN_PROGRESS', 'DELIVERED', 'COMPLETED']);
  if (!paidStatuses.has(order.status) && !paidStatuses.has(order.state)) return false;
  const createdMs = Date.parse(order.timestamp || '');
  if (!Number.isFinite(createdMs)) return false;
  const extraMs = Number.isSafeInteger(order.credit_extended_days) && order.credit_extended_days > 0
    ? order.credit_extended_days * 24 * 60 * 60 * 1000
    : 0;
  return nowMs - createdMs <= THIRTY_DAYS_MS + extraMs;
}

export function findEligibleAuditOrderForEmail(email, nowMs = Date.now()) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const store = getBackingStore();
  for (const order of store.ordersById.values()) {
    if (order.buyer_email !== normalized) continue;
    if (store.redeemedAuditIds.has(order.orderId)) continue;
    if (isAuditOrderWithinWindow(order, nowMs)) {
      return { ...order };
    }
  }
  return null;
}

export function isEligibleAuditOrder(auditOrderId, buyerEmail = '', nowMs = Date.now()) {
  const id = String(auditOrderId || '').trim();
  const store = getBackingStore();
  if (id) {
    if (store.redeemedAuditIds.has(id)) return false;
    const order = store.ordersById.get(id);
    if (!order) return false;
    if (buyerEmail && order.buyer_email && order.buyer_email !== normalizeEmail(buyerEmail)) {
      return false;
    }
    return isAuditOrderWithinWindow(order, nowMs);
  }
  if (buyerEmail) {
    return Boolean(findEligibleAuditOrderForEmail(buyerEmail, nowMs));
  }
  return false;
}

export function markAuditOrderRedeemed(auditOrderId) {
  const id = String(auditOrderId || '').trim();
  if (!id) return false;
  const store = getBackingStore();
  store.redeemedAuditIds.add(id);
  const existing = store.ordersById.get(id);
  if (existing) {
    store.ordersById.set(id, {
      ...existing,
      creditRedeemed: true,
      credit_status: 'REDEEMED',
      updatedAt: new Date().toISOString()
    });
  }
  return true;
}

export function extendAuditCreditWindow(orderId, extraDays = 14) {
  const id = String(orderId || '').trim();
  const store = getBackingStore();
  const existing = store.ordersById.get(id);
  if (!existing || existing.sku !== AUDIT_ITEM.sku) return null;
  const added = Number.isSafeInteger(extraDays) && extraDays > 0 ? extraDays : 14;
  const prevDays = Number.isSafeInteger(existing.credit_extended_days) ? existing.credit_extended_days : 0;
  const next = {
    ...existing,
    credit_extended_days: prevDays + added,
    updatedAt: new Date().toISOString()
  };
  store.ordersById.set(id, next);
  return { ...next };
}

export function computeAuditSlaDueAt(fromMs = Date.now()) {
  return new Date(fromMs + FORTY_EIGHT_HOURS_MS).toISOString();
}

export function computeCreditExpiryAt(order) {
  const createdMs = Date.parse((order && order.timestamp) || '');
  if (!Number.isFinite(createdMs)) return null;
  const extraMs = Number.isSafeInteger(order && order.credit_extended_days) && order.credit_extended_days > 0
    ? order.credit_extended_days * 24 * 60 * 60 * 1000
    : 0;
  return new Date(createdMs + THIRTY_DAYS_MS + extraMs).toISOString();
}

export function sanitizeOrderForActor(order, actor = { isAdmin: false, buyerEmail: null }) {
  if (!order) return null;
  const ownerMatch = Boolean(actor && actor.buyerEmail && order.buyer_email && actor.buyerEmail === order.buyer_email);
  const canSeeSensitive = Boolean(
    (actor && actor.isAdmin)
    || (ownerMatch && actor.authMethod !== 'stripe_session_lookup')
  );
  const base = {
    orderId: order.orderId,
    sku: order.sku,
    orderTier: order.order_tier || '',
    trade: order.trade || '',
    shopName: order.shopName || '',
    status: order.status || order.state,
    state: order.state || order.status,
    subtotalCents: order.subtotal_cents,
    creditAppliedCents: order.credit_applied_cents,
    milestone1Cents: order.milestone_1_cents,
    dueTodayCents: order.milestone_1_cents,
    amountPaidCents: order.amount_paid_cents,
    balanceDueCents: order.balance_due_cents,
    milestone1Status: order.milestone_1_status,
    milestone2Status: order.milestone_2_status,
    creditStatus: order.credit_status,
    creditExtendedDays: Number.isSafeInteger(order.credit_extended_days) ? order.credit_extended_days : 0,
    attachmentName: order.attachmentName || '',
    intake: order.intake || null,
    slaDueAt: order.sla_due_at || null,
    creditExpiresAt: order.sku === AUDIT_ITEM.sku ? computeCreditExpiryAt(order) : null,
    isDemo: Boolean(order.is_demo),
    timestamp: order.timestamp,
    updatedAt: order.updatedAt || order.timestamp
  };
  if (ownerMatch && order.milestone_2_status === 'ACTION_REQUIRED' && order.milestone_2_payment_url) {
    base.milestone2PaymentUrl = order.milestone_2_payment_url;
  }
  if (canSeeSensitive) {
    base.buyerEmail = order.buyer_email;
    base.contactEmail = order.buyer_email;
    base.stripeSessionId = order.stripe_session_id;
    base.stripeCustomerId = order.stripe_customer_id;
    base.stripePaymentIntentId = order.stripe_payment_intent_id;
    base.milestone2PaymentIntentId = order.milestone_2_payment_intent_id;
    base.milestone2PaymentUrl = order.milestone_2_payment_url || null;
  }
  return base;
}

export function resetServerStoreForTests() {
  globalThis.__tscServerStore = {
    ordersById: new Map(),
    orderIdBySessionId: new Map(),
    orderIdByPaymentIntentId: new Map(),
    usersByEmail: new Map(),
    processedEventIds: new Set(),
    processedSessionIds: new Set(),
    redeemedAuditIds: new Set(),
    adminClaimHash: ''
  };
}
