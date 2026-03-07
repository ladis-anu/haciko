import { notFound, redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { AnimalReportForm } from '@/components/animal-report-form';
import type { AnimalReportInitialValues } from '@/components/animal-report-form';
import { toDateInputValue } from '@/lib/date';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { buildPublicPath } from '@/lib/animal-routes';

interface PageProps {
  params: Promise<{ id: string; locale: string }>;
}

export default async function EditAnimalPage({ params }: PageProps) {
  const { id, locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <p className="text-sm text-muted-foreground">{t('system.supabaseNotConfigured')}</p>;
  }

  const isAuthSessionMissingError = (err: unknown): boolean => {
    if (!err || typeof err !== 'object') {
      return false;
    }
    const name = 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
    const message = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
    return name.includes('AuthSessionMissingError') || message.includes('Auth session missing');
  };

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError && !isAuthSessionMissingError(userError)) {
    console.error(userError);
  }
  if (!user) {
    redirect(buildPublicPath(locale, 'login'));
  }

  const numericId = Number(id);
  if (!Number.isFinite(numericId)) {
    notFound();
  }

  const { data, error } = await supabase.from('animal').select('*').eq('id', numericId).eq('user_id', user.id).single();
  if (error) {
    console.error(error);
    notFound();
  }
  if (!data) {
    notFound();
  }

  const parsedReward =
    data.reward == null
      ? null
      : typeof data.reward === 'number'
        ? data.reward
        : Number.isFinite(Number(data.reward))
          ? Number(data.reward)
          : null;

  const initialValues: Partial<AnimalReportInitialValues> = {
    age: (data.age as number | null) ?? null,
    animal_type: (data.animal_type as 'dog' | 'cat' | 'bird' | 'other') ?? 'dog',
    breed_id: (data.breed_id as number | null) ?? null,
    city: (data.city as string | null) ?? '',
    color: (data.color as string | null) ?? '',
    district_id: (data.district_id as number | null) ?? null,
    email: (data.email as string | null) ?? '',
    event_date: toDateInputValue(data.event_date as string | null),
    event_type: (data.event_type as 'lost' | 'found') ?? 'lost',
    full_name: (data.full_name as string | null) ?? '',
    gender: (data.gender as 'male' | 'female' | 'unknown' | null) ?? 'unknown',
    name: (data.name as string | null) ?? '',
    phone: (data.phone as string | null) ?? '',
    additional_comment: (data.additional_comment as string | null) ?? '',
    photo_url: (data.photo_url as string | null) ?? null,
    photo_urls: (data.photo_urls as Array<string> | null) ?? null,
    region_id: (data.region_id as number | null) ?? null,
    reward: parsedReward,
    size: (data.size as 'tiny' | 'small' | 'medium' | 'large' | null) ?? 'medium',
    status: (data.status as string | null) ?? null,
    street: (data.street as string | null) ?? '',
    zip: (data.zip as string | null) ?? '',
  };

  return <AnimalReportForm mode="edit" animalId={numericId} initialValues={initialValues} />;
}
