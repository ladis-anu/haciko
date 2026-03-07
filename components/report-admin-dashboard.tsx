'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { buildAnimalDetailPath } from '@/lib/animal-routes';

interface RankedAnimal {
  animalId: number;
  opens: number;
}

interface RankedNamedCount {
  count: number;
  label: string;
}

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
    topFalsePositiveBreeds: RankedNamedCount[];
    topFalsePositiveRegions: RankedNamedCount[];
    topOpenedAnimals: RankedAnimal[];
  };
}

interface ReportAdminDashboardProps {
  initialData: SummaryResponse;
}

export function ReportAdminDashboard({ initialData }: ReportAdminDashboardProps) {
  const t = useTranslations();
  const locale = useLocale();

  const [days, setDays] = useState<string>(String(initialData.rangeDays));
  const [data, setData] = useState<SummaryResponse>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [selectedAnimalId, setSelectedAnimalId] = useState<number | null>(null);
  const [feedbackNote, setFeedbackNote] = useState('');

  const topAnimals = useMemo(() => data.views.topOpenedAnimals.slice(0, 8), [data.views.topOpenedAnimals]);
  const formatDeltaPp = useCallback((value: number | undefined) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return null;
    }

    const sign = value > 0 ? '+' : '';
    return `${sign}${value.toFixed(1)} pp`;
  }, []);

  const reloadSummary = useCallback(async () => {
    setIsLoading(true);
    setStatusMessage(null);

    try {
      const safeDays = Math.max(1, Math.min(90, Number(days) || 14));
      const response = await fetch(`/api/report/match-events/summary?days=${safeDays}&compareDays=${safeDays}`, {
        method: 'GET',
      });

      if (!response.ok) {
        throw new Error(t('pages.dashboardAi.loadFailed'));
      }

      const nextData = (await response.json()) as SummaryResponse;
      setData(nextData);
    } catch (error) {
      console.error(error);
      setStatusMessage(t('pages.dashboardAi.loadFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [days, t]);

  useEffect(() => {
    void reloadSummary();
  }, [reloadSummary]);

  const submitFeedback = async () => {
    if (!selectedAnimalId) {
      setStatusMessage(t('pages.dashboardAi.feedback.pickAnimal'));
      return;
    }

    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const response = await fetch('/api/report/match-feedback', {
        body: JSON.stringify({
          animalId: selectedAnimalId,
          note: feedbackNote.trim() || undefined,
          reason: 'false_positive',
          source: 'admin_dashboard',
        }),
        headers: {
          'content-type': 'application/json',
        },
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error(t('pages.dashboardAi.feedback.submitFailed'));
      }

      setFeedbackNote('');
      setStatusMessage(t('pages.dashboardAi.feedback.submitSuccess'));
      void reloadSummary();
    } catch (error) {
      console.error(error);
      setStatusMessage(t('pages.dashboardAi.feedback.submitFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('pages.dashboardAi.filtersTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label htmlFor="rangeDays" className="text-sm text-muted-foreground">
              {t('pages.dashboardAi.daysLabel')}
            </label>
            <Input
              id="rangeDays"
              type="number"
              min="1"
              max="90"
              value={days}
              onChange={(event) => setDays(event.target.value)}
              className="w-24"
            />
          </div>
          <Button type="button" onClick={() => void reloadSummary()} disabled={isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('pages.dashboardAi.loading')}
              </>
            ) : (
              t('pages.dashboardAi.refresh')
            )}
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.analysisSessions')}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{data.totals.analysisSessions}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.openThroughRate')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{Math.round(data.trends.openThroughRate * 100)}%</p>
            <p className="text-xs text-muted-foreground">
              {t('pages.dashboardAi.deltaLabel', {
                delta: formatDeltaPp(data.deltas?.openThroughRate) ?? '0.0 pp',
              })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.nearExactRate')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{Math.round(data.trends.nearExactRate * 100)}%</p>
            <p className="text-xs text-muted-foreground">
              {t('pages.dashboardAi.deltaLabel', {
                delta: formatDeltaPp(data.deltas?.nearExactRate) ?? '0.0 pp',
              })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.openAfterNearExactRate')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{Math.round(data.trends.openAfterNearExactRate * 100)}%</p>
            <p className="text-xs text-muted-foreground">
              {t('pages.dashboardAi.deltaLabel', {
                delta: formatDeltaPp(data.deltas?.openAfterNearExactRate) ?? '0.0 pp',
              })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.reportContinueRate')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{Math.round(data.trends.reportContinueRate * 100)}%</p>
            <p className="text-xs text-muted-foreground">
              {t('pages.dashboardAi.deltaLabel', {
                delta: formatDeltaPp(data.deltas?.reportContinueRate) ?? '0.0 pp',
              })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.reportSubmitRate')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{Math.round(data.trends.reportSubmitRate * 100)}%</p>
            <p className="text-xs text-muted-foreground">
              {t('pages.dashboardAi.deltaLabel', {
                delta: formatDeltaPp(data.deltas?.reportSubmitRate) ?? '0.0 pp',
              })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.precisionProxy')}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{Math.round(data.trends.precisionProxy * 100)}%</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.falsePositiveRate')}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {Math.round(data.trends.falsePositiveFlagRate * 100)}%
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.feedbackCount')}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{data.totals.feedbackCount}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.reportContinueRate')}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {Math.round(data.trends.reportContinueRate * 100)}%
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.reportSubmitRate')}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {Math.round(data.trends.reportSubmitRate * 100)}%
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.openAfterNearExactRate')}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {Math.round(data.trends.openAfterNearExactRate * 100)}%
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('pages.dashboardAi.cards.quickSearchAnalyses')}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{data.totals.quickSearchAnalyses}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('pages.dashboardAi.byType.title')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {(['lost', 'found'] as const).map((key) => {
            const row = data.views.byReportType[key];
            const label = key === 'lost' ? t('animal.events.lost') : t('animal.events.found');

            return (
              <div key={key} className="rounded border p-3 text-sm">
                <p className="font-medium">{label}</p>
                <p className="text-muted-foreground">
                  {t('pages.dashboardAi.byType.sessions', { count: row.sessions })}
                </p>
                <p>{t('pages.dashboardAi.byType.openRate', { rate: Math.round(row.openThroughRate * 100) })}</p>
                <p>{t('pages.dashboardAi.byType.nearExactRate', { rate: Math.round(row.nearExactRate * 100) })}</p>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('pages.dashboardAi.bySource.title')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <div className="rounded border p-3 text-sm">
            <p className="font-medium">{t('pages.dashboardAi.bySource.quickSearch')}</p>
            <p className="text-muted-foreground">{data.views.bySource.listingQuickSearch.analyses}</p>
            <p>
              {t('pages.dashboardAi.bySource.share', {
                rate: Math.round(data.views.bySource.listingQuickSearch.share * 100),
              })}
            </p>
          </div>
          <div className="rounded border p-3 text-sm">
            <p className="font-medium">{t('pages.dashboardAi.bySource.reportForm')}</p>
            <p className="text-muted-foreground">{data.views.bySource.reportForm.analyses}</p>
            <p>
              {t('pages.dashboardAi.bySource.share', { rate: Math.round(data.views.bySource.reportForm.share * 100) })}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t('pages.dashboardAi.topOpenedAnimals')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {topAnimals.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('pages.dashboardAi.empty')}</p>
            ) : (
              topAnimals.map((item) => (
                <div key={item.animalId} className="flex items-center justify-between gap-2 rounded border p-2">
                  <Link href={buildAnimalDetailPath(locale, { id: item.animalId })} className="text-sm underline">
                    #{item.animalId}
                  </Link>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {t('pages.dashboardAi.opensCount', { count: item.opens })}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedAnimalId === item.animalId ? 'default' : 'outline'}
                      onClick={() => setSelectedAnimalId(item.animalId)}>
                      {t('pages.dashboardAi.select')}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('pages.dashboardAi.topFalsePositiveBreeds')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.views.topFalsePositiveBreeds.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('pages.dashboardAi.empty')}</p>
            ) : (
              data.views.topFalsePositiveBreeds.map((item) => (
                <div key={item.label} className="flex items-center justify-between rounded border p-2">
                  <span className="text-sm">{item.label}</span>
                  <span className="text-xs text-muted-foreground">{item.count}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('pages.dashboardAi.topFalsePositiveRegions')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.views.topFalsePositiveRegions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('pages.dashboardAi.empty')}</p>
            ) : (
              data.views.topFalsePositiveRegions.map((item) => (
                <div key={item.label} className="flex items-center justify-between rounded border p-2">
                  <span className="text-sm">{item.label}</span>
                  <span className="text-xs text-muted-foreground">{item.count}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('pages.dashboardAi.feedback.title')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{t('pages.dashboardAi.feedback.help')}</p>
          <div className="text-sm">
            {selectedAnimalId ? (
              <span>{t('pages.dashboardAi.feedback.selectedAnimal', { id: selectedAnimalId })}</span>
            ) : (
              <span className="text-muted-foreground">{t('pages.dashboardAi.feedback.noneSelected')}</span>
            )}
          </div>
          <Input
            value={feedbackNote}
            onChange={(event) => setFeedbackNote(event.target.value)}
            placeholder={t('pages.dashboardAi.feedback.notePlaceholder')}
          />
          <Button type="button" disabled={isSubmitting} onClick={() => void submitFeedback()}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('pages.dashboardAi.feedback.submitting')}
              </>
            ) : (
              t('pages.dashboardAi.feedback.submit')
            )}
          </Button>
          {statusMessage ? <p className="text-sm text-muted-foreground">{statusMessage}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
