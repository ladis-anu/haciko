import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import ReportPage from '@/components/report-page';
import { appendSearchParams, buildPublicPath } from '@/lib/animal-routes';
import { buildLocalizedRouteMetadata } from '@/lib/route-metadata';

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ type?: string }>;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ locale }, { type }] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const t = await getTranslations();
  const reportType = type === 'found' ? 'found' : 'lost';
  const currentPath = appendSearchParams(buildPublicPath(locale, 'report'), { type: reportType });

  return buildLocalizedRouteMetadata({
    csPath: appendSearchParams(buildPublicPath('cs', 'report'), { type: reportType }),
    currentPath,
    enPath: appendSearchParams(buildPublicPath('en', 'report'), { type: reportType }),
    title: reportType === 'found' ? t('pages.report.titleFound') : t('pages.report.titleLost'),
  });
}

export default async function ReportRoutePage() {
  return <ReportPage />;
}
