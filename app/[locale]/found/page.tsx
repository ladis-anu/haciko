import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import FoundAnimalsPage from '@/components/found-animals-page';
import { buildAnimalListPath } from '@/lib/animal-routes';
import { buildAbsoluteUrl } from '@/lib/site-url';

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  return {
    alternates: {
      canonical: buildAbsoluteUrl(buildAnimalListPath(locale, 'found')),
      languages: {
        cs: buildAbsoluteUrl(buildAnimalListPath('cs', 'found')),
        en: buildAbsoluteUrl(buildAnimalListPath('en', 'found')),
      },
    },
    title: t('pages.found.title'),
  };
}

export default async function FoundRoutePage() {
  return <FoundAnimalsPage />;
}
