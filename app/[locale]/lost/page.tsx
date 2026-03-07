import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import LostAnimalsPage from '@/components/lost-animals-page';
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
      canonical: buildAbsoluteUrl(buildAnimalListPath(locale, 'lost')),
      languages: {
        cs: buildAbsoluteUrl(buildAnimalListPath('cs', 'lost')),
        en: buildAbsoluteUrl(buildAnimalListPath('en', 'lost')),
      },
    },
    title: t('pages.lost.title'),
  };
}

export default async function LostRoutePage() {
  return <LostAnimalsPage />;
}
