import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import type { AnimalListItem } from '@/components/animal-card';
import { DashboardAnimalCard } from '@/components/dashboard-animal-card';
import { createSupabaseServerClient } from '@/lib/supabase/server';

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
    redirect(`/${locale}/login`);
  }

  const { data, error } = await supabase
    .from('animal')
    .select('id,name,animal_type,event_type,status,last_seen,photo_url,city,reward')
    .eq('user_id', user.id)
    .order('created', { ascending: false });

  if (error) {
    console.error(error);
    return <p className="text-sm text-rose-600">{t('pages.dashboard.loadFailed')}</p>;
  }

  const animals = (data ?? []) as unknown as AnimalListItem[];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t('pages.dashboard.title')}</h1>
      {animals.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('pages.dashboard.empty')}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {animals.map((animal) => (
            <DashboardAnimalCard key={animal.id} animal={animal} />
          ))}
        </div>
      )}
    </div>
  );
}
