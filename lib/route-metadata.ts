import type { Metadata } from 'next';

import { buildAbsoluteUrl } from '@/lib/site-url';

interface LocalizedRouteMetadataInput {
  csPath: string;
  currentPath: string;
  enPath: string;
  title: string;
}

export function buildLocalizedRouteMetadata({
  csPath,
  currentPath,
  enPath,
  title,
}: LocalizedRouteMetadataInput): Metadata {
  return {
    alternates: {
      canonical: buildAbsoluteUrl(currentPath),
      languages: {
        cs: buildAbsoluteUrl(csPath),
        en: buildAbsoluteUrl(enPath),
      },
    },
    title,
  };
}
