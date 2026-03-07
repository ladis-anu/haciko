import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import RegisterPage from '@/components/register-page';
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
    csPath: buildPublicPath('cs', 'register'),
    currentPath: buildPublicPath(locale, 'register'),
    enPath: buildPublicPath('en', 'register'),
    title: t('pages.register.title'),
  });
}

export default async function RegisterRoutePage() {
  return <RegisterPage />;
}
