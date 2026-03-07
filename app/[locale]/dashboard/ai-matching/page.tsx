import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { ReportAdminDashboard } from '@/components/report-admin-dashboard';
import { isReportAdminUser } from '@/lib/report-admin-access';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { buildPublicPath } from '@/lib/animal-routes';

interface SummaryResponse {
  generatedAt: string;
  rangeDays: number;
  compareDays?: number;
  totals: {
    analysisCompleted: number;
    analysisSessions: number;
    feedbackCount: number;
    matchOpened: number;
    nearExactShown: number;
    quickSearchAnalyses: number;
    reportContinued: number;
    reportFormAnalyses: number;
    reportSubmitted: number;
    sessionsWithNearExact: number;
    sessionsWithOpens: number;
  };
  trends: {
    falsePositiveFlagRate: number;
    nearExactRate: number;
    openAfterNearExactRate: number;
    openThroughRate: number;
    precisionProxy: number;
    reportContinueRate: number;
    reportSubmitRate: number;
  };
  deltas?: {
    nearExactRate: number;
    openAfterNearExactRate: number;
    openThroughRate: number;
    reportContinueRate: number;
    reportSubmitRate: number;
  };
  views: {
    byReportType: {
      found: {
        nearExactRate: number;
        openThroughRate: number;
        sessions: number;
      };
      lost: {
        nearExactRate: number;
        openThroughRate: number;
        sessions: number;
      };
    };
    bySource: {
      listingQuickSearch: { analyses: number; share: number };
      reportForm: { analyses: number; share: number };
    };
    topFalsePositiveBreeds: Array<{ count: number; label: string }>;
    topFalsePositiveRegions: Array<{ count: number; label: string }>;
    topOpenedAnimals: Array<{ animalId: number; opens: number }>;
  };
}

interface PageProps {
  params: Promise<{ locale: string }>;
}

function emptySummary(): SummaryResponse {
  return {
    generatedAt: new Date().toISOString(),
    rangeDays: 14,
    totals: {
      analysisCompleted: 0,
      analysisSessions: 0,
      feedbackCount: 0,
      matchOpened: 0,
      nearExactShown: 0,
      quickSearchAnalyses: 0,
      reportContinued: 0,
      reportFormAnalyses: 0,
      reportSubmitted: 0,
      sessionsWithNearExact: 0,
      sessionsWithOpens: 0,
    },
    trends: {
      falsePositiveFlagRate: 0,
      nearExactRate: 0,
      openAfterNearExactRate: 0,
      openThroughRate: 0,
      precisionProxy: 0,
      reportContinueRate: 0,
      reportSubmitRate: 0,
    },
    deltas: {
      nearExactRate: 0,
      openAfterNearExactRate: 0,
      openThroughRate: 0,
      reportContinueRate: 0,
      reportSubmitRate: 0,
    },
    views: {
      byReportType: {
        found: {
          nearExactRate: 0,
          openThroughRate: 0,
          sessions: 0,
        },
        lost: {
          nearExactRate: 0,
          openThroughRate: 0,
          sessions: 0,
        },
      },
      bySource: {
        listingQuickSearch: { analyses: 0, share: 0 },
        reportForm: { analyses: 0, share: 0 },
      },
      topFalsePositiveBreeds: [],
      topFalsePositiveRegions: [],
      topOpenedAnimals: [],
    },
  };
}

export default async function DashboardAiMatchingPage({ params }: PageProps) {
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
    return <p className="text-sm text-rose-700">{t('pages.dashboardAi.forbidden')}</p>;
  }

  const initialData = emptySummary();

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t('pages.dashboardAi.title')}</h1>
      <p className="text-sm text-muted-foreground">{t('pages.dashboardAi.subtitle')}</p>
      <ReportAdminDashboard initialData={initialData} />
    </div>
  );
}
