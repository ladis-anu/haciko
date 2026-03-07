import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { RescueStationAdminDashboard } from '@/components/rescue-station-admin-dashboard';
import { isReportAdminUser } from '@/lib/report-admin-access';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { buildPublicPath } from '@/lib/animal-routes';

interface PageProps {
  params: Promise<{ locale: string }>;
}

export default async function DashboardRescueStationsPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <p className="text-sm text-muted-foreground">{t('system.supabaseNotConfigured')}</p>;
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    console.error(userError);
  }

  if (!user) {
    redirect(buildPublicPath(locale, 'login'));
  }

  if (!(await isReportAdminUser({ email: user.email, userId: user.id }))) {
    return <p className="text-sm text-rose-700">{t('pages.rescueStations.admin.forbidden')}</p>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t('pages.rescueStations.admin.title')}</h1>
      <p className="text-sm text-muted-foreground">{t('pages.rescueStations.admin.subtitle')}</p>
      <RescueStationAdminDashboard />
    </div>
  );
}
