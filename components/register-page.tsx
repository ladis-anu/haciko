'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Chrome, Loader2 } from 'lucide-react';
import Link from 'next/link';

import { AuthCard } from '@/components/auth-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { localizeAppPath } from '@/lib/animal-routes';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export default function RegisterPage() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const nextPath = typeof nextParam === 'string' && nextParam.startsWith('/') ? nextParam : `/${locale}/dashboard`;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    setError(null);
    setMessage(null);

    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setError(t('system.supabaseNotConfigured'));
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({ email, password });
      if (signUpError) {
        throw signUpError;
      }

      if (data.session) {
        router.push(nextPath);
        router.refresh();
        return;
      }

      setMessage(t('pages.register.success'));
      setEmail('');
      setPassword('');
    } catch (caughtError) {
      console.error(caughtError);
      setError((error as { message?: string } | null)?.message ?? t('pages.login.unknownError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setIsGoogleSubmitting(true);
    setError(null);

    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setError(t('system.supabaseNotConfigured'));
        setIsGoogleSubmitting(false);
        return;
      }

      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        options: {
          redirectTo: `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(nextPath)}`,
          skipBrowserRedirect: true,
        },
        provider: 'google',
      });

      if (oauthError) {
        console.error(oauthError);
        setError(oauthError.message || t('pages.login.unknownError'));
        setIsGoogleSubmitting(false);
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        setIsGoogleSubmitting(false);
      }
    } catch (caughtError) {
      console.error(caughtError);
      const errorMessage = (error as { message?: string } | null)?.message || t('pages.login.unknownError');
      setError(errorMessage);
      setIsGoogleSubmitting(false);
    }
  };

  return (
    <div className="flex justify-center px-4 py-10 sm:py-12">
      <AuthCard
        title={t('pages.register.title')}
        description={t('auth.createAccount')}
        footer={
          <div className="flex flex-col space-y-4">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">{t('auth.or')}</span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleGoogleSignUp}
              disabled={isGoogleSubmitting}>
              {isGoogleSubmitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Chrome className="mr-2 h-4 w-4" />
              )}
              {t('auth.continueWithGoogle')}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              {t('auth.alreadyHaveAccount')}{' '}
              <Link
                href={localizeAppPath(locale, '/login')}
                className="font-medium text-primary underline-offset-4 hover:underline">
                {t('auth.signIn')}
              </Link>
            </p>
          </div>
        }>
        <form className="grid gap-4" onSubmit={handleEmailPasswordSubmit}>
          <div className="grid gap-2">
            <Label htmlFor="email">{t('auth.email')}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">{t('auth.password')}</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button className="w-full" type="submit" disabled={isSubmitting || isGoogleSubmitting}>
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {t('pages.register.submit')}
          </Button>
        </form>

        {message ? (
          <p className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</p>
        ) : null}
      </AuthCard>
    </div>
  );
}
