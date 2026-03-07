'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Globe, Navigation, Phone } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import type { RescueStation, RescueStationRegion } from '#shared/types';
import { AnimalPhotoGallery } from '@/components/animal-photo-gallery';
import { RescueStationEmailReveal } from '@/components/rescue-station-email-reveal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { buildPublicPath } from '@/lib/animal-routes';

interface DetailResponse {
  region?: RescueStationRegion | null;
  station?: RescueStation;
}

function buildOsmEmbedUrl(lat: number, lng: number): string {
  const delta = 0.02;
  const left = lng - delta;
  const right = lng + delta;
  const top = lat + delta;
  const bottom = lat - delta;
  const bbox = `${left}%2C${bottom}%2C${right}%2C${top}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lng}`;
}

export default function RescueStationDetailPage() {
  const t = useTranslations();
  const locale = useLocale();
  const params = useParams<{ slug: string }>();

  const [station, setStation] = useState<RescueStation | null>(null);
  const [region, setRegion] = useState<RescueStationRegion | null>(null);
  const [loadingState, setLoadingState] = useState<'loading' | 'success' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoadingState('loading');
      try {
        const response = await fetch(`/api/rescue-stations/${params.slug}`);
        if (!response.ok) {
          throw new Error(`Failed to load rescue station (${response.status})`);
        }
        const json = (await response.json()) as DetailResponse;
        if (cancelled) {
          return;
        }
        setStation(json.station ?? null);
        setRegion(json.region ?? null);
        setLoadingState('success');
      } catch (error) {
        console.error('Failed to load rescue station detail:', error);
        if (!cancelled) {
          setLoadingState('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [params.slug]);

  const regionLabel = useMemo(() => {
    if (!region) {
      return station?.region_key ?? '';
    }
    return locale === 'cs' ? region.name_cs : region.name_en;
  }, [locale, region, station?.region_key]);

  if (loadingState === 'loading') {
    return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>;
  }

  if (loadingState === 'error' || !station) {
    return (
      <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
        {t('pages.rescueStations.detail.loadFailed')}
      </div>
    );
  }

  const photoUrls = station.photos?.map((photo) => photo.image_url) ?? [];
  const mapAvailable = station.map_lat != null && station.map_lng != null;
  const navigateUrl = mapAvailable
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${station.map_lat},${station.map_lng}`)}`
    : station.address?.trim()
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(station.address)}`
      : null;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href={buildPublicPath(locale, 'rescueStations')}
          className="text-sm font-medium text-primary hover:underline">
          {t('pages.rescueStations.detail.backToList')}
        </Link>
        <h1 className="text-3xl font-bold">{station.name}</h1>
        {regionLabel ? <p className="text-sm text-muted-foreground">{regionLabel}</p> : null}
      </div>

      <div className="flex flex-wrap gap-2">
        {station.phone ? (
          <Button asChild variant="default" size="sm">
            <a href={`tel:${station.phone}`}>
              <Phone className="mr-1 h-4 w-4" />
              {t('pages.rescueStations.detail.call')}
            </a>
          </Button>
        ) : null}
        {station.email ? <RescueStationEmailReveal email={station.email} mode="actions" /> : null}
        {station.website_url ? (
          <Button asChild variant="outline" size="sm">
            <a href={station.website_url} target="_blank" rel="noreferrer">
              <Globe className="mr-1 h-4 w-4" />
              {t('pages.rescueStations.detail.website')}
            </a>
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('pages.rescueStations.detail.infoTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {station.station_type ? (
              <div>
                <p className="font-medium">{t('forms.rescueStations.stationType')}</p>
                <p className="text-muted-foreground">{station.station_type}</p>
              </div>
            ) : null}
            {station.address ? (
              <div>
                <p className="font-medium">{t('forms.rescueStations.address')}</p>
                <p className="text-muted-foreground">{station.address}</p>
              </div>
            ) : null}
            {station.coverage_area ? (
              <div>
                <p className="font-medium">{t('forms.rescueStations.coverageArea')}</p>
                <p className="text-muted-foreground">{station.coverage_area}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('pages.rescueStations.detail.mapTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {mapAvailable ? (
              <div className="overflow-hidden rounded-lg border">
                <iframe
                  title={t('pages.rescueStations.detail.mapTitle')}
                  src={buildOsmEmbedUrl(station.map_lat as number, station.map_lng as number)}
                  className="h-64 w-full"
                  loading="lazy"
                  sandbox="allow-scripts allow-popups"
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('pages.rescueStations.detail.mapUnavailable')}</p>
            )}
            {station.map_label ? <p className="text-sm text-muted-foreground">{station.map_label}</p> : null}
            {navigateUrl ? (
              <Button asChild variant="outline" size="sm">
                <a
                  href={navigateUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t('pages.rescueStations.detail.navigateAria', { name: station.name })}>
                  <Navigation className="mr-1 h-4 w-4" />
                  {t('pages.rescueStations.detail.navigate')}
                </a>
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">{t('pages.rescueStations.detail.navigateUnavailable')}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {photoUrls.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('pages.rescueStations.detail.galleryTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <AnimalPhotoGallery photoUrls={photoUrls} alt={station.name} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
