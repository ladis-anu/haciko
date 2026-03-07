import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import ConfirmPage from '@/components/confirm-page';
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
    csPath: buildPublicPath('cs', 'confirm'),
    currentPath: buildPublicPath(locale, 'confirm'),
    enPath: buildPublicPath('en', 'confirm'),
    title: t('pages.confirm.title'),
  });
}

export default async function ConfirmRoutePage() {
  return <ConfirmPage />;
}
