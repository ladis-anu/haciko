import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { AnimalCard } from '@/components/animal-card';
import type { AnimalListItem } from '@/components/animal-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface PageProps {
  params: Promise<{ locale: string }>;
}

function withLocale(locale: string, href: string): string {
  const normalized = href === '/' ? '' : href;
  return `/${locale}${normalized}`;
}

export default async function HomePage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">
        <p className="font-medium">{t('system.supabaseNotConfigured')}</p>
        <p className="text-sm text-amber-900/80">
          {t.rich('system.supabaseEnvInstructions', {
            code: (chunks) => <code className="font-mono">{chunks}</code>,
          })}
        </p>
      </div>
    );
  }

  const [{ data: lostData }, { data: foundData }] = await Promise.all([
    supabase
      .from('animal')
      .select(
        'id,name,animal_type,event_type,status,last_seen,photo_url,city,breed_id,gender,color,size,region_id,district_id,reward',
      )
      .eq('event_type', 'lost')
      .order('created', { ascending: false })
      .limit(3),
    supabase
      .from('animal')
      .select(
        'id,name,animal_type,event_type,status,last_seen,photo_url,city,breed_id,gender,color,size,region_id,district_id,reward',
      )
      .eq('event_type', 'found')
      .order('created', { ascending: false })
      .limit(3),
  ]);

  const recentLost = (lostData ?? []) as unknown as AnimalListItem[];
  const recentFound = (foundData ?? []) as unknown as AnimalListItem[];

  return (
    <div className="space-y-12">
      <h1 className="text-3xl font-bold">{t('pages.index.title')}</h1>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t('pages.index.cards.reportLost.title')}</CardTitle>
            <CardDescription>{t('pages.index.cards.reportLost.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('pages.index.cards.reportLost.description')}</p>
            <Button asChild className="w-full">
              <Link href={`${withLocale(locale, '/report')}?type=lost`}>
                {t('pages.index.cards.reportLost.actionText')}
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('pages.index.cards.reportFound.title')}</CardTitle>
            <CardDescription>{t('pages.index.cards.reportFound.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('pages.index.cards.reportFound.description')}</p>
            <Button asChild className="w-full">
              <Link href={`${withLocale(locale, '/report')}?type=found`}>
                {t('pages.index.cards.reportFound.actionText')}
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('pages.index.cards.browse.title')}</CardTitle>
            <CardDescription>{t('pages.index.cards.browse.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('pages.index.cards.browse.description')}</p>
            <Button asChild className="w-full" variant="secondary">
              <Link href={withLocale(locale, '/lost')}>{t('pages.index.cards.browse.actionText')}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-2xl font-bold">{t('pages.index.recentlyLost')}</h2>
          <Link href={withLocale(locale, '/lost')} className="text-sm font-medium text-primary hover:underline">
            {t('pages.index.seeAllLost')}
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {recentLost.map((animal) => (
            <AnimalCard key={animal.id} animal={animal} />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-2xl font-bold">{t('pages.index.recentlyFound')}</h2>
          <Link href={withLocale(locale, '/found')} className="text-sm font-medium text-primary hover:underline">
            {t('pages.index.seeAllFound')}
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {recentFound.map((animal) => (
            <AnimalCard key={animal.id} animal={animal} />
          ))}
        </div>
      </section>
    </div>
  );
}
