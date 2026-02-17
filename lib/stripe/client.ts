import StripeSdk from 'stripe';

/**
 * Module-level cache for the Stripe client. In a serverless environment (Vercel),
 * module scope persists across warm invocations of the same instance. This means
 * if STRIPE_SECRET_KEY is rotated while an instance is warm, it will continue
 * using the old key until the function is redeployed / cold-started.
 */
let cachedStripeClient: StripeSdk | null | undefined;

export function createStripeClient(): StripeSdk | null {
  if (typeof cachedStripeClient !== 'undefined') {
    return cachedStripeClient;
  }

  const secretKey = process.env.STRIPE_SECRET_KEY ?? '';
  if (!secretKey) {
    cachedStripeClient = null;
    return cachedStripeClient;
  }

  cachedStripeClient = new StripeSdk(secretKey);
  return cachedStripeClient;
}

export function getStripeWebhookSecret(): string | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return null;
  }
  const trimmed = secret.trim();
  return trimmed.length > 0 ? trimmed : null;
}
