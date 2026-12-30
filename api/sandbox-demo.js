import crypto from 'node:crypto';
import { AUDIT_ITEM, BUILD_OFFERS, FOUNDER_CREDIT_CENTS } from '../src/core/core-engine.js';
import { getCatalogItemBySku } from '../src/data/catalog-data.js';
import { resolveActor, verifySameOriginMutation } from './_lib/auth.js';
import {
  isValidEmail,
  normalizeEmail,
  parseJsonBody,
  resolveOrigin,
  scrubFormulaString,
  sendError,
  sendOk
} from './_lib/http.js';
import { getStripeClient, isStripeSandboxMode } from './_lib/stripe.js';
import { buildHandoffZipBuffer } from './_lib/handoff-zip-builder.js';
import {
  computeAuditSlaDueAt,
  markAuditOrderRedeemed,
  sanitizeOrderForActor,
  saveServerOrder,
  upsertUserIdentity
} from './_lib/store.js';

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

  const stripe = getStripeClient();
  if (!stripe) {
    return sendError(res, 503, 'STRIPE_NOT_CONFIGURED', 'Stripe secret key is not configured');
  }
  if (!isStripeSandboxMode()) {
    return sendError(
      res,
      403,
      'SANDBOX_ONLY',
      'Full-cycle sandbox demonstration is strictly blocked on live Stripe keys (sk_live_*).'
    );
  }

  const body = (await parseJsonBody(req)) || {};
  const skuInput = String(body.sku || BUILD_OFFERS[0].sku).trim();
  const buildItem = getCatalogItemBySku(skuInput);
  if (!buildItem || !buildItem.sku.startsWith('TSC-BLD-')) {
    return sendError(res, 400, 'INVALID_BUILD_SKU', 'Select a valid build tier SKU for the full-cycle demo');
  }

  const buyerEmail = normalizeEmail(body.buyerEmail || 'sandbox-demo@valleyair-la.example');
  if (!isValidEmail(buyerEmail)) {
    return sendError(res, 400, 'INVALID_EMAIL', 'Enter a valid demo buyer email');
  }
  const shopName = scrubFormulaString(body.shopName || 'Valley Air & Mechanical (Sandbox Demo)', 120);
  const trade = scrubFormulaString(body.trade || 'HVAC', 40) || 'HVAC';
  const origin = resolveOrigin(req);

  const steps = [];
  const auditOrderId = `TSC-AUD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const buildOrderId = `TSC-BLD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  try {
    // Step 1: Create real Stripe Sandbox Customer
    const customer = await stripe.customers.create({
      email: buyerEmail,
      name: shopName,
      metadata: {
        trade,
        demo_cycle: 'true',
        audit_order_id: auditOrderId,
        build_order_id: buildOrderId
      }
    });
    steps.push({
      step: 1,
      label: 'Create Stripe Sandbox Customer',
      status: 'passed',
      stripeId: customer.id,
      detail: `${shopName} (${buyerEmail})`
    });

    // Step 2: Charge & confirm Sheet & Quote Audit via Stripe test card (pm_card_visa)
    const auditIntent = await stripe.paymentIntents.create({
      amount: AUDIT_ITEM.amountCents,
      currency: 'usd',
      customer: customer.id,
      payment_method: 'pm_card_visa',
      payment_method_types: ['card'],
      confirm: true,
      description: `${AUDIT_ITEM.name} (${AUDIT_ITEM.sku}) — Sandbox Demo`,
      metadata: {
        order_id: auditOrderId,
        sku: AUDIT_ITEM.sku,
        order_tier: 'audit',
        buyer_email: buyerEmail,
        shop_name: shopName,
        trade,
        milestone: '1'
      }
    });
    if (auditIntent.status !== 'succeeded') {
      throw new Error(`Audit PaymentIntent did not succeed (status: ${auditIntent.status})`);
    }

    const savedPaymentMethodId = typeof auditIntent.payment_method === 'string'
      ? auditIntent.payment_method
      : (auditIntent.payment_method && auditIntent.payment_method.id ? String(auditIntent.payment_method.id) : '');

    upsertUserIdentity({
      email: buyerEmail,
      shopName,
      trade,
      stripeCustomerId: customer.id
    });

    const auditOrder = saveServerOrder({
      orderId: auditOrderId,
      sku: AUDIT_ITEM.sku,
      order_tier: 'audit',
      trade,
      tradeRoute: '/hvac',
      shopName,
      buyer_email: buyerEmail,
      contactEmail: buyerEmail,
      attachmentName: 'valley-air-rate-sheet.csv',
      subtotal_cents: AUDIT_ITEM.amountCents,
      subtotalCents: AUDIT_ITEM.amountCents,
      credit_applied_cents: 0,
      creditAppliedCents: 0,
      milestone_1_cents: AUDIT_ITEM.amountCents,
      dueTodayCents: AUDIT_ITEM.amountCents,
      amount_paid_cents: AUDIT_ITEM.amountCents,
      balance_due_cents: 0,
      balanceDueCents: 0,
      milestone_1_status: 'PAID',
      milestone_2_status: 'NONE',
      stripe_customer_id: customer.id,
      stripe_payment_intent_id: auditIntent.id,
      payment_method_id: savedPaymentMethodId,
      credit_status: 'ACTIVE',
      sla_due_at: computeAuditSlaDueAt(),
      status: 'DELIVERED',
      state: 'DELIVERED',
      timestamp: new Date().toISOString()
    });
    steps.push({
      step: 2,
      label: `Charge Audit (${AUDIT_ITEM.sku}) in Stripe Sandbox`,
      status: 'passed',
      stripeId: auditIntent.id,
      amountCents: AUDIT_ITEM.amountCents,
      detail: 'Confirmed via pm_card_visa · 30-day credit active'
    });

    // Step 3: Create real Stripe Checkout Session for Build Milestone 1 with Founder Credit deducted
    const creditAppliedCents = FOUNDER_CREDIT_CENTS;
    const creditUsdLabel = (FOUNDER_CREDIT_CENTS / 100).toFixed(2);
    const milestone1Cents = Math.max(0, buildItem.depositCents - creditAppliedCents);
    const milestone2Cents = buildItem.balanceCents;

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer: customer.id,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            unit_amount: milestone1Cents,
            product_data: {
              name: `${buildItem.name} (${buildItem.sku})`,
              tax_code: 'txcd_10103001',
              description: `50% Milestone 1 Deposit (${creditUsdLabel} USD Founder Credit applied; remaining 50% due at handoff)`
            }
          },
          quantity: 1
        }
      ],
      payment_intent_data: {
        setup_future_usage: 'off_session',
        metadata: {
          order_id: buildOrderId,
          sku: buildItem.sku,
          milestone: '1',
          buyer_email: buyerEmail
        }
      },
      metadata: {
        order_id: buildOrderId,
        sku: buildItem.sku,
        order_tier: 'build',
        buyer_email: buyerEmail,
        shop_name: shopName,
        trade,
        credit_applied_cents: String(creditAppliedCents),
        milestone_1_cents: String(milestone1Cents),
        milestone_2_cents: String(milestone2Cents),
        audit_order_id: auditOrderId,
        trade_route: '/hvac'
      },
      success_url: `${origin}/portal?session_id={CHECKOUT_SESSION_ID}&checkout=success`,
      cancel_url: `${origin}/hvac?checkout=cancelled`
    });
    steps.push({
      step: 3,
      label: `Create Hosted Stripe Checkout Session (${buildItem.sku})`,
      status: 'passed',
      stripeId: checkoutSession.id,
      amountCents: milestone1Cents,
      checkoutUrl: checkoutSession.url || '',
      detail: `Deposit after Founder Credit (${creditUsdLabel} USD) · ${checkoutSession.id}`
    });

    // Step 4: Confirm Milestone 1 PaymentIntent (setup_future_usage: off_session) & redeem Audit credit
    const m1Intent = await stripe.paymentIntents.create({
      amount: milestone1Cents,
      currency: 'usd',
      customer: customer.id,
      payment_method: 'pm_card_visa',
      payment_method_types: ['card'],
      setup_future_usage: 'off_session',
      confirm: true,
      description: `${buildItem.name} (${buildItem.sku}) — Milestone 1 Deposit (Sandbox Demo)`,
      metadata: {
        order_id: buildOrderId,
        sku: buildItem.sku,
        milestone: '1',
        audit_order_id: auditOrderId,
        buyer_email: buyerEmail
      }
    });
    if (m1Intent.status !== 'succeeded') {
      throw new Error(`Milestone 1 PaymentIntent did not succeed (status: ${m1Intent.status})`);
    }
    const reusablePmId = typeof m1Intent.payment_method === 'string'
      ? m1Intent.payment_method
      : (m1Intent.payment_method && m1Intent.payment_method.id ? String(m1Intent.payment_method.id) : savedPaymentMethodId);

    markAuditOrderRedeemed(auditOrderId);

    saveServerOrder({
      orderId: buildOrderId,
      sku: buildItem.sku,
      order_tier: 'build',
      trade,
      tradeRoute: '/hvac',
      shopName,
      buyer_email: buyerEmail,
      contactEmail: buyerEmail,
      attachmentName: 'valley-air-rate-sheet.csv',
      intake: {
        trade,
        trucks: '6 trucks',
        notes: 'Good/Better/Best heat pump pricebook + Reg 1521 parts-only tax'
      },
      subtotal_cents: buildItem.amountCents,
      subtotalCents: buildItem.amountCents,
      credit_applied_cents: creditAppliedCents,
      creditAppliedCents,
      milestone_1_cents: milestone1Cents,
      dueTodayCents: milestone1Cents,
      amount_paid_cents: milestone1Cents,
      balance_due_cents: milestone2Cents,
      balanceDueCents: milestone2Cents,
      milestone_1_status: 'PAID',
      milestone_2_status: 'UNPAID',
      stripe_session_id: checkoutSession.id,
      stripe_customer_id: customer.id,
      stripe_payment_intent_id: m1Intent.id,
      payment_method_id: reusablePmId,
      creditRedeemed: true,
      credit_status: 'APPLIED',
      status: 'READY_FOR_HANDOFF',
      state: 'READY_FOR_HANDOFF',
      timestamp: new Date().toISOString()
    });
    steps.push({
      step: 4,
      label: 'Confirm Milestone 1 Deposit & Redeem Audit Credit',
      status: 'passed',
      stripeId: m1Intent.id,
      amountCents: milestone1Cents,
      detail: `Saved reusable payment method (${reusablePmId}) · Audit ${auditOrderId} redeemed (${creditUsdLabel} USD Founder Credit)`
    });

    // Step 5: Off-session Milestone 2 capture against saved payment method
    const m2Intent = await stripe.paymentIntents.create({
      amount: milestone2Cents,
      currency: 'usd',
      customer: customer.id,
      payment_method: reusablePmId,
      off_session: true,
      confirm: true,
      description: `${buildItem.name} (${buildItem.sku}) — Milestone 2 Final Balance (Sandbox Demo)`,
      metadata: {
        order_id: buildOrderId,
        sku: buildItem.sku,
        milestone: '2',
        buyer_email: buyerEmail
      }
    }, { idempotencyKey: `m2_${buildOrderId}_${milestone2Cents}` });
    if (m2Intent.status !== 'succeeded') {
      throw new Error(`Milestone 2 off-session capture did not succeed (status: ${m2Intent.status})`);
    }

    const handedOffOrder = saveServerOrder({
      orderId: buildOrderId,
      amount_paid_cents: buildItem.amountCents,
      balance_due_cents: 0,
      balanceDueCents: 0,
      milestone_2_status: 'PAID',
      milestone_2_payment_intent_id: m2Intent.id,
      status: 'HANDED_OFF',
      state: 'HANDED_OFF'
    });
    steps.push({
      step: 5,
      label: 'Capture Milestone 2 Off-Session & Unlock Handoff',
      status: 'passed',
      stripeId: m2Intent.id,
      amountCents: milestone2Cents,
      detail: 'Off-session balance settled ($0.00 due) · Status HANDED_OFF'
    });

    // Step 6: Build and verify single-tenant handoff .zip
    const zipResult = await buildHandoffZipBuffer(handedOffOrder);
    steps.push({
      step: 6,
      label: 'Verify Single-Tenant Handoff .zip Package',
      status: 'passed',
      detail: `${zipResult.filename} (${zipResult.buffer.length} bytes · ${zipResult.manifest.length} files · zero admin/secret exclusions)`
    });

    return sendOk(res, {
      mode: 'stripe_sandbox',
      customerId: customer.id,
      checkoutSessionId: checkoutSession.id,
      checkoutUrl: checkoutSession.url || '',
      auditOrder: sanitizeOrderForActor(auditOrder, actor),
      buildOrder: sanitizeOrderForActor(handedOffOrder, actor),
      handoffDownloadUrl: `/api/handoff-zip?orderId=${encodeURIComponent(buildOrderId)}`,
      handoffFilename: zipResult.filename,
      handoffBytes: zipResult.buffer.length,
      steps
    });
  } catch (err) {
    return sendError(
      res,
      502,
      'SANDBOX_DEMO_FAILED',
      err instanceof Error ? err.message : 'Stripe sandbox cycle failed',
      { steps }
    );
  }
}
