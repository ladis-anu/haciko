'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, Sparkles } from 'lucide-react';

import type { AnimalBreed } from '#shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { resolveMatchMinScore } from '@/lib/report-matching/score-profiles';

type EventType = 'lost' | 'found';
type AnimalType = 'dog' | 'cat' | 'bird' | 'other';
type Gender = 'male' | 'female' | 'unknown';
type Size = 'tiny' | 'small' | 'medium' | 'large';
type MatchTier = 'near_exact' | 'strong' | 'possible' | 'weak';

interface AiPrefillValues {
  animalType: AnimalType | null;
  breedId: number | null;
  color: string;
  gender: Gender;
  size: Size | null;
}

interface AnalyzePhotoResponse {
  inferred: {
    animalType: AnimalType | null;
    breedCandidates: string[];
    colorHints: string[];
    confidence: number;
    description: string;
    gender: Gender;
    size: Size | null;
  };
  queryEmbedding?: number[];
}

interface MatchItem {
  id: number;
  confidence: number;
  score: number;
  tier: MatchTier;
  isNearExact: boolean;
  name: string | null;
  photoUrl: string | null;
  reasonSignals: {
    sameDistrict: boolean;
    sameRegion: boolean;
    sameBreed: boolean;
    visualStrong: boolean;
    recent: boolean;
  };
  summary: {
    city: string | null;
    districtId: number | null;
    eventType: EventType;
    breedId: number | null;
    regionId: number | null;
  };
}

interface MatchesResponse {
  hasNearExactMatch: boolean;
  matches: MatchItem[];
}

interface ReportAiAssistantProps {
  breeds: AnimalBreed[];
  districtId: number | null;
  eventType: EventType;
  regionId: number | null;
  onApplyPrefill: (values: AiPrefillValues) => void;
  onAnalysisStateChange?: (payload: {
    hasMatches: boolean;
    hasNearExactMatch: boolean;
    hasStrongOrNearMatch: boolean;
    matchIds: number[];
    sessionId: string;
    userContinued: boolean;
  }) => void;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function resolveBreedId(candidates: string[], animalType: AnimalType | null, breeds: AnimalBreed[]): number | null {
  if (!animalType) {
    return null;
  }

  const normalizedBreedMap = new Map(
    breeds.filter((breed) => breed.animal_type === animalType).map((breed) => [normalize(breed.name), breed.id]),
  );

  for (const candidate of candidates) {
    const id = normalizedBreedMap.get(normalize(candidate));
    if (id) {
      return id;
    }
  }

  return null;
}

async function extractApiErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const payload = (await response.json()) as { details?: unknown; error?: unknown };
    if (typeof payload.details === 'string' && payload.details.trim().length > 0) {
      return payload.details.trim();
    }

    if (typeof payload.error === 'string' && payload.error.trim().length > 0) {
      return payload.error.trim();
    }
  } catch {
    // ignore json parse failures and keep fallback
  }

  return fallback;
}

function buildReasonSummary(match: MatchItem, t: ReturnType<typeof useTranslations>): string {
  const reasons: string[] = [];
  if (match.reasonSignals.sameDistrict) {
    reasons.push(t('pages.report.ai.reasons.sameDistrict').toLowerCase());
  } else if (match.reasonSignals.sameRegion) {
    reasons.push(t('pages.report.ai.reasons.sameRegion').toLowerCase());
  }
  if (match.reasonSignals.sameBreed) {
    reasons.push(t('pages.report.ai.reasons.sameBreed').toLowerCase());
  }
  if (match.reasonSignals.visualStrong) {
    reasons.push(t('pages.report.ai.reasons.strongVisual').toLowerCase());
  }
  if (match.reasonSignals.recent) {
    reasons.push(t('pages.report.ai.reasons.recent').toLowerCase());
  }

  if (reasons.length === 0) {
    return t('pages.report.ai.whyThisMatchFallback');
  }

  return `${t('pages.report.ai.whyThisMatchPrefix')}: ${reasons.slice(0, 3).join(' · ')}`;
}

export function ReportAiAssistant({
  breeds,
  districtId,
  eventType,
  onApplyPrefill,
  onAnalysisStateChange,
  regionId,
}: ReportAiAssistantProps) {
  const t = useTranslations();
  const locale = useLocale();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [modelDescription, setModelDescription] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [nearExact, setNearExact] = useState(false);
  const [userContinued, setUserContinued] = useState(false);
  const [lastPrefillConfidence, setLastPrefillConfidence] = useState<number | null>(null);
  const [sessionId] = useState<string>(() => {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
    return '00000000-0000-4000-8000-000000000000';
  });

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const nextPreview = URL.createObjectURL(selectedFile);
    setPreviewUrl(nextPreview);
    return () => {
      URL.revokeObjectURL(nextPreview);
    };
  }, [selectedFile]);

  const scoreProfile = useMemo(
    () =>
      resolveMatchMinScore({
        districtId,
        eventType,
        regionId,
        source: 'report_form',
      }),
    [districtId, eventType, regionId],
  );

  const hasLocation = Boolean(districtId || regionId);

  const minScoreThreshold = scoreProfile.minScore;
  const topMatches = useMemo(() => matches.slice(0, 5), [matches]);
  const hasStrongOrNearMatch = useMemo(
    () => topMatches.some((match) => match.tier === 'strong' || match.tier === 'near_exact'),
    [topMatches],
  );

  useEffect(() => {
    setUserContinued(false);
  }, [eventType]);

  const postMatchEvent = useCallback(
    async (payload: {
      eventName: 'analysis_completed' | 'near_exact_shown' | 'match_opened';
      matchedAnimalId?: number;
      matchedAnimalIds?: number[];
      nearExact?: boolean;
      metadata?: Record<string, unknown>;
    }) => {
      try {
        await fetch('/api/report/match-events', {
          body: JSON.stringify({
            ...payload,
            districtId,
            regionId,
            reportEventType: eventType,
            sessionId,
          }),
          headers: {
            'content-type': 'application/json',
          },
          method: 'POST',
        });
      } catch (error) {
        console.error(error);
      }
    },
    [districtId, eventType, regionId, sessionId],
  );

  const analyzePhoto = async () => {
    if (!selectedFile) {
      setErrorMessage(t('pages.report.ai.photoRequired'));
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);
    setUserContinued(false);

    try {
      const formData = new FormData();
      formData.append('photo', selectedFile);

      const analyzeResponse = await fetch('/api/report/analyze-photo', {
        body: formData,
        method: 'POST',
      });

      if (!analyzeResponse.ok) {
        throw new Error(await extractApiErrorMessage(analyzeResponse, t('pages.report.ai.analyzeFailed')));
      }

      const analyzeJson = (await analyzeResponse.json()) as AnalyzePhotoResponse;
      const inferred = analyzeJson.inferred;

      const resolvedBreedId = resolveBreedId(inferred.breedCandidates, inferred.animalType, breeds);
      const color = inferred.colorHints.join(', ');

      onApplyPrefill({
        animalType: inferred.animalType,
        breedId: resolvedBreedId,
        color,
        gender: inferred.gender,
        size: inferred.size,
      });

      setLastPrefillConfidence(inferred.confidence);
      setModelDescription(inferred.description || null);

      const baseMatchPayload = {
        animalType: inferred.animalType ?? undefined,
        breedId: resolvedBreedId ?? undefined,
        colorCodes: inferred.colorHints,
        districtId: districtId ?? undefined,
        eventType,
        gender: inferred.gender,
        includeSameEventType: false,
        limit: 8,
        minScore: minScoreThreshold,
        queryEmbedding: analyzeJson.queryEmbedding,
        regionId: regionId ?? undefined,
        size: inferred.size ?? undefined,
      };

      const fetchMatches = async (payload: typeof baseMatchPayload): Promise<MatchesResponse> => {
        const response = await fetch('/api/report/matches', {
          body: JSON.stringify(payload),
          headers: {
            'content-type': 'application/json',
          },
          method: 'POST',
        });

        if (!response.ok) {
          throw new Error(await extractApiErrorMessage(response, t('pages.report.ai.matchFailed')));
        }

        return (await response.json()) as MatchesResponse;
      };

      let matchJson = await fetchMatches(baseMatchPayload);
      let filteredMatches = matchJson.matches.filter((match) => match.score >= minScoreThreshold).slice(0, 5);
      let sameEventFallbackUsed = false;

      if (filteredMatches.length === 0) {
        try {
          const fallbackJson = await fetchMatches({
            ...baseMatchPayload,
            includeSameEventType: true,
          });
          const fallbackFiltered = fallbackJson.matches.filter((match) => match.score >= minScoreThreshold).slice(0, 5);

          if (fallbackFiltered.length > 0) {
            matchJson = fallbackJson;
            filteredMatches = fallbackFiltered;
            sameEventFallbackUsed = true;
          }
        } catch (fallbackError) {
          console.error(fallbackError);
        }
      }

      setMatches(matchJson.matches);
      setNearExact(matchJson.hasNearExactMatch);

      const displayedMatches = matchJson.matches.slice(0, 5);
      const hasStrongOrNear = displayedMatches.some((match) => match.tier === 'strong' || match.tier === 'near_exact');
      const topMatchIds = displayedMatches.map((match) => match.id);
      onAnalysisStateChange?.({
        hasMatches: displayedMatches.length > 0,
        hasNearExactMatch: matchJson.hasNearExactMatch,
        hasStrongOrNearMatch: hasStrongOrNear,
        matchIds: topMatchIds,
        sessionId,
        userContinued: false,
      });
      void postMatchEvent({
        eventName: 'analysis_completed',
        matchedAnimalIds: topMatchIds,
        metadata: {
          highConfidenceCount: filteredMatches.length,
          inferredAnimalType: inferred.animalType,
          inferredBreedCandidate: inferred.breedCandidates[0] ?? null,
          inferredBreedId: resolvedBreedId,
          inferredConfidence: inferred.confidence,
          minScoreUsed: minScoreThreshold,
          sameEventFallbackUsed,
          scoreProfileId: scoreProfile.matchedProfileId,
          source: 'report_form',
          topMatchCount: topMatchIds.length,
        },
        nearExact: matchJson.hasNearExactMatch,
      });

      if (matchJson.hasNearExactMatch) {
        void postMatchEvent({
          eventName: 'near_exact_shown',
          matchedAnimalIds: topMatchIds,
          metadata: {
            highConfidenceCount: filteredMatches.length,
            sameEventFallbackUsed,
            source: 'report_form',
          },
          nearExact: true,
        });
      }
    } catch (error) {
      console.error(error);
      setErrorMessage(error instanceof Error ? error.message : t('pages.report.ai.unexpectedError'));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Card className="relative overflow-hidden border-indigo-200/40 bg-gradient-to-br from-indigo-50/50 via-background to-purple-50/50 dark:border-indigo-800/20 dark:from-indigo-950/20 dark:via-background dark:to-purple-950/20">
      <div className="absolute inset-0 bg-grid-black/[0.02] dark:bg-grid-white/[0.02]" />
      <CardHeader className="relative pb-3">
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-500" />
          <span className="bg-gradient-to-r from-indigo-600 to-purple-500 bg-clip-text text-transparent dark:from-indigo-400 dark:to-purple-400">
            {t('pages.report.ai.title')}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="relative space-y-5">
        <p className="text-sm text-muted-foreground">{t('pages.report.ai.description')}</p>

        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setSelectedFile(file);
              }}
              className="flex-1 bg-background/50 backdrop-blur-sm"
            />
            <Button
              type="button"
              onClick={() => void analyzePhoto()}
              disabled={isProcessing || !selectedFile}
              className="shrink-0 bg-indigo-600 text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-700">
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t('pages.report.ai.processing')}
                </>
              ) : (
                t('pages.report.ai.analyzeCta')
              )}
            </Button>
          </div>
          {previewUrl ? (
            <div className="relative overflow-hidden rounded-md border border-indigo-100 dark:border-indigo-900">
              <img
                src={previewUrl}
                alt={t('pages.report.ai.previewAlt')}
                className="h-auto w-full transition-opacity duration-300"
              />
              {isProcessing && <div className="absolute inset-0 animate-pulse bg-indigo-500/10" />}
            </div>
          ) : null}
        </div>

        {lastPrefillConfidence != null ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 duration-500 delay-100 fill-mode-both">
            {t('pages.report.ai.prefillApplied', { confidence: Math.round(lastPrefillConfidence * 100) })}
          </div>
        ) : null}

        {modelDescription ? (
          <p className="animate-in fade-in slide-in-from-bottom-2 text-xs text-muted-foreground duration-500 delay-150 fill-mode-both">
            {modelDescription}
          </p>
        ) : null}

        {nearExact ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 duration-500 delay-200 fill-mode-both">
            {t('pages.report.ai.nearExactWarning')}
          </div>
        ) : null}

        {hasStrongOrNearMatch && topMatches[0] ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 space-y-2 rounded-md border border-indigo-200 bg-indigo-50/50 px-3 py-3 duration-500 delay-300 fill-mode-both dark:border-indigo-800/50 dark:bg-indigo-950/20">
            <p className="text-sm font-medium text-foreground">{t('pages.report.ai.decisionTitle')}</p>
            <p className="text-xs text-muted-foreground">{t('pages.report.ai.decisionDescription')}</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="secondary" className="bg-white hover:bg-white/80 dark:bg-secondary">
                <Link
                  href={`/${locale}/animal/${topMatches[0].id}`}
                  onClick={() => {
                    void postMatchEvent({
                      eventName: 'match_opened',
                      matchedAnimalId: topMatches[0].id,
                      metadata: {
                        source: 'report_form',
                        step: 'decision_gate',
                      },
                      nearExact: topMatches[0].isNearExact,
                    });
                  }}>
                  {t('pages.report.ai.openLikelyMatch')}
                </Link>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-indigo-200 hover:bg-indigo-50 hover:text-indigo-900 dark:border-indigo-800 dark:hover:bg-indigo-900/50 dark:hover:text-indigo-100"
                onClick={() => {
                  setUserContinued(true);
                  onAnalysisStateChange?.({
                    hasMatches: topMatches.length > 0,
                    hasNearExactMatch: nearExact,
                    hasStrongOrNearMatch: true,
                    matchIds: topMatches.map((match) => match.id),
                    sessionId,
                    userContinued: true,
                  });
                }}>
                {userContinued ? t('pages.report.ai.continueConfirmed') : t('pages.report.ai.continueReport')}
              </Button>
            </div>
          </div>
        ) : null}

        {!hasLocation ? <p className="text-xs text-muted-foreground">{t('pages.report.ai.locationTip')}</p> : null}

        {topMatches.length ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 space-y-3 duration-500 delay-400 fill-mode-both">
            <h3 className="text-sm font-medium">{t('pages.report.ai.closestMatches')}</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {topMatches.map((match) => (
                <article
                  key={match.id}
                  className="overflow-hidden rounded-md border border-border bg-background/50 backdrop-blur-sm">
                  {match.photoUrl ? (
                    <img
                      src={match.photoUrl}
                      alt={match.name ?? t('pages.animal.photoAltFallback')}
                      className="h-24 w-full object-cover"
                    />
                  ) : null}
                  <div className="space-y-1.5 p-2.5">
                    <p className="text-sm font-semibold">{match.name ?? t('common.notProvided')}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('pages.report.ai.matchMeta', {
                        confidence: match.confidence,
                        score: match.score,
                      })}
                    </p>
                    <p className="text-xs text-muted-foreground">{match.summary.city ?? t('common.notProvided')}</p>
                    <p className="text-xs text-muted-foreground">{buildReasonSummary(match, t)}</p>
                    <div className="flex flex-wrap gap-1">
                      {match.reasonSignals.sameDistrict ? (
                        <span className="rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300 px-2 py-0.5 text-[11px]">
                          {t('pages.report.ai.reasons.sameDistrict')}
                        </span>
                      ) : null}
                      {!match.reasonSignals.sameDistrict && match.reasonSignals.sameRegion ? (
                        <span className="rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 px-2 py-0.5 text-[11px]">
                          {t('pages.report.ai.reasons.sameRegion')}
                        </span>
                      ) : null}
                      {match.reasonSignals.sameBreed ? (
                        <span className="rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300 px-2 py-0.5 text-[11px]">
                          {t('pages.report.ai.reasons.sameBreed')}
                        </span>
                      ) : null}
                      {match.reasonSignals.visualStrong ? (
                        <span className="rounded-full bg-pink-100 text-pink-800 dark:bg-pink-900/50 dark:text-pink-300 px-2 py-0.5 text-[11px]">
                          {t('pages.report.ai.reasons.strongVisual')}
                        </span>
                      ) : null}
                      {match.reasonSignals.recent ? (
                        <span className="rounded-full bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 px-2 py-0.5 text-[11px]">
                          {t('pages.report.ai.reasons.recent')}
                        </span>
                      ) : null}
                    </div>
                    {eventType === 'found' && (match.tier === 'strong' || match.tier === 'near_exact') ? (
                      <p className="text-xs text-amber-700">{t('pages.report.ai.finderStrongMatchHint')}</p>
                    ) : null}
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="mt-1 w-full border-indigo-200 hover:bg-indigo-50 hover:text-indigo-900 dark:border-indigo-800 dark:hover:bg-indigo-900/50 dark:hover:text-indigo-100">
                      <Link
                        href={`/${locale}/animal/${match.id}`}
                        onClick={() => {
                          void postMatchEvent({
                            eventName: 'match_opened',
                            matchedAnimalId: match.id,
                            nearExact: match.isNearExact,
                            metadata: {
                              matchedBreedId: match.summary.breedId,
                              matchedDistrictId: match.summary.districtId,
                              matchedRegionId: match.summary.regionId,
                              score: match.score,
                              source: 'report_form',
                              tier: match.tier,
                            },
                          });
                        }}>
                        {t('pages.report.ai.openListing')}
                      </Link>
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <p className="animate-in fade-in slide-in-from-bottom-2 text-sm text-rose-700 duration-300">{errorMessage}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
