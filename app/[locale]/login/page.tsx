import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import LoginPage from '@/components/login-page';
import { buildPublicPath } from '@/lib/animal-routes';
import { buildLocalizedRouteMetadata } from '@/lib/route-metadata';

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  return buildLocalizedRouteMetadata({
    csPath: buildPublicPath('cs', 'login'),
    currentPath: buildPublicPath(locale, 'login'),
    enPath: buildPublicPath('en', 'login'),
    title: t('pages.login.title'),
  });
}

export default async function LoginRoutePage() {
  return <LoginPage />;
}
