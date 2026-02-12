'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatAnimalColorLabel } from '@/lib/animal-colors';
import { cn } from '@/lib/utils';

export interface AnimalListItem {
  id: number;
  name?: string | null;
  animal_type: string;
  event_type: 'lost' | 'found';
  status?: string | null;
  last_seen?: string | null;
  photo_url?: string | null;
  city?: string | null;
  gender?: string | null;
  size?: string | null;
  color?: string | null;
  breed_id?: number | null;
  region_id?: number | null;
  district_id?: number | null;
  reward?: number | string | null;
}

export function AnimalCard({ animal }: { animal: AnimalListItem }) {
  const t = useTranslations();
  const locale = useLocale();

  const title = animal.name?.trim() ? animal.name : t('common.notProvided');
  const href = `/${locale}/animal/${animal.id}`;
  const lastSeen = animal.last_seen ? new Date(animal.last_seen) : null;
  const isSaved = animal.status === 'saved';
  const listingStatusLabel = isSaved ? t('animal.listingStatus.saved') : t('animal.listingStatus.lost');
  const typeKey = animal.animal_type as 'dog' | 'cat' | 'bird' | 'other';
  const translatedType = ((): string => {
    const key = `animal.types.${typeKey}` as const;
    try {
      return t(key);
    } catch {
      return animal.animal_type;
    }
  })();
  const numericReward =
    typeof animal.reward === 'number'
      ? animal.reward
      : typeof animal.reward === 'string'
        ? Number(animal.reward)
        : Number.NaN;
  const rewardLabel =
    Number.isFinite(numericReward) && numericReward > 0
      ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(numericReward)} CZK`
      : null;
  const translatedColor = formatAnimalColorLabel(animal.color, (key) => t(key as never));
  const displayColor = translatedColor ?? (animal.color?.trim() ? animal.color.trim() : null);

  return (
    <Card className={cn('overflow-hidden', isSaved && 'opacity-70')}>
      <Link href={href} className="block">
        <div className="relative aspect-[4/3] w-full bg-muted">
          <div className="absolute left-2 top-2 z-10">
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-xs font-medium text-white shadow-sm',
                isSaved ? 'bg-emerald-600/90' : 'bg-rose-600/90',
              )}>
              {listingStatusLabel}
            </span>
          </div>
          {animal.photo_url ? (
            // Use <img> to avoid Next Image remotePatterns setup for Supabase public URLs.
            // If you want Next/Image optimization later, we can whitelist the Supabase host in next.config.ts.
            <img src={animal.photo_url} alt={title} className="h-full w-full object-cover" loading="lazy" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-tussock-50 to-tussock-200" />
          )}
        </div>
      </Link>
      <CardHeader className="gap-1">
        <CardTitle className="text-lg">
          <Link href={href} className="hover:underline">
            {title}
          </Link>
        </CardTitle>
        <CardDescription>
          {translatedType}
          {animal.city ? ` · ${animal.city}` : null}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-2 text-sm text-muted-foreground">
          <div>
            {t('animal.lastSeen')}: {lastSeen ? lastSeen.toLocaleDateString() : t('common.notProvided')}
          </div>
          {rewardLabel ? (
            <div>
              {t('animal.reward.label')}: {rewardLabel}
            </div>
          ) : null}
          {(animal.gender || animal.size || animal.color) && (
            <div className="flex flex-wrap gap-1">
              {animal.gender && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  {t(`animal.genders.${animal.gender}`)}
                </span>
              )}
              {animal.size && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  {t(`animal.sizes.${animal.size}`)}
                </span>
              )}
              {displayColor && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{displayColor}</span>
              )}
            </div>
          )}
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href={href}>{t('animal.viewDetails')}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
