function toBoolean(value: string | undefined): boolean {
  if (!value) {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
}

export function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

export function getOptionalEnv(name: string): string | null {
  const value = process.env[name];
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getBooleanEnv(name: string, defaultValue = false): boolean {
  const value = process.env[name];
  if (typeof value === 'undefined') {
    return defaultValue;
  }
  return toBoolean(value);
}

export function isPaidListingEnabled(): boolean {
  const publicFlag = getBooleanEnv('NEXT_PUBLIC_PAID_LISTING_ENABLED', false);
  const serverFlag = getBooleanEnv('PAID_LISTING_ENABLED', false);
  return publicFlag || serverFlag;
}

export function isMetaAdsEnabled(): boolean {
  return getBooleanEnv('META_ADS_ENABLED', false);
}

export function getInternalCronSecret(): string | null {
  return getOptionalEnv('INTERNAL_CRON_SECRET');
}
