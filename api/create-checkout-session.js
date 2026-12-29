import crypto from 'node:crypto';
import { AUDIT_ITEM } from '../src/core/core-engine.js';
import { getCatalogItemBySku } from '../src/data/catalog-data.js';
import {
  isValidEmail,
  normalizeEmail,
  normalizeRoute,
  parseJsonBody,
  resolveOrigin,
  scrubFormulaString,
  sendError,
  sendOk
} from './_lib/http.js';
import { issuePortalSessionCookie } from './_lib/auth.js';
import { getStripeClient, isStripePublishableKeyMisconfigured } from './_lib/stripe.js';
import {
  findEligibleAuditOrderForEmail,
  isEligibleAuditOrder,
  saveServerOrder,
  upsertUserIdentity
} from './_lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const body = await parseJsonBody(req);
  if (!body || typeof body !== 'object') {
    return sendError(res, 400, 'INVALID_JSON', 'Invalid JSON payload');
  }

  const skuInput = String(body.sku || '').trim();
  const item = getCatalogItemBySku(skuInput);
  if (!item) {
    return sendError(res, 400, 'UNKNOWN_SKU', 'Unknown SKU');
  }

  const buyerEmail = normalizeEmail(body.buyerEmail || body.contactEmail || '');
  const shopName = scrubFormulaString(body.shopName || '', 120);
  const trade = scrubFormulaString(body.trade || item.trade || 'Multi-Trade', 40) || 'Multi-Trade';
  const tradeRoute = normalizeRoute(body.returnPath || body.tradeRoute || '/');
  const auditOrderIdInput = String(body.auditOrderId || '').trim().slice(0, 80);
  const attachmentName = scrubFormulaString(body.attachmentName || '', 120);
  const hasOptionalUpload = Boolean(attachmentName || body.hasOptionalUpload === true || body.hasUploadedFile === true || body.hasIntake === true);
  const cartId = scrubFormulaString(body.cartId || '', 64);

  if (!shopName || !isValidEmail(buyerEmail)) {
    return sendError(res, 400, 'INVALID_BUYER', 'Valid shopName and buyerEmail are required');
  }

  const isBuildSku = item.sku.startsWith('YR-BLD-');
  const isAuditSku = item.sku === AUDIT_ITEM.sku;
  const orderTier = isAuditSku ? 'audit' : (isBuildSku ? 'build' : 'tool');
  const milestone1BaseCents = item.depositCents;
  const milestone2Cents = item.balanceCents;

  let matchedAuditOrderId = '';
  if (isBuildSku) {
    if (auditOrderIdInput && isEligibleAuditOrder(auditOrderIdInput, buyerEmail)) {
      matchedAuditOrderId = auditOrderIdInput;
    } else if (!auditOrderIdInput) {
      const autoAudit = findEligibleAuditOrderForEmail(buyerEmail);
      if (autoAudit) matchedAuditOrderId = autoAudit.orderId;
    }
  }

  const creditAppliedCents = matchedAuditOrderId ? AUDIT_ITEM.amountCents : 0;
  const milestone1Cents = Math.max(0, milestone1BaseCents - creditAppliedCents);
  const orderId = `YR-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

  const metadata = {
    order_id: orderId,
    sku: item.sku,
    order_tier: orderTier,
    buyer_email: buyerEmail,
    trade,
    shop_name: shopName,
    credit_applied_cents: String(creditAppliedCents),
    milestone_1_cents: String(milestone1Cents),
    milestone_2_cents: String(milestone2Cents),
    has_optional_upload: String(hasOptionalUpload),
    cart_id: cartId,
    audit_order_id: matchedAuditOrderId,
    trade_route: tradeRoute
  };

  const stripe = getStripeClient();
  if (!stripe) {
    const previewSessionId = `local_preview_${orderId}`;
    upsertUserIdentity({ email: buyerEmail, shopName, trade });
    saveServerOrder({
      orderId,
      sku: item.sku,
      order_tier: orderTier,
      trade,
      tradeRoute,
      shopName,
      buyer_email: buyerEmail,
      contactEmail: buyerEmail,
      attachmentName,
      subtotal_cents: item.amountCents,
      subtotalCents: item.amountCents,
      credit_applied_cents: creditAppliedCents,
      creditAppliedCents,
      milestone_1_cents: milestone1Cents,
      dueTodayCents: milestone1Cents,
      amount_paid_cents: 0,
      balance_due_cents: milestone2Cents,
      balanceDueCents: milestone2Cents,
      milestone_1_status: 'PENDING',
      milestone_2_status: isBuildSku ? 'UNPAID' : 'NONE',
      stripe_session_id: previewSessionId,
      has_optional_upload: hasOptionalUpload,
      status: 'pending_payment',
      state: 'pending_payment',
      timestamp: new Date().toISOString()
    });
    const portalToken = issuePortalSessionCookie(res, buyerEmail);
    const previewMsg = isStripePublishableKeyMisconfigured()
      ? 'STRIPE_SECRET_KEY is set to a publishable key (pk_...). Replace it with a Stripe secret key (sk_test_... or sk_live_...) in Settings -> Secrets to enable live Stripe Checkout.'
      : 'Stripe is not configured in this preview environment.';
    return sendError(res, 503, 'STRIPE_NOT_CONFIGURED', previewMsg, {
      orderId,
      sessionId: previewSessionId,
      portalToken,
      sku: item.sku,
      orderTier,
      subtotalCents: item.amountCents,
      creditAppliedCents,
      milestone1Cents,
      dueTodayCents: milestone1Cents,
      milestone2Cents,
      balanceDueCents: milestone2Cents,
      previewReceiptUrl: `/portal?session_id=${encodeURIComponent(previewSessionId)}&checkout=success`
    });
  }

  const origin = resolveOrigin(req);

  try {
    const sessionParams = {
      mode: 'payment',
      customer_email: buyerEmail,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            unit_amount: milestone1Cents,
            product_data: {
              name: `${item.name} (${item.sku})`,
              tax_code: 'txcd_10103001',
              description: item.billing === 'split_50_50'
                ? '50% Milestone 1 Deposit (Remaining 50% due at handoff)'
                : isAuditSku
                  ? 'One-time Trade Quote & Sheet Audit (credited toward a build within 30 days)'
                  : 'One-time Trade Tool License'
            }
          },
          quantity: 1
        }
      ],
      metadata,
      success_url: `${origin}/portal?session_id={CHECKOUT_SESSION_ID}&checkout=success`,
      cancel_url: `${origin}${tradeRoute}?checkout=cancelled`
    };

    if (isBuildSku) {
      sessionParams.payment_intent_data = {
        setup_future_usage: 'off_session',
        metadata
      };
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    upsertUserIdentity({
      email: buyerEmail,
      shopName,
      trade
    });

    saveServerOrder({
      orderId,
      sku: item.sku,
      order_tier: orderTier,
      trade,
      tradeRoute,
      shopName,
      buyer_email: buyerEmail,
      contactEmail: buyerEmail,
      attachmentName,
      subtotal_cents: item.amountCents,
      subtotalCents: item.amountCents,
      credit_applied_cents: creditAppliedCents,
      creditAppliedCents,
      milestone_1_cents: milestone1Cents,
      dueTodayCents: milestone1Cents,
      amount_paid_cents: 0,
      balance_due_cents: milestone2Cents,
      balanceDueCents: milestone2Cents,
      milestone_1_status: 'PENDING',
      milestone_2_status: isBuildSku ? 'UNPAID' : 'NONE',
      stripe_session_id: session.id,
      has_optional_upload: hasOptionalUpload,
      status: 'pending_payment',
      state: 'pending_payment',
      timestamp: new Date().toISOString()
    });

    const portalToken = issuePortalSessionCookie(res, buyerEmail);

    return sendOk(res, {
      sessionId: session.id,
      url: session.url,
      orderId,
      portalToken,
      sku: item.sku,
      orderTier,
      subtotalCents: item.amountCents,
      creditAppliedCents,
      milestone1Cents,
      dueTodayCents: milestone1Cents,
      milestone2Cents,
      balanceDueCents: milestone2Cents
    }, 200, {
      url: session.url,
      sessionId: session.id,
      orderId,
      sku: item.sku,
      creditAppliedCents,
      dueTodayCents: milestone1Cents,
      balanceDueCents: milestone2Cents
    });
  } catch (err) {
    return sendError(
      res,
      502,
      'STRIPE_SESSION_FAILED',
      err instanceof Error ? err.message : 'Failed to create Stripe Checkout Session'
    );
  }
}
