import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { isReportAdminUser } from '@/lib/report-admin-access';

import type { AnimalListItem } from '@/components/animal-card';
import { ANIMAL_CARD_SELECT, mapAnimalCardRows } from '@/components/animal-filters/supabase-query';
import { DashboardAnimalCard } from '@/components/dashboard-animal-card';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { buildPublicPath } from '@/lib/animal-routes';

interface PageProps {
  params: Promise<{ locale: string }>;
}

export default async function DashboardPage({ params }: PageProps) {
  const { locale } = await params;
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

  const { data, error } = await supabase
    .from('animal')
    .select(ANIMAL_CARD_SELECT)
    .eq('user_id', user.id)
    .order('created', { ascending: false });

  if (error) {
    console.error(error);
    return <p className="text-sm text-rose-600">{t('pages.dashboard.loadFailed')}</p>;
  }

  const animals = mapAnimalCardRows(data);
  const animalIds = animals.map((animal) => animal.id);
  let promotionsByAnimalId = new Map<
    number,
    { end_at: string | null; payment_status: string | null; promotion_status: string | null }
  >();

  if (animalIds.length > 0) {
    const { data: promotionRows, error: promotionError } = await supabase
      .from('listing_promotions')
      .select('animal_id,payment_status,promotion_status,end_at')
      .in('animal_id', animalIds)
      .eq('user_id', user.id);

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
    } else if (promotionRows) {
      promotionsByAnimalId = new Map(
        promotionRows.map((row) => [
          Number(row.animal_id),
          {
            end_at: (row.end_at as string | null) ?? null,
            payment_status: (row.payment_status as string | null) ?? null,
            promotion_status: (row.promotion_status as string | null) ?? null,
          },
        ]),
      );
    }
  }

  const animalsWithPromotion = animals.map((animal) => {
    const promotion = promotionsByAnimalId.get(animal.id);
    return {
      ...animal,
      promotion_end_at: promotion?.end_at ?? null,
      promotion_payment_status: (promotion?.payment_status as AnimalListItem['promotion_payment_status']) ?? null,
      promotion_status: (promotion?.promotion_status as AnimalListItem['promotion_status']) ?? null,
    };
  });

  const isReportAdmin = await isReportAdminUser({ email: user.email, userId: user.id });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t('pages.dashboard.title')}</h1>
        {isReportAdmin ? (
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/${locale}/dashboard/rescue-stations`}>{t('pages.rescueStations.admin.title')}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/${locale}/dashboard/ai-matching`}>{t('pages.dashboardAi.openAdmin')}</Link>
            </Button>
          </div>
        ) : null}
      </div>
      {animals.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('pages.dashboard.empty')}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {animalsWithPromotion.map((animal) => (
            <DashboardAnimalCard key={animal.id} animal={animal} />
          ))}
        </div>
      )}
    </div>
  );
}
