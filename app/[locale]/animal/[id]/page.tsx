import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { AnimalContactDialog } from '@/components/animal-contact-dialog';
import { AnimalPhotoGallery } from '@/components/animal-photo-gallery';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface PageProps {
  // Next.js 16 can provide dynamic params as an async value in Server Components.
  params: Promise<{ id: string; locale: string }>;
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
  photo_urls: Array<string> | null;
  photo_url: string | null;
}

function parsePossiblyDateOnly(value: string): Date {
  if (/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00`);
  }
  return new Date(value);
}

export default async function AnimalDetailPage({ params }: PageProps) {
  const { id, locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <p className="text-sm text-muted-foreground">{t('system.supabaseNotConfigured')}</p>;
  }

  const numericId = Number(id);
  if (!Number.isFinite(numericId)) {
    notFound();
  }

  const selectBase =
    'id,name,animal_type,event_type,status,last_seen,event_date,breed_id,gender,color,age,size,region_id,district_id,city,street,zip,full_name,email,phone,photo_url';

  // Backward compatible: if `photo_urls` column isn't deployed yet, fall back to a base select.
  let data: unknown = null;
  let error: unknown = null;
  ({ data, error } = await supabase.from('animal').select(`${selectBase},photo_urls`).eq('id', numericId).single());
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
  const dateFormatter = new Intl.DateTimeFormat(locale);

  const eventDate = animal.event_date ? parsePossiblyDateOnly(animal.event_date) : null;
  const lastSeen = animal.last_seen ? parsePossiblyDateOnly(animal.last_seen) : null;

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
    const { data, error: viewerError } = await supabase.auth.getUser();
    // Logging out (or visiting while logged out) can yield AuthSessionMissingError; it's expected noise.
    if (viewerError && !isAuthSessionMissingError(viewerError)) {
      console.error(viewerError);
    }
    viewerId = data.user?.id ?? null;
  } catch (error) {
    // If there is no session, Supabase auth can throw depending on configuration.
    if (!isAuthSessionMissingError(error)) {
      console.error(error);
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

  return (
    <div className="mx-auto max-w-3xl space-y-6">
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

      {animal.photo_urls?.length ? (
        <AnimalPhotoGallery photoUrls={animal.photo_urls} alt={animal.name ?? t('pages.animal.photoAltFallback')} />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="relative aspect-[16/9] w-full bg-muted">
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

      <Card>
        <CardHeader>
          <CardTitle>{t('form.report.animalInfo')}</CardTitle>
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
            <span className="font-medium">{t('form.fields.breed_id')}:</span> {breedName ?? t('common.notProvided')}
          </div>
          <div>
            <span className="font-medium">{t('form.fields.gender')}:</span>{' '}
            {translatedGender ?? t('common.notProvided')}
          </div>
          <div>
            <span className="font-medium">{t('form.fields.size')}:</span> {translatedSize ?? t('common.notProvided')}
          </div>
          <div>
            <span className="font-medium">{t('form.fields.color')}:</span>{' '}
            {animal.color?.trim() ? animal.color.trim() : t('common.notProvided')}
          </div>
          <div>
            <span className="font-medium">{t('form.fields.age')}:</span>{' '}
            {animal.age != null ? String(animal.age) : t('common.notProvided')}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('pages.animal.location')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div>
            <span className="font-medium">{t('form.fields.region_id')}:</span> {regionName ?? t('common.notProvided')}
          </div>
          <div>
            <span className="font-medium">{t('form.fields.district_id')}:</span>{' '}
            {districtName ?? t('common.notProvided')}
          </div>
          <div>
            <span className="font-medium">{t('form.fields.city')}:</span>{' '}
            {animal.city?.trim() ? animal.city.trim() : t('common.notProvided')}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
