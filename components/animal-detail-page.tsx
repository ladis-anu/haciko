import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Check, MapPin, PawPrint, User } from 'lucide-react';

import { AnimalCard } from '@/components/animal-card';
import type { AnimalListItem } from '@/components/animal-card';
import { AnimalContactDialog } from '@/components/animal-contact-dialog';
import { AnimalPhotoGallery } from '@/components/animal-photo-gallery';
import { ANIMAL_CARD_SELECT_WITH_LOCATION_IDS, mapAnimalCardRows } from '@/components/animal-filters/supabase-query';
import { MaskedContactField } from '@/components/masked-contact-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { buildAnimalDetailPath, buildAnimalDetailSlug, extractAnimalIdFromDetailSlug } from '@/lib/animal-routes';
import { formatAnimalColorLabel } from '@/lib/animal-colors';
import { resolvePromotionUiStatus } from '@/lib/promotion-ui';
import { buildAbsoluteUrl } from '@/lib/site-url';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface AnimalDetailPageProps {
  locale: string;
  routeSlug: string;
}

interface AnimalSeoRow {
  animal_type: string;
  city: string | null;
  event_type: 'lost' | 'found';
  id: number;
  name: string | null;
}

interface AnimalRow {
  id: number;
  name: string | null;
  animal_type: string;
  event_type: 'lost' | 'found';
  status: string | null;
  last_seen: string | null;
  event_date: string | null;
  breed_id: number | null;
  gender: string | null;
  color: string | null;
  age: number | null;
  size: string | null;
  region_id: number | null;
  district_id: number | null;
  city: string | null;
  street: string | null;
  zip: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  additional_comment?: string | null;
  reward?: number | string | null;
  photo_urls: Array<string> | null;
  photo_url: string | null;
  created: string | null;
}

interface PromotionRow {
  end_at: string | null;
  payment_status: string | null;
  promotion_status: string | null;
}

function parsePossiblyDateOnly(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00`);
  }
  return new Date(value);
}

async function loadAnimalSeoRow(numericId: number): Promise<AnimalSeoRow | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from('animal')
    .select('id,name,animal_type,event_type,city')
    .eq('id', numericId)
    .maybeSingle();

  if (error || !data) {
    if (error) {
      console.error(error);
    }
    return null;
  }

  return {
    animal_type: (data.animal_type as string | null) ?? 'other',
    city: (data.city as string | null) ?? null,
    event_type: ((data.event_type as 'lost' | 'found' | null) ?? 'lost') as 'lost' | 'found',
    id: (data.id as number | null) ?? numericId,
    name: (data.name as string | null) ?? null,
  };
}

export async function generateAnimalDetailMetadata({ locale, routeSlug }: AnimalDetailPageProps): Promise<Metadata> {
  setRequestLocale(locale);
  const t = await getTranslations();
  const numericId = extractAnimalIdFromDetailSlug(routeSlug);
  if (!numericId) {
    return {
      title: t('pages.animal.notFound'),
    };
  }

  const animal = await loadAnimalSeoRow(numericId);
  if (!animal) {
    return {
      title: t('pages.animal.notFound'),
    };
  }

  const currentLocalePath = buildAnimalDetailPath(locale, animal);
  const title = animal.name?.trim() ? `${animal.name.trim()} | Haciko` : `#${animal.id} | Haciko`;

  return {
    alternates: {
      canonical: buildAbsoluteUrl(currentLocalePath),
      languages: {
        cs: buildAbsoluteUrl(buildAnimalDetailPath('cs', animal)),
        en: buildAbsoluteUrl(buildAnimalDetailPath('en', animal)),
      },
    },
    title,
  };
}

export async function AnimalDetailPage({ locale, routeSlug }: AnimalDetailPageProps) {
  setRequestLocale(locale);
  const t = await getTranslations();

  const numericId = extractAnimalIdFromDetailSlug(routeSlug);
  if (!numericId) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <p className="text-sm text-muted-foreground">{t('system.supabaseNotConfigured')}</p>;
  }

  const selectBase =
    'id,name,animal_type,event_type,status,last_seen,event_date,breed_id,gender,color,age,size,region_id,district_id,city,street,zip,full_name,email,phone,reward,photo_url,created';

  let data: unknown = null;
  let error: unknown = null;
  ({ data, error } = await supabase
    .from('animal')
    .select(`${selectBase},photo_urls,additional_comment`)
    .eq('id', numericId)
    .single());

  if (error && typeof error === 'object' && error && 'code' in error && (error as { code?: string }).code === '42703') {
    ({ data, error } = await supabase.from('animal').select(`${selectBase},photo_urls`).eq('id', numericId).single());
  }

  if (error && typeof error === 'object' && error && 'code' in error && (error as { code?: string }).code === '42703') {
    ({ data, error } = await supabase.from('animal').select(selectBase).eq('id', numericId).single());
  }
  if (error) {
    console.error(error);
    notFound();
  }
  if (!data) {
    notFound();
  }

  const row = data as Record<string, unknown>;
  const animal: AnimalRow = {
    ...(row as unknown as Omit<AnimalRow, 'photo_urls'>),
    photo_urls: (Array.isArray(row.photo_urls) ? (row.photo_urls as string[]) : null) ?? null,
  };
  const canonicalSlug = buildAnimalDetailSlug(locale, animal);
  if (routeSlug !== canonicalSlug) {
    permanentRedirect(buildAnimalDetailPath(locale, animal));
  }

  const dateFormatter = new Intl.DateTimeFormat(locale);

  const eventDate = animal.event_date ? parsePossiblyDateOnly(animal.event_date) : null;
  const lastSeen = animal.last_seen ? parsePossiblyDateOnly(animal.last_seen) : null;
  const createdDate = animal.created ? parsePossiblyDateOnly(animal.created) : null;

  const translatedAnimalType = ((): string => {
    const typeKey = animal.animal_type as 'dog' | 'cat' | 'bird' | 'other';
    const key = `animal.types.${typeKey}` as const;
    try {
      return t(key);
    } catch {
      return animal.animal_type;
    }
  })();

  const translatedGender = ((): string | null => {
    if (!animal.gender) {
      return null;
    }
    const key = `animal.genders.${animal.gender}` as const;
    try {
      return t(key);
    } catch {
      return animal.gender;
    }
  })();

  const translatedSize = ((): string | null => {
    if (!animal.size) {
      return null;
    }
    const key = `animal.sizes.${animal.size}` as const;
    try {
      return t(key);
    } catch {
      return animal.size;
    }
  })();
  const translatedColor = formatAnimalColorLabel(animal.color, t);
  const numericReward =
    typeof animal.reward === 'number'
      ? animal.reward
      : typeof animal.reward === 'string'
        ? Number(animal.reward)
        : Number.NaN;
  const hasRewardValue =
    animal.reward != null && (typeof animal.reward === 'number' || String(animal.reward).trim().length > 0);
  const hasRewardOffered = hasRewardValue && Number.isFinite(numericReward) && numericReward >= 0;
  const rewardAmountText =
    hasRewardOffered && numericReward > 0
      ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(numericReward)} CZK`
      : null;

  const [{ data: breedRow }, { data: regionRow }, { data: districtRow }] = await Promise.all([
    animal.breed_id
      ? supabase.from('breed').select('name').eq('id', animal.breed_id).single()
      : Promise.resolve({ data: null }),
    animal.region_id
      ? supabase.from('region').select('name').eq('id', animal.region_id).single()
      : Promise.resolve({ data: null }),
    animal.district_id
      ? supabase.from('district').select('name').eq('id', animal.district_id).single()
      : Promise.resolve({ data: null }),
  ]);

  const breedName = (breedRow?.name as string | undefined) ?? null;
  const regionName = (regionRow?.name as string | undefined) ?? null;
  const districtName = (districtRow?.name as string | undefined) ?? null;

  const title = animal.name?.trim() ? animal.name.trim() : t('common.notProvided');
  const eventTypeLabel = animal.event_type === 'lost' ? t('animal.events.lost') : t('animal.events.found');
  const statusLabelRaw = animal.status?.trim() ? animal.status.trim() : null;
  const listingStatus: 'lost' | 'saved' = statusLabelRaw === 'saved' ? 'saved' : 'lost';
  const listingStatusLabel =
    listingStatus === 'saved' ? t('animal.listingStatus.saved') : t('animal.listingStatus.lost');
  const legacyStatusLabel =
    statusLabelRaw && statusLabelRaw !== 'saved' && statusLabelRaw !== 'lost' ? statusLabelRaw : null;

  let viewerId: string | null = null;
  const isAuthSessionMissingError = (err: unknown): boolean => {
    if (!err || typeof err !== 'object') {
      return false;
    }
    const name = 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
    const message = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
    return name.includes('AuthSessionMissingError') || message.includes('Auth session missing');
  };
  try {
    const { data: viewerData, error: viewerError } = await supabase.auth.getUser();
    if (viewerError && !isAuthSessionMissingError(viewerError)) {
      console.error(viewerError);
    }
    viewerId = viewerData.user?.id ?? null;
  } catch (caughtError) {
    if (!isAuthSessionMissingError(caughtError)) {
      console.error(caughtError);
    }
    viewerId = null;
  }
  let isOwner = false;
  if (viewerId) {
    const { data: ownerRow, error: ownerError } = await supabase
      .from('animal')
      .select('id')
      .eq('id', numericId)
      .eq('user_id', viewerId)
      .maybeSingle();
    if (ownerError) {
      console.error(ownerError);
    }
    isOwner = !!ownerRow;
  }

  let promotion: PromotionRow | null = null;
  if (isOwner) {
    const { data: promotionRow, error: promotionError } = await supabase
      .from('listing_promotions')
      .select('payment_status,promotion_status,end_at')
      .eq('animal_id', numericId)
      .eq('user_id', viewerId)
      .maybeSingle();

    const promotionErrorCode =
      promotionError && typeof promotionError === 'object' && 'code' in promotionError
        ? String((promotionError as { code?: string }).code ?? '')
        : '';
    const isTableMissing =
      promotionErrorCode === '42P01' ||
      promotionErrorCode === 'PGRST205' ||
      (promotionError?.message ?? '').includes('listing_promotions');
    if (promotionError && !isTableMissing) {
      console.error(promotionError);
    } else if (promotionRow) {
      promotion = {
        end_at: (promotionRow.end_at as string | null) ?? null,
        payment_status: (promotionRow.payment_status as string | null) ?? null,
        promotion_status: (promotionRow.promotion_status as string | null) ?? null,
      };
    }
  }

  const promotionUiStatus = resolvePromotionUiStatus(
    (promotion?.payment_status as 'none' | 'checkout_created' | 'paid' | 'failed' | 'expired' | null) ?? null,
    (promotion?.promotion_status as
      | 'none'
      | 'queued'
      | 'launching'
      | 'active'
      | 'stopped_saved'
      | 'completed'
      | 'failed'
      | null) ?? null,
  );
  const promotionStatusLabel = promotionUiStatus ? t(`animal.promotionStatus.${promotionUiStatus}` as const) : null;
  const promotionEndsAt = promotion?.end_at ? parsePossiblyDateOnly(promotion.end_at) : null;

  const canRevealReporterContact = isOwner || listingStatus !== 'saved';

  let relatedAnimals: AnimalListItem[] = [];
  const orConditions: string[] = [];
  if (animal.district_id) orConditions.push(`district_id.eq.${animal.district_id}`);
  if (animal.region_id) orConditions.push(`region_id.eq.${animal.region_id}`);
  if (animal.breed_id) orConditions.push(`breed_id.eq.${animal.breed_id}`);

  let query = supabase
    .from('animal')
    .select(ANIMAL_CARD_SELECT_WITH_LOCATION_IDS)
    .eq('animal_type', animal.animal_type)
    .eq('event_type', animal.event_type)
    .neq('id', numericId)
    .neq('status', 'saved')
    .order('created', { ascending: false });

  if (orConditions.length > 0) {
    query = query.or(orConditions.join(','));
  }

  const { data: relatedData, error: relatedError } = await query.limit(50);

  if (relatedError) {
    console.error(relatedError);
  } else if (relatedData) {
    const typed = mapAnimalCardRows(relatedData);
    const withPriority = typed.map((item) => {
      let score = 0;

      if (animal.district_id && item.district_id === animal.district_id) {
        score += 100;
      }
      if (animal.city && item.city && animal.city.trim().toLowerCase() === item.city.trim().toLowerCase()) {
        score += 80;
      }
      if (animal.region_id && item.region_id === animal.region_id) {
        score += 40;
      }
      if (animal.breed_id && item.breed_id === animal.breed_id) {
        score += 30;
      }

      return { ...item, _priority: -score };
    });
    withPriority.sort((a, b) => a._priority - b._priority);
    relatedAnimals = withPriority.slice(0, 6);
  }

  return (
    <Fragment>
      <div className="mx-auto space-y-6 lg:space-y-0">
        <div className="lg:grid lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-6 lg:self-start">
              {animal.photo_urls?.length ? (
                <AnimalPhotoGallery
                  photoUrls={animal.photo_urls}
                  alt={animal.name ?? t('pages.animal.photoAltFallback')}
                />
              ) : (
                <div className="overflow-hidden rounded-xl border bg-card">
                  <div className="relative aspect-[4/3] w-full bg-muted lg:aspect-[3/4]">
                    {animal.photo_url ? (
                      <img
                        src={animal.photo_url}
                        alt={animal.name ?? t('pages.animal.photoAltFallback')}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-tussock-50 to-tussock-200" />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 space-y-6 lg:col-span-7 lg:mt-0">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <h1 className="text-3xl font-bold">{title}</h1>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                    {eventTypeLabel}
                  </span>
                  <span
                    className={[
                      'rounded-full px-3 py-1 text-xs font-medium text-white',
                      listingStatus === 'saved' ? 'bg-emerald-600/90' : 'bg-rose-600/90',
                    ].join(' ')}>
                    {listingStatusLabel}
                  </span>
                  {legacyStatusLabel ? (
                    <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                      {legacyStatusLabel}
                    </span>
                  ) : null}
                  {promotionStatusLabel ? (
                    <span className="rounded-full bg-sky-600/90 px-3 py-1 text-xs font-medium text-white">
                      {promotionStatusLabel}
                    </span>
                  ) : null}
                </div>
                <div className="space-y-1 text-sm text-muted-foreground">
                  <div>
                    <span className="font-medium text-foreground">
                      {animal.event_type === 'lost' ? t('form.report.dateOfLoss') : t('form.report.dateOfFinding')}:
                    </span>{' '}
                    {eventDate ? dateFormatter.format(eventDate) : t('common.notProvided')}
                  </div>
                  <div>
                    <span className="font-medium text-foreground">{t('pages.animal.lastSeen')}:</span>{' '}
                    {lastSeen ? dateFormatter.format(lastSeen) : t('common.notProvided')}
                  </div>
                  {createdDate ? (
                    <div>
                      <span className="font-medium text-foreground">{t('pages.animal.listedOn')}:</span>{' '}
                      {dateFormatter.format(createdDate)}
                    </div>
                  ) : null}
                  {promotionUiStatus === 'active' && promotionEndsAt ? (
                    <div>
                      <span className="font-medium text-foreground">
                        {t('animal.promotionStatus.activeUntil', { date: dateFormatter.format(promotionEndsAt) })}
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>

              {isOwner ? (
                <Button asChild className="w-full sm:w-auto">
                  <Link href={`/${locale}/dashboard/animal/${numericId}/edit`}>{t('common.edit')}</Link>
                </Button>
              ) : listingStatus !== 'saved' ? (
                <AnimalContactDialog
                  animalId={animal.id}
                  eventType={animal.event_type}
                  reporterFullName={animal.full_name}
                  reporterEmail={animal.email}
                  reporterPhone={animal.phone}
                  street={animal.street}
                  zip={animal.zip}
                />
              ) : null}
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PawPrint className="h-5 w-5" aria-hidden="true" />
                  {t('form.report.animalInfo')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div>
                  <span className="font-medium">{t('form.fields.animal_type')}:</span> {translatedAnimalType}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.name')}:</span>{' '}
                  {animal.name?.trim() ? animal.name.trim() : t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.breed_id')}:</span>{' '}
                  {breedName ?? t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.gender')}:</span>{' '}
                  {translatedGender ?? t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.size')}:</span>{' '}
                  {translatedSize ?? t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.color')}:</span>{' '}
                  {translatedColor ?? t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.age')}:</span>{' '}
                  {animal.age != null ? String(animal.age) : t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.additional_comment')}:</span>{' '}
                  {animal.additional_comment?.trim() ? animal.additional_comment.trim() : t('common.notProvided')}
                </div>
                {hasRewardOffered ? (
                  <div>
                    <span className="font-medium">{t('animal.reward.label')}:</span>{' '}
                    {rewardAmountText ? (
                      rewardAmountText
                    ) : (
                      <span className="inline-flex items-center gap-1 align-middle">
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        {t('animal.reward.yes')}
                      </span>
                    )}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="h-5 w-5" aria-hidden="true" />
                  {animal.event_type === 'lost' ? t('pages.animal.locationLost') : t('pages.animal.locationFound')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div>
                  <span className="font-medium">{t('form.fields.region_id')}:</span>{' '}
                  {regionName ?? t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.district_id')}:</span>{' '}
                  {districtName ?? t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.city')}:</span>{' '}
                  {animal.city?.trim() ? animal.city.trim() : t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.street')}:</span>{' '}
                  {animal.street?.trim() ? animal.street.trim() : t('common.notProvided')}
                </div>
                <div>
                  <span className="font-medium">{t('form.fields.zip')}:</span>{' '}
                  {animal.zip?.trim() ? animal.zip.trim() : t('common.notProvided')}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" aria-hidden="true" />
                  {animal.event_type === 'lost'
                    ? t('form.report.contactInfoOwner')
                    : t('form.report.contactInfoFinder')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div>
                  <span className="font-medium">{t('form.fields.full_name')}:</span>{' '}
                  {animal.full_name?.trim() ? animal.full_name.trim() : t('common.notProvided')}
                </div>
                {canRevealReporterContact ? (
                  <Fragment>
                    <MaskedContactField
                      label={t('form.fields.email')}
                      value={animal.email}
                      type="email"
                      copyLabel={t('pages.animal.contactDialog.copyEmail')}
                      copiedLabel={t('pages.animal.contactDialog.copied')}
                    />
                    <MaskedContactField
                      label={t('form.fields.phone')}
                      value={animal.phone}
                      type="phone"
                      copyLabel={t('pages.animal.contactDialog.copyPhone')}
                      copiedLabel={t('pages.animal.contactDialog.copied')}
                    />
                  </Fragment>
                ) : null}
                {!isOwner && canRevealReporterContact ? (
                  <div className="pt-3">
                    <AnimalContactDialog
                      animalId={animal.id}
                      eventType={animal.event_type}
                      reporterFullName={animal.full_name}
                      reporterEmail={animal.email}
                      reporterPhone={animal.phone}
                      street={animal.street}
                      zip={animal.zip}
                      triggerLabel={
                        animal.event_type === 'lost' ? t('pages.animal.contactOwner') : t('pages.animal.contactFinder')
                      }
                    />
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {relatedAnimals.length > 0 ? (
        <div className="mt-24 space-y-4">
          <h2 className="mx-auto text-xl font-semibold">{t('pages.animal.relatedAnimals')}</h2>
          <div className="mx-auto grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relatedAnimals.map((related) => (
              <AnimalCard key={related.id} animal={related} />
            ))}
          </div>
        </div>
      ) : null}
    </Fragment>
  );
}
