import Stripe from 'stripe';

let cachedKey = '';
let cachedClient = null;

function getStripeSecretKey() {
  return process.env.STRIPE_SECRET_KEY ? String(process.env.STRIPE_SECRET_KEY).trim() : '';
}

export function getStripeWebhookSecret() {
  return process.env.STRIPE_WEBHOOK_SECRET ? String(process.env.STRIPE_WEBHOOK_SECRET).trim() : '';
}

export function isStripePublishableKeyMisconfigured() {
  const secretKey = getStripeSecretKey();
  return /^pk_(?:test|live)_/i.test(secretKey);
}

export function isStripeSandboxMode() {
  const secretKey = getStripeSecretKey();
  return /^(?:sk|rk)_test_/i.test(secretKey);
}

export function getStripeClient() {
  const secretKey = getStripeSecretKey();
  if (!secretKey || !/^(?:sk|rk)_(?:test|live)_/i.test(secretKey)) return null;
  if (cachedClient && cachedKey === secretKey) {
    return cachedClient;
  }
  cachedKey = secretKey;
  cachedClient = new Stripe(secretKey);
  return cachedClient;
}
