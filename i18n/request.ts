import { getRequestConfig } from 'next-intl/server';

const SUPPORTED_LOCALES = ['cs', 'en'] as const;
type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

function isSupportedLocale(value: unknown): value is SupportedLocale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export default getRequestConfig(async ({ requestLocale }) => {
  const candidate = await requestLocale;
  const locale: SupportedLocale = isSupportedLocale(candidate) ? candidate : 'cs';

  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
