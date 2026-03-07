'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import type { RescueStationListItem, RescueStationRegion } from '#shared/types';
import { RescueStationCard } from '@/components/rescue-station-card';
import { RescueStationsRegionFilter } from '@/components/rescue-stations-region-filter';
import { findNearestRescueStation, isValidCoordinates } from '@/lib/rescue-stations/geo';
import type { GeoCoordinates } from '@/lib/rescue-stations/geo';
import { Button } from '@/components/ui/button';
import { buildRescueStationRegisterPath } from '@/lib/animal-routes';

interface ListResponse {
  ip_location?: { lat: number; lng: number } | null;
  regions: RescueStationRegion[];
  stations: RescueStationListItem[];
}

export default function RescueStationsPage() {
  const t = useTranslations();
  const locale = useLocale();
  const searchParams = useSearchParams();

  const selectedRegion = searchParams.get('region');

  const [regions, setRegions] = useState<RescueStationRegion[]>([]);
  const [stations, setStations] = useState<RescueStationListItem[]>([]);
  const [ipLocation, setIpLocation] = useState<GeoCoordinates | null>(null);
  const [userLocation, setUserLocation] = useState<GeoCoordinates | null>(null);
  const [locationSource, setLocationSource] = useState<'browser' | 'ip' | 'none'>('none');
  const [isRequestingLocation, setIsRequestingLocation] = useState(false);
  const [loadingState, setLoadingState] = useState<'loading' | 'success' | 'error'>('loading');
  const autoBrowserLocationAttemptedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoadingState('loading');
      try {
        const query = selectedRegion ? `?region=${encodeURIComponent(selectedRegion)}` : '';
        const response = await fetch(`/api/rescue-stations${query}`);
        if (!response.ok) {
          throw new Error(`Failed to load rescue stations (${response.status})`);
        }

        const json = (await response.json()) as ListResponse;
        if (cancelled) {
          return;
        }

        setRegions(Array.isArray(json.regions) ? json.regions : []);
        setStations(Array.isArray(json.stations) ? json.stations : []);
        setIpLocation(isValidCoordinates(json.ip_location) ? json.ip_location : null);
        setLoadingState('success');
      } catch (error) {
        console.error('Failed to load rescue stations:', error);
        if (!cancelled) {
          setLoadingState('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedRegion]);

  const applyFallbackLocation = useCallback(() => {
    if (ipLocation && locationSource !== 'browser') {
      setUserLocation((currentLocation) => currentLocation ?? ipLocation);
      setLocationSource((currentSource) => (currentSource === 'browser' ? currentSource : 'ip'));
      return;
    }

    if (!ipLocation && locationSource !== 'browser') {
      setLocationSource((currentSource) => {
        if (currentSource === 'browser') {
          return currentSource;
        }
        return 'none';
      });
    }
  }, [ipLocation, locationSource]);

  const requestBrowserGeolocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      applyFallbackLocation();
      return;
    }

    setIsRequestingLocation(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsRequestingLocation(false);
        const coords = position.coords;
        if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) {
          applyFallbackLocation();
          return;
        }
        setUserLocation({ lat: coords.latitude, lng: coords.longitude });
        setLocationSource('browser');
      },
      () => {
        setIsRequestingLocation(false);
        // Geolocation failure (denied/unavailable/timeout) is expected in many browsers.
        // Fall back to IP-derived location when available.
        applyFallbackLocation();
      },
      {
        enableHighAccuracy: false,
        maximumAge: 300_000,
        timeout: 6_000,
      },
    );
  }, [applyFallbackLocation]);

  useEffect(() => {
    if (loadingState !== 'success') {
      return;
    }

    applyFallbackLocation();

    if (autoBrowserLocationAttemptedRef.current) {
      return;
    }
    autoBrowserLocationAttemptedRef.current = true;
    requestBrowserGeolocation();
  }, [applyFallbackLocation, loadingState, requestBrowserGeolocation]);

  const regionLabelByKey = useMemo(() => {
    const labels: Record<string, string> = {};
    for (const region of regions) {
      labels[region.key] = locale === 'cs' ? region.name_cs : region.name_en;
    }
    return labels;
  }, [locale, regions]);

  const closestStation = useMemo(() => findNearestRescueStation(stations, userLocation), [stations, userLocation]);

  const requestLocationFromUserGesture = () => {
    requestBrowserGeolocation();
  };

  const visibleStations = useMemo(() => {
    if (!closestStation) {
      return stations;
    }

    const ordered: RescueStationListItem[] = [];
    let nearest: RescueStationListItem | null = null;

    for (const station of stations) {
      if (station.id === closestStation.station.id) {
        nearest = station;
      } else {
        ordered.push(station);
      }
    }

    if (!nearest) {
      return stations;
    }

    return [nearest, ...ordered];
  }, [closestStation, stations]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t('pages.rescueStations.list.title')}</h1>
        <Button asChild>
          <Link href={buildRescueStationRegisterPath(locale)}>{t('pages.rescueStations.list.registerCta')}</Link>
        </Button>
      </div>

      <p className="text-sm text-muted-foreground">{t('pages.rescueStations.list.subtitle')}</p>

      <RescueStationsRegionFilter regions={regions} value={selectedRegion} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        {closestStation && locationSource !== 'none' ? (
          <p className="text-sm text-muted-foreground">
            {locationSource === 'browser'
              ? t('pages.rescueStations.list.closestSourceBrowser')
              : t('pages.rescueStations.list.closestSourceIp')}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">{t('pages.rescueStations.list.closestUnavailable')}</p>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={requestLocationFromUserGesture}
          disabled={isRequestingLocation}>
          {isRequestingLocation
            ? t('pages.rescueStations.list.locating')
            : t('pages.rescueStations.list.useMyLocation')}
        </Button>
      </div>

      {loadingState === 'loading' ? <p className="text-sm text-muted-foreground">{t('common.loading')}</p> : null}

      {loadingState === 'error' ? (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {t('pages.rescueStations.list.loadFailed')}
        </div>
      ) : null}

      {loadingState === 'success' ? (
        stations.length === 0 ? (
          <div className="rounded-md border border-muted bg-muted/50 p-8 text-sm text-muted-foreground">
            {t('pages.rescueStations.list.empty')}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleStations.map((station) => (
              <RescueStationCard
                key={station.id}
                distanceKm={closestStation?.station.id === station.id ? closestStation.distanceKm : null}
                isClosest={closestStation?.station.id === station.id}
                station={station}
                regionLabel={regionLabelByKey[station.region_key] ?? station.region_key}
              />
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
