import StripeSdk from 'stripe';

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
