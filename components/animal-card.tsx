'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Check, MapPin, Mars, Venus } from 'lucide-react';

import type { PaymentStatus, PromotionStatus } from '#shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatAnimalColorLabel } from '@/lib/animal-colors';
import { promotionUiStatusClassName, resolvePromotionUiStatus } from '@/lib/promotion-ui';
import { buildAnimalDetailPath } from '@/lib/animal-routes';
import { cn } from '@/lib/utils';

export interface AnimalListItem {
  id: number;
  name?: string | null;
  animal_type: string;
  event_type: 'lost' | 'found';
  status?: string | null;
  promotion_payment_status?: PaymentStatus | null;
  promotion_status?: PromotionStatus | null;
  promotion_end_at?: string | null;
  last_seen?: string | null;
  photo_url?: string | null;
  city?: string | null;
  gender?: string | null;
  size?: string | null;
  color?: string | null;
  breed_id?: number | null;
  breed_name?: string | null;
  region_id?: number | null;
  district_id?: number | null;
  reward?: number | string | null;
}

export function AnimalCard({ animal, interactive = true }: { animal: AnimalListItem; interactive?: boolean }) {
  const t = useTranslations();
  const locale = useLocale();

  const title = animal.name?.trim() ? animal.name : t('common.notProvided');
  const href = buildAnimalDetailPath(locale, animal);
  const lastSeen = animal.last_seen ? new Date(animal.last_seen) : null;
  const promotionEndAt = animal.promotion_end_at ? new Date(animal.promotion_end_at) : null;
  const isSaved = animal.status === 'saved';
  const eventLabel = animal.event_type === 'lost' ? t('animal.events.lost') : t('animal.events.found');
  const eventDateLabel = animal.event_type === 'lost' ? t('form.report.dateOfLoss') : t('form.report.dateOfFinding');
  const promotionUiStatus = resolvePromotionUiStatus(animal.promotion_payment_status, animal.promotion_status);
  const promotionStatusLabel = promotionUiStatus ? t(`animal.promotionStatus.${promotionUiStatus}` as const) : null;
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
  const hasRewardValue =
    animal.reward != null && (typeof animal.reward === 'number' || String(animal.reward).trim().length > 0);
  const hasRewardOffered = hasRewardValue && Number.isFinite(numericReward) && numericReward >= 0;
  const rewardAmountLabel =
    hasRewardOffered && numericReward > 0
      ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(numericReward)} CZK`
      : null;
  const translatedColor = formatAnimalColorLabel(animal.color, (key) => t(key as never));
  const displayColor = translatedColor ?? (animal.color?.trim() ? animal.color.trim() : null);
  const hasGenderChip = animal.gender === 'male' || animal.gender === 'female';
  const subtitleParts = [translatedType];
  if (animal.breed_name?.trim()) {
    subtitleParts.push(animal.breed_name.trim());
  }
  const location = animal.city?.trim() ? animal.city.trim() : null;

  const media = (
    <div className="relative aspect-[4/3] w-full bg-muted">
      <div className="absolute left-2 top-2 z-10 flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-xs font-medium text-white shadow-sm',
            animal.event_type === 'lost' ? 'bg-rose-600/90' : 'bg-sky-600/90',
          )}>
          {eventLabel}
        </span>
        {isSaved ? (
          <span className="rounded-full bg-emerald-600/90 px-2 py-0.5 text-xs font-medium text-white shadow-sm">
            {t('animal.listingStatus.saved')}
          </span>
        ) : null}
      </div>
      {promotionStatusLabel ? (
        <div className="absolute right-2 top-2 z-10">
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium text-white shadow-sm',
              promotionUiStatus ? promotionUiStatusClassName(promotionUiStatus) : '',
            )}>
            {promotionStatusLabel}
          </span>
        </div>
      ) : null}
      {animal.photo_url ? (
        // Use <img> to avoid Next Image remotePatterns setup for Supabase public URLs.
        // If you want Next/Image optimization later, we can whitelist the Supabase host in next.config.ts.
        <img src={animal.photo_url} alt={title} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="h-full w-full bg-gradient-to-br from-tussock-50 to-tussock-200" />
      )}
    </div>
  );

  return (
    <Card className={cn('overflow-hidden', isSaved && 'opacity-70')}>
      {interactive ? (
        <Link href={href} className="block">
          {media}
        </Link>
      ) : (
        <div className="block">{media}</div>
      )}
      <CardHeader className="gap-1">
        <CardTitle className="text-lg">
          {interactive ? (
            <Link href={href} className="hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </CardTitle>
        <CardDescription>{subtitleParts.join(' · ')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex min-w-0 flex-col gap-2 text-sm text-muted-foreground">
          {location && (
            <div className="flex items-center gap-1">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>{location}</span>
            </div>
          )}
          <div>
            {eventDateLabel}: {lastSeen ? lastSeen.toLocaleDateString() : t('common.notProvided')}
          </div>
          {(hasGenderChip || animal.size || displayColor) && (
            <div className="flex flex-wrap gap-1">
              {hasGenderChip && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  {animal.gender === 'male' ? (
                    <Mars className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Venus className="h-3 w-3" aria-hidden="true" />
                  )}
                  {t(`animal.genders.${animal.gender}`)}
                </span>
              )}
              {animal.size && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  {t(`animal.sizes.${animal.size}`)}
                </span>
              )}
              {displayColor && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  {displayColor}
                </span>
              )}
            </div>
          )}
          {promotionUiStatus === 'active' && promotionEndAt ? (
            <div>{t('animal.promotionStatus.activeUntil', { date: promotionEndAt.toLocaleDateString() })}</div>
          ) : null}
          {hasRewardOffered ? (
            <div>
              {t('animal.reward.label')}:{' '}
              {rewardAmountLabel ? (
                rewardAmountLabel
              ) : (
                <span className="inline-flex items-center gap-1 align-middle">
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  {t('animal.reward.yes')}
                </span>
              )}
            </div>
          ) : null}
        </div>
        {interactive ? (
          <Button asChild size="sm" variant="outline" className="w-full">
            <Link href={href}>{t('animal.viewDetails')}</Link>
          </Button>
        ) : (
          <Button size="sm" variant="outline" className="w-full" disabled>
            {t('animal.viewDetails')}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
