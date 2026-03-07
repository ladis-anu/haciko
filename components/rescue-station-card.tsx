'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import type { RescueStationListItem } from '#shared/types';
import { RescueStationEmailReveal } from '@/components/rescue-station-email-reveal';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { buildRescueStationDetailPath } from '@/lib/animal-routes';
import { cn } from '@/lib/utils';

export interface RescueStationCardProps {
  distanceKm?: number | null;
  isClosest?: boolean;
  regionLabel: string;
  station: RescueStationListItem;
}

export function RescueStationCard({
  station,
  regionLabel,
  isClosest = false,
  distanceKm = null,
}: RescueStationCardProps) {
  const t = useTranslations();
  const locale = useLocale();

  const href = buildRescueStationDetailPath(locale, station.slug);
  const title = station.name.trim().length > 0 ? station.name.trim() : t('common.notProvided');

  return (
    <Card
      data-closest={isClosest ? 'true' : undefined}
      className={cn(
        'overflow-hidden border',
        isClosest ? 'border-primary ring-1 ring-primary/40 shadow-md shadow-primary/20' : '',
      )}>
      <Link href={href} className="block">
        <div className="relative aspect-[16/10] w-full bg-muted">
          {station.cover_image_url ? (
            <img src={station.cover_image_url} alt={title} className="h-full w-full object-cover" loading="lazy" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-tussock-50 to-tussock-200" />
          )}
        </div>
      </Link>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-xl">
            <Link href={href} className="hover:underline">
              {title}
            </Link>
          </CardTitle>
          {isClosest ? (
            <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
              {t('pages.rescueStations.list.closestBadge')}
              <span className="sr-only">{t('pages.rescueStations.list.closestBorderLabel')}</span>
            </span>
          ) : null}
        </div>
        <CardDescription>{regionLabel}</CardDescription>
        {isClosest && distanceKm != null ? (
          <p className="text-xs text-muted-foreground">
            {t('pages.rescueStations.list.closestDistance', {
              distanceKm: distanceKm.toFixed(distanceKm < 10 ? 1 : 0),
            })}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-muted-foreground">
        {station.address ? <p>{station.address}</p> : null}
        {station.phone ? <p>{station.phone}</p> : null}
        {station.email ? <RescueStationEmailReveal email={station.email} mode="inline" /> : null}
        <Button asChild variant="outline" size="sm" className="w-full">
          <Link href={href}>{t('pages.rescueStations.viewDetail')}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
