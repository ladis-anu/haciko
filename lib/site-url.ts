import { getOptionalEnv } from '@/lib/env';

function normalizeBaseUrl(value: string | null): string | null {
  if (!value) {
    return null;
  }

  if (/^https?:\/\//i.test(value)) {
    return value.replace(/\/$/, '');
  }

  return `https://${value.replace(/\/$/, '')}`;
}

export function getSiteBaseUrl(): string | null {
  return (
    normalizeBaseUrl(getOptionalEnv('APP_BASE_URL')) ??
    normalizeBaseUrl(getOptionalEnv('NEXT_PUBLIC_APP_URL')) ??
    normalizeBaseUrl(getOptionalEnv('VERCEL_URL'))
  );
}

export function buildAbsoluteUrl(pathname: string): string {
  const baseUrl = getSiteBaseUrl();
  if (!baseUrl) {
    return pathname;
  }

  return new URL(pathname, `${baseUrl}/`).toString();
}
