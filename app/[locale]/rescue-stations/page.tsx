import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import RescueStationsPage from '@/components/rescue-stations-page';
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
    csPath: buildPublicPath('cs', 'rescueStations'),
    currentPath: buildPublicPath(locale, 'rescueStations'),
    enPath: buildPublicPath('en', 'rescueStations'),
    title: t('pages.rescueStations.list.title'),
  });
}

export default async function RescueStationsRoutePage() {
  return <RescueStationsPage />;
}
