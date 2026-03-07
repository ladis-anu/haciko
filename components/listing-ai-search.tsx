'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, Sparkles } from 'lucide-react';

import type { AnimalBreed } from '#shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { formatAnimalColorLabel } from '@/lib/animal-colors';
import { resolveMatchMinScore } from '@/lib/report-matching/score-profiles';
import { clearAiState, loadAiState, persistAiState } from '@/lib/report-matching/ai-state-persistence';
import { buildAnimalDetailPath } from '@/lib/animal-routes';

type EventType = 'lost' | 'found';
type AnimalType = 'dog' | 'cat' | 'bird' | 'other';
type Gender = 'male' | 'female' | 'unknown';
type Size = 'tiny' | 'small' | 'medium' | 'large';

type MatchTier = 'near_exact' | 'strong' | 'possible' | 'weak';

interface BreedCandidateDetailed {
  animalType: AnimalType | null;
  breedId: number | null;
  confidence: number;
  name: string;
  source: 'fusion' | 'gemini' | 'hf';
}

interface AnalyzePhotoResponse {
  inferred: {
    animalType: AnimalType | null;
    breedCandidates: string[];
    breedCandidatesDetailed?: BreedCandidateDetailed[];
    breedConfidence?: number;
    colorHints: string[];
    confidence: number;
    description: string;
    gender: Gender;
    size: Size | null;
    typeConfidence?: number;
  };
  modelVersions?: {
    breedClassifier: string | null;
    gemini: string | null;
  };
  photoFingerprint?: string | null;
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
    sameType: boolean;
    breedConfidenceMatch: boolean;
    visualStrong: boolean;
    photoNearDuplicate: boolean;
    recent: boolean;
  };
  summary: {
    city: string | null;
  };
}

interface MatchesResponse {
  hasNearExactMatch: boolean;
  matches: MatchItem[];
  strategy?: {
    noReliableMatches?: boolean;
    suppressedCount?: number;
  };
}

interface ListingAiSearchProps {
  breeds: AnimalBreed[];
  districtId?: number | null;
  regionId?: number | null;
  reportEventType: EventType;
}

interface PersistedListingAiState {
  analysisLocation: {
    districtId: number | null;
    regionId: number | null;
  };
  analysisTimestamp: number;
  inferred: {
    animalType: AnimalType | null;
    breedCandidatesDetailed: BreedCandidateDetailed[];
    breedConfidence: number;
    colorHints: string[];
    gender: Gender;
    photoFingerprint: string | null;
    queryEmbedding: number[] | null;
    size: Size | null;
    typeConfidence: number;
  };
  lastMatchContext: {
    districtId: number | null;
    eventType: EventType;
    regionId: number | null;
  } | null;
  matches: MatchItem[];
  nearExact: boolean;
  noReliableMatches: boolean;
  sessionId: string;
}

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-000000000000';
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

function resolvePreferredBreedId(
  detailed: BreedCandidateDetailed[] | undefined,
  animalType: AnimalType | null,
  plainCandidates: string[],
  breeds: AnimalBreed[],
): number | null {
  if (Array.isArray(detailed) && detailed.length > 0) {
    if (animalType) {
      const typed = detailed.find((item) => typeof item.breedId === 'number' && item.animalType === animalType);
      if (typed?.breedId) {
        return typed.breedId;
      }
    }

    const anyTyped = detailed.find((item) => typeof item.breedId === 'number');
    if (anyTyped?.breedId) {
      return anyTyped.breedId;
    }
  }

  return resolveBreedId(plainCandidates, animalType, breeds);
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
    // Ignore JSON parse failures and keep fallback.
  }

  return fallback;
}

function buildReasonSummary(match: MatchItem, t: ReturnType<typeof useTranslations>): string {
  const reasons: string[] = [];

  if (match.reasonSignals.photoNearDuplicate) {
    reasons.push(t('pages.report.ai.reasons.photoNearDuplicate').toLowerCase());
  } else if (match.reasonSignals.visualStrong) {
    reasons.push(t('pages.report.ai.reasons.strongVisual').toLowerCase());
  }

  if (match.reasonSignals.breedConfidenceMatch) {
    reasons.push(t('pages.report.ai.reasons.breedConfidenceMatch').toLowerCase());
  } else if (match.reasonSignals.sameBreed) {
    reasons.push(t('pages.report.ai.reasons.sameBreed').toLowerCase());
  }

  if (match.reasonSignals.sameType) {
    reasons.push(t('pages.report.ai.reasons.sameType').toLowerCase());
  }

  if (match.reasonSignals.sameDistrict) {
    reasons.push(t('pages.report.ai.reasons.sameDistrict').toLowerCase());
  } else if (match.reasonSignals.sameRegion) {
    reasons.push(t('pages.report.ai.reasons.sameRegion').toLowerCase());
  }

  if (match.reasonSignals.recent) {
    reasons.push(t('pages.report.ai.reasons.recent').toLowerCase());
  }

  if (reasons.length === 0) {
    return t('pages.report.ai.whyThisMatchFallback');
  }

  return `${t('pages.report.ai.whyThisMatchPrefix')}: ${reasons.slice(0, 3).join(' · ')}`;
}

function localizeColorHints(hints: string[], t: ReturnType<typeof useTranslations>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const hint of hints) {
    const normalizedHint = hint.trim();
    if (!normalizedHint) {
      continue;
    }

    const localized = formatAnimalColorLabel(normalizedHint, t) ?? normalizedHint;
    const dedupeKey = localized.trim().toLowerCase();
    if (!dedupeKey || seen.has(dedupeKey)) {
      continue;
    }

    seen.add(dedupeKey);
    out.push(localized.trim());
  }

  return out;
}

export function ListingAiSearch({ breeds, districtId = null, regionId = null, reportEventType }: ListingAiSearchProps) {
  const t = useTranslations();
  const locale = useLocale();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [loadingProgressIndex, setLoadingProgressIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [nearExact, setNearExact] = useState(false);
  const [sessionId, setSessionId] = useState<string>(createSessionId);
  const [noReliableMatches, setNoReliableMatches] = useState(false);
  const [analysisTimestamp, setAnalysisTimestamp] = useState<number | null>(null);
  const [analysisLocation, setAnalysisLocation] = useState<{
    districtId: number | null;
    regionId: number | null;
  } | null>(null);
  const [lastMatchContext, setLastMatchContext] = useState<{
    districtId: number | null;
    eventType: EventType;
    regionId: number | null;
  } | null>(null);
  const [restoredStaleResults, setRestoredStaleResults] = useState(false);
  const [inferredState, setInferredState] = useState<{
    animalType: AnimalType | null;
    breedCandidatesDetailed: BreedCandidateDetailed[];
    breedConfidence: number;
    colorHints: string[];
    gender: Gender;
    photoFingerprint: string | null;
    queryEmbedding: number[] | null;
    size: Size | null;
    typeConfidence: number;
  } | null>(null);
  const matchRequestSeqRef = useRef(0);

  const persistenceContext = useMemo(() => `listing_quick_search:${reportEventType}`, [reportEventType]);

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
            reportEventType: reportEventType,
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
    [districtId, regionId, reportEventType, sessionId],
  );

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      setLoadingProgressIndex(0);
      return;
    }

    const nextPreview = URL.createObjectURL(selectedFile);
    setPreviewUrl(nextPreview);
    return () => {
      URL.revokeObjectURL(nextPreview);
    };
  }, [selectedFile]);

  useEffect(() => {
    if (!isProcessing) {
      setLoadingProgressIndex(0);
      return;
    }

    const interval = setInterval(() => {
      setLoadingProgressIndex((prev) => (prev < 2 ? prev + 1 : prev));
    }, 2500);

    return () => clearInterval(interval);
  }, [isProcessing]);

  useEffect(() => {
    if (!analysisLocation) {
      setRestoredStaleResults(false);
      return;
    }

    const locationChanged = analysisLocation.regionId !== regionId || analysisLocation.districtId !== districtId;
    setRestoredStaleResults(locationChanged);
  }, [analysisLocation, districtId, regionId]);

  useEffect(() => {
    const loaded = loadAiState<PersistedListingAiState>(persistenceContext);
    if (!loaded) {
      return;
    }

    if (loaded.isExpired) {
      clearAiState(persistenceContext);
      return;
    }

    const state = loaded.state;
    setSessionId(state.sessionId || createSessionId());
    setMatches(state.matches ?? []);
    setNearExact(Boolean(state.nearExact));
    setNoReliableMatches(Boolean(state.noReliableMatches));
    setAnalysisTimestamp(state.analysisTimestamp ?? loaded.savedAt);
    setAnalysisLocation(state.analysisLocation ?? { districtId: null, regionId: null });
    setLastMatchContext(state.lastMatchContext ?? null);
    if (state.inferred) {
      const restoredQueryEmbedding = Array.isArray(state.inferred.queryEmbedding)
        ? state.inferred.queryEmbedding.filter((value): value is number => typeof value === 'number')
        : null;

      setInferredState({
        animalType: state.inferred.animalType ?? null,
        breedCandidatesDetailed: Array.isArray(state.inferred.breedCandidatesDetailed)
          ? state.inferred.breedCandidatesDetailed
          : [],
        breedConfidence:
          typeof state.inferred.breedConfidence === 'number' && Number.isFinite(state.inferred.breedConfidence)
            ? state.inferred.breedConfidence
            : 0,
        colorHints: Array.isArray(state.inferred.colorHints) ? state.inferred.colorHints : [],
        gender:
          state.inferred.gender === 'male' || state.inferred.gender === 'female' || state.inferred.gender === 'unknown'
            ? state.inferred.gender
            : 'unknown',
        photoFingerprint: state.inferred.photoFingerprint ?? null,
        queryEmbedding: restoredQueryEmbedding && restoredQueryEmbedding.length > 0 ? restoredQueryEmbedding : null,
        size:
          state.inferred.size === 'tiny' ||
          state.inferred.size === 'small' ||
          state.inferred.size === 'medium' ||
          state.inferred.size === 'large'
            ? state.inferred.size
            : null,
        typeConfidence:
          typeof state.inferred.typeConfidence === 'number' && Number.isFinite(state.inferred.typeConfidence)
            ? state.inferred.typeConfidence
            : 0,
      });
    } else {
      setInferredState(null);
    }
  }, [persistenceContext]);

  useEffect(() => {
    if (!analysisTimestamp || !analysisLocation || !inferredState) {
      return;
    }

    persistAiState<PersistedListingAiState>(persistenceContext, {
      analysisLocation,
      analysisTimestamp,
      inferred: inferredState,
      lastMatchContext,
      matches,
      nearExact,
      noReliableMatches,
      sessionId,
    });
  }, [
    analysisLocation,
    analysisTimestamp,
    inferredState,
    lastMatchContext,
    matches,
    nearExact,
    noReliableMatches,
    persistenceContext,
    sessionId,
  ]);

  const hasLocation = Boolean(districtId || regionId);
  const scoreProfile = useMemo(
    () =>
      resolveMatchMinScore({
        districtId,
        eventType: reportEventType,
        regionId,
        source: 'listing_quick_search',
      }),
    [districtId, regionId, reportEventType],
  );
  const topMatches = useMemo(() => matches.slice(0, 5), [matches]);
  const breedNamesById = useMemo(() => new Map(breeds.map((breed) => [breed.id, breed.name])), [breeds]);
  const canReset = Boolean(
    selectedFile ||
    inferredState ||
    matches.length > 0 ||
    nearExact ||
    noReliableMatches ||
    errorMessage ||
    analysisTimestamp,
  );
  const hasStrongOrNearMatch = useMemo(
    () => topMatches.some((match) => match.tier === 'strong' || match.tier === 'near_exact'),
    [topMatches],
  );
  const formatBreedCandidate = useCallback(
    (candidate: BreedCandidateDetailed) => {
      const canonicalBreedName =
        typeof candidate.breedId === 'number' ? (breedNamesById.get(candidate.breedId) ?? null) : null;
      const label = locale === 'cs' ? (canonicalBreedName ?? candidate.name) : candidate.name;
      return `${label} (${Math.round(candidate.confidence * 100)}%)`;
    },
    [breedNamesById, locale],
  );

  const fetchMatches = useCallback(
    async (payload: Record<string, unknown>): Promise<MatchesResponse> => {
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
    },
    [t],
  );

  const runMatchesForInput = useCallback(
    async (input: {
      animalType: AnimalType | null;
      breedConfidence: number;
      breedId: number | null;
      colorCodes: string[];
      gender: Gender;
      photoFingerprint: string | null;
      queryEmbedding: number[] | null;
      size: Size | null;
      typeConfidence: number;
    }) => {
      const requestSeq = ++matchRequestSeqRef.current;

      const baseMatchPayload = {
        analysisVersion: 'v2' as const,
        animalType: input.animalType ?? undefined,
        breedConfidence: input.breedConfidence,
        breedId: input.breedId ?? undefined,
        colorCodes: input.colorCodes,
        districtId: districtId ?? undefined,
        eventType: reportEventType,
        gender: input.gender,
        includeSameEventType: false,
        limit: 8,
        minScore: scoreProfile.minScore,
        photoFingerprint: input.photoFingerprint ?? undefined,
        queryEmbedding: input.queryEmbedding ?? undefined,
        regionId: regionId ?? undefined,
        size: input.size ?? undefined,
        typeConfidence: input.typeConfidence,
      };

      let matchJson = await fetchMatches(baseMatchPayload);
      let sameEventFallbackUsed = false;

      if (matchJson.matches.length === 0) {
        try {
          const fallbackJson = await fetchMatches({
            ...baseMatchPayload,
            includeSameEventType: true,
          });

          if (fallbackJson.matches.length > 0) {
            matchJson = fallbackJson;
            sameEventFallbackUsed = true;
          }
        } catch (fallbackError) {
          console.error(fallbackError);
        }
      }

      if (requestSeq !== matchRequestSeqRef.current) {
        return null;
      }

      const nextNoReliableMatches = Boolean(matchJson.strategy?.noReliableMatches ?? matchJson.matches.length === 0);
      const displayedMatches = matchJson.matches.slice(0, 5);
      const topMatchIds = displayedMatches.map((match) => match.id);

      setMatches(matchJson.matches);
      setNearExact(matchJson.hasNearExactMatch);
      setNoReliableMatches(nextNoReliableMatches);
      setAnalysisTimestamp(Date.now());
      setAnalysisLocation({ districtId, regionId });
      setLastMatchContext({ districtId, eventType: reportEventType, regionId });

      return {
        matchJson,
        nextNoReliableMatches,
        sameEventFallbackUsed,
        topMatchIds,
      };
    },
    [districtId, fetchMatches, regionId, reportEventType, scoreProfile.minScore],
  );

  const analyzePhoto = async () => {
    if (!selectedFile) {
      setErrorMessage(t('pages.report.ai.photoRequired'));
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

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
      const candidateType =
        inferred.breedCandidatesDetailed?.find((candidate) => candidate.animalType)?.animalType ?? null;
      const inferredTypeConfidence = inferred.typeConfidence ?? inferred.confidence;
      const resolvedAnimalType =
        inferred.animalType && candidateType && inferred.animalType !== candidateType && inferredTypeConfidence < 0.7
          ? candidateType
          : (inferred.animalType ?? candidateType ?? null);
      const resolvedBreedId = resolvePreferredBreedId(
        inferred.breedCandidatesDetailed,
        resolvedAnimalType,
        inferred.breedCandidates,
        breeds,
      );

      setInferredState({
        animalType: resolvedAnimalType,
        breedCandidatesDetailed:
          inferred.breedCandidatesDetailed ??
          inferred.breedCandidates.map((name) => ({
            animalType: null,
            breedId: null,
            confidence: inferred.confidence,
            name,
            source: 'gemini' as const,
          })),
        breedConfidence: inferred.breedConfidence ?? 0,
        colorHints: inferred.colorHints,
        gender: inferred.gender,
        photoFingerprint: analyzeJson.photoFingerprint ?? null,
        queryEmbedding: Array.isArray(analyzeJson.queryEmbedding) ? analyzeJson.queryEmbedding : null,
        size: inferred.size,
        typeConfidence: inferred.typeConfidence ?? inferred.confidence,
      });
      const runResult = await runMatchesForInput({
        animalType: resolvedAnimalType,
        breedConfidence: inferred.breedConfidence ?? 0,
        breedId: resolvedBreedId,
        colorCodes: inferred.colorHints,
        gender: inferred.gender,
        photoFingerprint: analyzeJson.photoFingerprint ?? null,
        queryEmbedding: Array.isArray(analyzeJson.queryEmbedding) ? analyzeJson.queryEmbedding : null,
        size: inferred.size ?? null,
        typeConfidence: inferred.typeConfidence ?? inferred.confidence,
      });

      if (!runResult) {
        return;
      }

      const { matchJson, nextNoReliableMatches, sameEventFallbackUsed, topMatchIds } = runResult;
      const displayedMatches = matchJson.matches.slice(0, 5);

      void postMatchEvent({
        eventName: 'analysis_completed',
        matchedAnimalIds: topMatchIds,
        metadata: {
          breedClassifierModel: analyzeJson.modelVersions?.breedClassifier ?? null,
          geminiModel: analyzeJson.modelVersions?.gemini ?? null,
          highConfidenceCount: displayedMatches.length,
          lowConfidenceSuppressed: nextNoReliableMatches,
          minScoreUsed: scoreProfile.minScore,
          photoFingerprintProvided: Boolean(analyzeJson.photoFingerprint),
          restoredStaleResults,
          sameEventFallbackUsed,
          scoreProfileId: scoreProfile.matchedProfileId,
          source: 'listing_quick_search',
          topMatchCount: topMatchIds.length,
        },
        nearExact: matchJson.hasNearExactMatch,
      });

      if (matchJson.hasNearExactMatch) {
        void postMatchEvent({
          eventName: 'near_exact_shown',
          matchedAnimalIds: topMatchIds,
          metadata: {
            highConfidenceCount: displayedMatches.length,
            sameEventFallbackUsed,
            source: 'listing_quick_search',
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

  useEffect(() => {
    if (isProcessing || !inferredState) {
      return;
    }

    const contextIsCurrent =
      lastMatchContext?.eventType === reportEventType &&
      lastMatchContext?.regionId === regionId &&
      lastMatchContext?.districtId === districtId;

    if (contextIsCurrent) {
      return;
    }

    const resolvedBreedId = resolvePreferredBreedId(
      inferredState.breedCandidatesDetailed,
      inferredState.animalType,
      inferredState.breedCandidatesDetailed.map((candidate) => candidate.name),
      breeds,
    );

    setMatches([]);
    setNearExact(false);
    setNoReliableMatches(false);

    void runMatchesForInput({
      animalType: inferredState.animalType,
      breedConfidence: inferredState.breedConfidence,
      breedId: resolvedBreedId,
      colorCodes: inferredState.colorHints,
      gender: inferredState.gender,
      photoFingerprint: inferredState.photoFingerprint,
      queryEmbedding: inferredState.queryEmbedding,
      size: inferredState.size,
      typeConfidence: inferredState.typeConfidence,
    });
  }, [
    breeds,
    districtId,
    inferredState,
    isProcessing,
    lastMatchContext,
    regionId,
    reportEventType,
    runMatchesForInput,
  ]);

  const resetAssistant = useCallback(() => {
    setSessionId(createSessionId());
    setSelectedFile(null);
    setFileInputKey((value) => value + 1);
    setPreviewUrl(null);
    setIsProcessing(false);
    setErrorMessage(null);
    setMatches([]);
    setNearExact(false);
    setNoReliableMatches(false);
    setAnalysisTimestamp(null);
    setAnalysisLocation(null);
    setLastMatchContext(null);
    setRestoredStaleResults(false);
    setInferredState(null);
    clearAiState(persistenceContext);
  }, [persistenceContext]);

  return (
    <Card className="relative overflow-hidden border-cyan-200/40 bg-gradient-to-br from-cyan-50/50 via-background to-emerald-50/50 dark:border-cyan-800/20 dark:from-cyan-950/20 dark:via-background dark:to-emerald-950/20">
      <div className="absolute inset-0 bg-grid-black/[0.02] dark:bg-grid-white/[0.02]" />
      <CardHeader className="relative pb-3">
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-cyan-500" />
          <span className="bg-gradient-to-r from-cyan-600 to-emerald-500 bg-clip-text text-transparent dark:from-cyan-400 dark:to-emerald-300">
            {t('pages.listAiSearch.title')}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="relative space-y-5">
        <p className="text-sm text-muted-foreground">{t('pages.listAiSearch.description')}</p>

        <div className="space-y-3">
          <div className="space-y-2">
            <Input
              key={fileInputKey}
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setSelectedFile(file);
              }}
              className="w-full bg-background/50 backdrop-blur-sm"
            />
            <Button
              type="button"
              onClick={() => void analyzePhoto()}
              disabled={isProcessing || !selectedFile}
              className="w-full bg-cyan-600 text-white shadow-md shadow-cyan-600/20 hover:bg-cyan-700 dark:bg-cyan-600 dark:hover:bg-cyan-700">
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t('pages.report.ai.processing')}
                </>
              ) : (
                t('pages.listAiSearch.analyzeCta')
              )}
            </Button>
          </div>
          {!hasLocation ? <p className="text-xs text-muted-foreground">{t('pages.report.ai.locationTip')}</p> : null}
          {canReset ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetAssistant}
              className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground">
              {t('pages.report.ai.resetCta')}
            </Button>
          ) : null}
          {previewUrl ? (
            <div className="relative overflow-hidden rounded-md border border-cyan-100 dark:border-cyan-900">
              <img
                src={previewUrl}
                alt={t('pages.report.ai.previewAlt')}
                className={cn(
                  'w-full max-h-64 object-contain transition-opacity duration-300',
                  isProcessing && 'blur-[2px]',
                )}
              />
              {isProcessing && (
                <div className="pointer-events-none absolute inset-0">
                  <div className="absolute inset-0 animate-pulse bg-cyan-500/10" />
                  <div className="absolute inset-0 bg-[linear-gradient(transparent_0%,rgba(6,182,212,0.2)_50%,transparent_100%)] bg-[length:100%_200%] animate-[scan_2s_ease-in-out_infinite]" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="rounded-md bg-background/80 px-3 py-1.5 text-xs font-medium text-foreground shadow-sm backdrop-blur-sm">
                      {loadingProgressIndex === 0
                        ? t('pages.report.ai.analyzing')
                        : loadingProgressIndex === 1
                          ? t('pages.report.ai.detecting')
                          : t('pages.report.ai.identifying')}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {inferredState ? (
          <div className="space-y-2 rounded-md border border-border/60 bg-background/60 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('pages.report.ai.findings.title')}
            </p>
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
              <p className="text-sm">
                <span className="font-medium">{t('pages.report.ai.findings.type')}:</span>{' '}
                {inferredState.animalType
                  ? t(`animal.types.${inferredState.animalType}` as const)
                  : t('common.notProvided')}{' '}
                <span className="text-xs text-muted-foreground">
                  ({Math.round(inferredState.typeConfidence * 100)}%)
                </span>
              </p>
            </div>
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-500 delay-100 fill-mode-both">
              <p className="text-sm">
                <span className="font-medium">{t('pages.report.ai.findings.breed')}:</span>{' '}
                {inferredState.breedCandidatesDetailed.length
                  ? inferredState.breedCandidatesDetailed
                      .slice(0, 3)
                      .map((candidate) => formatBreedCandidate(candidate))
                      .join(' · ')
                  : t('common.notProvided')}
              </p>
            </div>
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-500 delay-150 fill-mode-both">
              <p className="text-sm">
                <span className="font-medium">{t('pages.report.ai.findings.colors')}:</span>{' '}
                {inferredState.colorHints.length
                  ? localizeColorHints(inferredState.colorHints, t).join(', ')
                  : t('common.notProvided')}
              </p>
              <p className="text-sm text-muted-foreground">
                {t('pages.report.ai.findings.size')}:{' '}
                {inferredState.size ? t(`animal.sizes.${inferredState.size}` as const) : t('common.notProvided')} ·{' '}
                {t('pages.report.ai.findings.gender')}: {t(`animal.genders.${inferredState.gender}` as const)}
              </p>
            </div>
          </div>
        ) : null}

        {restoredStaleResults ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {t('pages.report.ai.staleResultsWarning')}
          </div>
        ) : null}

        {nearExact ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 duration-500">
            {t('pages.listAiSearch.nearExactWarning')}
          </div>
        ) : null}

        {hasStrongOrNearMatch && topMatches[0] ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 space-y-2 rounded-md border border-cyan-200 bg-cyan-50/50 px-3 py-3 duration-500 dark:border-cyan-800/50 dark:bg-cyan-950/20">
            <p className="text-sm font-medium text-foreground">{t('pages.listAiSearch.decisionTitle')}</p>
            <p className="text-xs text-muted-foreground">{t('pages.listAiSearch.decisionDescription')}</p>
            <Button asChild size="sm" variant="secondary" className="bg-white hover:bg-white/80 dark:bg-secondary">
              <Link href={buildAnimalDetailPath(locale, topMatches[0])}>{t('pages.listAiSearch.openLikelyMatch')}</Link>
            </Button>
          </div>
        ) : null}

        {noReliableMatches && !isProcessing ? (
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            {t('pages.report.ai.noReliableMatches')}
          </div>
        ) : null}

        {topMatches.length ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 space-y-3 duration-500">
            <h3 className="text-sm font-medium">{t('pages.report.ai.closestMatches')}</h3>
            <div className="grid grid-cols-1 gap-3">
              {topMatches.map((match) => (
                <article
                  key={match.id}
                  className="flex overflow-hidden rounded-md border border-border bg-background/50 backdrop-blur-sm">
                  {match.photoUrl ? (
                    <div className="w-24 shrink-0 bg-muted">
                      <img
                        src={match.photoUrl}
                        alt={match.name ?? t('pages.animal.photoAltFallback')}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : null}
                  <div className="flex flex-1 flex-col p-2.5 min-w-0">
                    <p className="truncate text-sm font-semibold">{match.name ?? t('common.notProvided')}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('pages.report.ai.matchMeta', {
                        confidence: match.confidence,
                        score: match.score,
                      })}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {match.summary.city ?? t('common.notProvided')}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground leading-snug line-clamp-2">
                      {buildReasonSummary(match, t)}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {match.reasonSignals.photoNearDuplicate ? (
                        <span className="truncate rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                          {t('pages.report.ai.reasons.photoNearDuplicate')}
                        </span>
                      ) : null}
                      {match.reasonSignals.sameType ? (
                        <span className="truncate rounded-full bg-cyan-100 px-1.5 py-0.5 text-[10px] text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-300">
                          {t('pages.report.ai.reasons.sameType')}
                        </span>
                      ) : null}
                      {match.reasonSignals.sameBreed ? (
                        <span className="truncate rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] text-sky-800 dark:bg-sky-900/50 dark:text-sky-300">
                          {t('pages.report.ai.reasons.sameBreed')}
                        </span>
                      ) : null}
                      {match.reasonSignals.sameDistrict ? (
                        <span className="truncate rounded-full bg-cyan-50 px-1.5 py-0.5 text-[10px] text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400">
                          {t('pages.report.ai.reasons.sameDistrict')}
                        </span>
                      ) : null}
                      {!match.reasonSignals.sameDistrict && match.reasonSignals.sameRegion ? (
                        <span className="truncate rounded-full bg-cyan-50 px-1.5 py-0.5 text-[10px] text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400">
                          {t('pages.report.ai.reasons.sameRegion')}
                        </span>
                      ) : null}
                      {match.reasonSignals.recent ? (
                        <span className="truncate rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-800 dark:bg-slate-800 dark:text-slate-300">
                          {t('pages.report.ai.reasons.recent')}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 text-right">
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-7 border-cyan-200 px-2.5 text-xs hover:bg-cyan-50 hover:text-cyan-900 dark:border-cyan-800 dark:hover:bg-cyan-900/50 dark:hover:text-cyan-100">
                        <Link
                          href={buildAnimalDetailPath(locale, match)}
                          onClick={() => {
                            void postMatchEvent({
                              eventName: 'match_opened',
                              matchedAnimalId: match.id,
                              metadata: {
                                source: 'listing_quick_search',
                                score: match.score,
                                tier: match.tier,
                              },
                              nearExact: match.isNearExact,
                            });
                          }}>
                          {t('pages.report.ai.openListing')}
                        </Link>
                      </Button>
                    </div>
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
