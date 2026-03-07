'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { createSupabaseBrowserClient } from '@/lib/supabase/client';

type ConfirmMessageKey =
  | 'confirming'
  | 'missingCode'
  | 'supabaseNotConfigured'
  | 'confirmedRedirecting'
  | 'confirmationFailed';

export default function ConfirmPage() {
  const t = useTranslations();
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const [messageKey, setMessageKey] = useState<ConfirmMessageKey>('confirming');

  useEffect(() => {
    const code = searchParams.get('code');
    if (!code) {
      setMessageKey('missingCode');
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setMessageKey('supabaseNotConfigured');
      return;
    }

    void supabase.auth
      .exchangeCodeForSession(code)
      .then(({ error }) => {
        if (error) {
          throw error;
        }
        setMessageKey('confirmedRedirecting');
        router.replace(`/${locale}/dashboard`);
        router.refresh();
      })
      .catch((error) => {
        console.error(error);
        setMessageKey('confirmationFailed');
      });
  }, [locale, router, searchParams]);

  const message =
    messageKey === 'supabaseNotConfigured'
      ? t('system.supabaseNotConfigured')
      : t(`pages.confirm.messages.${messageKey}`);

  return (
    <div className="mx-auto max-w-md space-y-3 text-center">
      <h1 className="text-2xl font-semibold">{t('pages.confirm.title')}</h1>
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
