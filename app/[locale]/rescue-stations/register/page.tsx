import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import RescueStationsRegisterPage from '@/components/rescue-stations-register-page';
import { buildRescueStationRegisterPath } from '@/lib/animal-routes';
import { buildLocalizedRouteMetadata } from '@/lib/route-metadata';

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  return buildLocalizedRouteMetadata({
    csPath: buildRescueStationRegisterPath('cs'),
    currentPath: buildRescueStationRegisterPath(locale),
    enPath: buildRescueStationRegisterPath('en'),
    title: t('pages.rescueStations.register.title'),
  });
}

export default async function RescueStationsRegisterRoutePage({ params }: PageProps) {
  return <RescueStationsRegisterPage params={params} />;
}
