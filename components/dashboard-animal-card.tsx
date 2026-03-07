'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Mars, Palette, Ruler, Venus } from 'lucide-react';

import type { AnimalListItem } from '@/components/animal-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatAnimalColorLabel } from '@/lib/animal-colors';
import { promotionUiStatusClassName, resolvePromotionUiStatus } from '@/lib/promotion-ui';
import { buildAnimalDetailPath } from '@/lib/animal-routes';
import { cn } from '@/lib/utils';

export function DashboardAnimalCard({ animal }: { animal: AnimalListItem }) {
  const t = useTranslations();
  const locale = useLocale();

  const title = animal.name?.trim() ? animal.name : t('common.notProvided');
  const detailHref = buildAnimalDetailPath(locale, animal);
  const editHref = `/${locale}/dashboard/animal/${animal.id}/edit`;
  const lastSeen = animal.last_seen ? new Date(animal.last_seen) : null;
  const promotionEndAt = animal.promotion_end_at ? new Date(animal.promotion_end_at) : null;
  const isSaved = animal.status === 'saved';
  const listingStatusLabel = isSaved ? t('animal.listingStatus.saved') : t('animal.listingStatus.lost');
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
  const translatedColor = formatAnimalColorLabel(animal.color, (key) => t(key as never));
  const displayColor = translatedColor ?? (animal.color?.trim() ? animal.color.trim() : null);
  const hasGenderChip = animal.gender === 'male' || animal.gender === 'female';
  const subtitleParts = [translatedType];
  if (animal.breed_name?.trim()) {
    subtitleParts.push(animal.breed_name.trim());
  }
  if (animal.city?.trim()) {
    subtitleParts.push(animal.city.trim());
  }

  return (
    <Card className={cn('overflow-hidden', isSaved && 'opacity-70')}>
      <Link href={detailHref} className="block">
        <div className="relative aspect-[4/3] w-full bg-muted">
          {animal.photo_url ? (
            <>
              <div className="absolute left-2 top-2 z-10">
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-medium text-white shadow-sm',
                    isSaved ? 'bg-emerald-600/90' : 'bg-rose-600/90',
                  )}>
                  {listingStatusLabel}
                </span>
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
              <img src={animal.photo_url} alt={title} className="h-full w-full object-cover" loading="lazy" />
            </>
          ) : (
            <>
              <div className="absolute left-2 top-2 z-10">
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-medium text-white shadow-sm',
                    isSaved ? 'bg-emerald-600/90' : 'bg-rose-600/90',
                  )}>
                  {listingStatusLabel}
                </span>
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
              <div className="h-full w-full bg-gradient-to-br from-tussock-50 to-tussock-200" />
            </>
          )}
        </div>
      </Link>
      <CardHeader className="gap-1">
        <CardTitle className="text-lg">
          <Link href={detailHref} className="hover:underline">
            {title}
          </Link>
        </CardTitle>
        <CardDescription>{subtitleParts.join(' · ')}</CardDescription>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-2 text-sm text-muted-foreground">
          <div>
            {t('animal.lastSeen')}: {lastSeen ? lastSeen.toLocaleDateString() : t('common.notProvided')}
          </div>
          {promotionUiStatus === 'active' && promotionEndAt ? (
            <div>{t('animal.promotionStatus.activeUntil', { date: promotionEndAt.toLocaleDateString() })}</div>
          ) : null}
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
                  <Ruler className="h-3 w-3" aria-hidden="true" />
                  {t(`animal.sizes.${animal.size}`)}
                </span>
              )}
              {displayColor && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  <Palette className="h-3 w-3" aria-hidden="true" />
                  {displayColor}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href={detailHref}>{t('animal.viewDetails')}</Link>
          </Button>
          <Button asChild size="sm">
            <Link href={editHref}>{t('common.edit')}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
