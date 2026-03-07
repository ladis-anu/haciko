import type { Metadata } from 'next';

import { AnimalDetailPage, generateAnimalDetailMetadata } from '@/components/animal-detail-page';

interface PageProps {
  params: Promise<{ id: string; locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id, locale } = await params;
  return generateAnimalDetailMetadata({
    locale,
    routeSlug: id,
  });
}

export default async function AnimalDetailRoute({ params }: PageProps) {
  const { id, locale } = await params;
  return AnimalDetailPage({ locale, routeSlug: id });
}
