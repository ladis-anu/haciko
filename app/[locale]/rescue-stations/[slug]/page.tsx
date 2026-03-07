import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import RescueStationDetailPage from '@/components/rescue-station-detail-page';
import { buildRescueStationDetailPath } from '@/lib/animal-routes';
import { buildLocalizedRouteMetadata } from '@/lib/route-metadata';
import { mapRescueStationDetailRow, RESCUE_STATION_DETAIL_SELECT } from '@/lib/rescue-stations/db';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface PageProps {
  params: Promise<{ locale: string; slug: string }>;
}

async function resolveRescueStationTitle(locale: string, slug: string): Promise<string> {
  setRequestLocale(locale);
  const t = await getTranslations();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return t('pages.rescueStations.list.title');
  }

  const { data, error } = await supabase
    .from('rescue_station')
    .select(RESCUE_STATION_DETAIL_SELECT)
    .eq('slug', slug)
    .eq('status', 'approved')
    .maybeSingle();

  if (error) {
    console.error('Failed to load rescue station metadata:', error);
    return t('pages.rescueStations.list.title');
  }

  const station = mapRescueStationDetailRow(data);
  if (!station?.name) {
    return t('pages.rescueStations.list.title');
  }

  return `${station.name} | Haciko`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug } = await params;

  return buildLocalizedRouteMetadata({
    csPath: buildRescueStationDetailPath('cs', slug),
    currentPath: buildRescueStationDetailPath(locale, slug),
    enPath: buildRescueStationDetailPath('en', slug),
    title: await resolveRescueStationTitle(locale, slug),
  });
}

export default async function RescueStationDetailRoutePage() {
  return <RescueStationDetailPage />;
}
