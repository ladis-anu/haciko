'use client';

import { useTranslations } from 'next-intl';

export default function NotFound() {
  const t = useTranslations();
  return (
    <div className="mx-auto max-w-md space-y-3 text-center">
      <h1 className="text-3xl font-bold">404</h1>
      <p className="text-sm text-muted-foreground">{t('pages.notFound.message')}</p>
    </div>
  );
}
