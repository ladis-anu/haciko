'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, Sparkles } from 'lucide-react';

import type { AnimalBreed } from '#shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatAnimalColorLabel } from '@/lib/animal-colors';
import { resolveMatchMinScore } from '@/lib/report-matching/score-profiles';
import { clearAiState, loadAiState, persistAiState } from '@/lib/report-matching/ai-state-persistence';
import type { LoadedAiState } from '@/lib/report-matching/ai-state-persistence';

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
    sourceConfidences?: {
      gemini: number;
      hf: number | null;
    };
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
  scoreContributions?: {
    photo: number;
    breed: number;
    type: number;
    location: number;
    recency: number;
    capApplied: 'none' | 'breed_mismatch' | 'type_mismatch';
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
  strategy?: {
    noReliableMatches?: boolean;
    suppressedCount?: number;
  };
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
    hasStrongMatch: boolean;
    hasStrongOrNearMatch: boolean;
    matchIds: number[];
    sessionId: string;
    userContinued: boolean;
  }) => void;
}

interface MatchContextSnapshot {
  districtId: number | null;
  eventType: EventType;
  regionId: number | null;
}

interface PersistedReportAiState {
  analysisLocation: {
    districtId: number | null;
    regionId: number | null;
  };
  analysisTimestamp: number;
  inferred: {
    animalType: AnimalType | null;
    breedCandidatesDetailed: BreedCandidateDetailed[];
    colorHints: string[];
    gender: Gender;
    photoFingerprint: string | null;
    queryEmbedding: number[] | null;
    size: Size | null;
    typeConfidence: number;
    breedConfidence: number;
  };
  lastPrefillConfidence: number | null;
  lastMatchContext: MatchContextSnapshot | null;
  matches: MatchItem[];
  nearExact: boolean;
  noReliableMatches: boolean;
  sessionId: string;
  userContinued: boolean;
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
    // Ignore JSON parse errors and keep fallback.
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
  const [fileInputKey, setFileInputKey] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [nearExact, setNearExact] = useState(false);
  const [userContinued, setUserContinued] = useState(false);
  const [lastPrefillConfidence, setLastPrefillConfidence] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState<string>(createSessionId);
  const [noReliableMatches, setNoReliableMatches] = useState(false);
  const [analysisTimestamp, setAnalysisTimestamp] = useState<number | null>(null);
  const [analysisLocation, setAnalysisLocation] = useState<{
    districtId: number | null;
    regionId: number | null;
  } | null>(null);
  const [lastMatchContext, setLastMatchContext] = useState<MatchContextSnapshot | null>(null);
  const [restoredStaleResults, setRestoredStaleResults] = useState(false);
  const [inferredState, setInferredState] = useState<{
    animalType: AnimalType | null;
    breedCandidatesDetailed: BreedCandidateDetailed[];
    colorHints: string[];
    gender: Gender;
    photoFingerprint: string | null;
    queryEmbedding: number[] | null;
    size: Size | null;
    typeConfidence: number;
    breedConfidence: number;
  } | null>(null);
  const matchRequestSeqRef = useRef(0);

  const persistenceContext = useMemo(() => `report_form:${eventType}`, [eventType]);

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
  const breedNamesById = useMemo(() => new Map(breeds.map((breed) => [breed.id, breed.name])), [breeds]);
  const canReset = Boolean(
    selectedFile ||
    inferredState ||
    matches.length > 0 ||
    nearExact ||
    noReliableMatches ||
    errorMessage ||
    lastPrefillConfidence != null ||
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

  useEffect(() => {
    if (!analysisLocation) {
      setRestoredStaleResults(false);
      return;
    }

    const locationChanged = analysisLocation.regionId !== regionId || analysisLocation.districtId !== districtId;
    setRestoredStaleResults(locationChanged);
  }, [analysisLocation, districtId, regionId]);

  useEffect(() => {
    const loaded = loadAiState<PersistedReportAiState>(
      persistenceContext,
    ) as LoadedAiState<PersistedReportAiState> | null;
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
    setNearExact(state.nearExact ?? false);
    setUserContinued(state.userContinued ?? false);
    setLastPrefillConfidence(state.lastPrefillConfidence ?? null);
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

    const restoredMatchIds = (state.matches ?? []).slice(0, 5).map((match) => match.id);
    const restoredHasStrongMatch = (state.matches ?? []).slice(0, 5).some((match) => match.tier === 'strong');
    onAnalysisStateChange?.({
      hasMatches: restoredMatchIds.length > 0,
      hasNearExactMatch: Boolean(state.nearExact),
      hasStrongMatch: restoredHasStrongMatch,
      hasStrongOrNearMatch: (state.matches ?? [])
        .slice(0, 5)
        .some((match) => match.tier === 'strong' || match.tier === 'near_exact'),
      matchIds: restoredMatchIds,
      sessionId: state.sessionId || createSessionId(),
      userContinued: Boolean(state.userContinued),
    });
  }, [onAnalysisStateChange, persistenceContext]);

  useEffect(() => {
    if (!analysisTimestamp || !inferredState || !analysisLocation) {
      return;
    }

    persistAiState<PersistedReportAiState>(persistenceContext, {
      analysisLocation,
      analysisTimestamp,
      inferred: inferredState,
      lastPrefillConfidence,
      lastMatchContext,
      matches,
      nearExact,
      noReliableMatches,
      sessionId,
      userContinued,
    });
  }, [
    analysisLocation,
    analysisTimestamp,
    inferredState,
    lastPrefillConfidence,
    lastMatchContext,
    matches,
    nearExact,
    noReliableMatches,
    persistenceContext,
    sessionId,
    userContinued,
  ]);

  useEffect(() => {
    setUserContinued(false);
  }, [eventType]);

  const resetAssistant = useCallback(() => {
    const nextSessionId = createSessionId();
    setSessionId(nextSessionId);
    setSelectedFile(null);
    setFileInputKey((value) => value + 1);
    setPreviewUrl(null);
    setIsProcessing(false);
    setErrorMessage(null);
    setMatches([]);
    setNearExact(false);
    setUserContinued(false);
    setLastPrefillConfidence(null);
    setNoReliableMatches(false);
    setAnalysisTimestamp(null);
    setAnalysisLocation(null);
    setLastMatchContext(null);
    setRestoredStaleResults(false);
    setInferredState(null);
    clearAiState(persistenceContext);
    onAnalysisStateChange?.({
      hasMatches: false,
      hasNearExactMatch: false,
      hasStrongMatch: false,
      hasStrongOrNearMatch: false,
      matchIds: [],
      sessionId: nextSessionId,
      userContinued: false,
    });
  }, [onAnalysisStateChange, persistenceContext]);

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
        eventType,
        gender: input.gender,
        includeSameEventType: false,
        limit: 8,
        minScore: minScoreThreshold,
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
      const hasStrongMatch = displayedMatches.some((match) => match.tier === 'strong');
      const hasStrongOrNear = displayedMatches.some((match) => match.tier === 'strong' || match.tier === 'near_exact');
      const topMatchIds = displayedMatches.map((match) => match.id);

      setMatches(matchJson.matches);
      setNearExact(matchJson.hasNearExactMatch);
      setNoReliableMatches(nextNoReliableMatches);
      setAnalysisTimestamp(Date.now());
      setAnalysisLocation({ districtId, regionId });
      setLastMatchContext({ districtId, eventType, regionId });
      setUserContinued(false);

      onAnalysisStateChange?.({
        hasMatches: displayedMatches.length > 0,
        hasNearExactMatch: matchJson.hasNearExactMatch,
        hasStrongMatch,
        hasStrongOrNearMatch: hasStrongOrNear,
        matchIds: topMatchIds,
        sessionId,
        userContinued: false,
      });

      return {
        hasStrongMatch,
        hasStrongOrNear,
        matchJson,
        nextNoReliableMatches,
        sameEventFallbackUsed,
        topMatchIds,
      };
    },
    [districtId, eventType, fetchMatches, minScoreThreshold, onAnalysisStateChange, regionId, sessionId],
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
      const color = localizeColorHints(inferred.colorHints, t).join(', ');

      onApplyPrefill({
        animalType: resolvedAnimalType,
        breedId: resolvedBreedId,
        color,
        gender: inferred.gender,
        size: inferred.size,
      });

      setLastPrefillConfidence(inferred.confidence);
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
        colorHints: inferred.colorHints,
        gender: inferred.gender,
        photoFingerprint: analyzeJson.photoFingerprint ?? null,
        queryEmbedding: Array.isArray(analyzeJson.queryEmbedding) ? analyzeJson.queryEmbedding : null,
        size: inferred.size,
        typeConfidence: inferred.typeConfidence ?? inferred.confidence,
        breedConfidence: inferred.breedConfidence ?? 0,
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
          inferredAnimalType: resolvedAnimalType,
          inferredBreedCandidate: inferred.breedCandidates[0] ?? null,
          inferredBreedConfidence: inferred.breedConfidence ?? null,
          inferredBreedId: resolvedBreedId,
          inferredConfidence: inferred.confidence,
          inferredTypeConfidence: inferred.typeConfidence ?? null,
          lowConfidenceSuppressed: nextNoReliableMatches,
          minScoreUsed: minScoreThreshold,
          photoFingerprintProvided: Boolean(analyzeJson.photoFingerprint),
          restoredStaleResults,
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
            highConfidenceCount: displayedMatches.length,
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

  useEffect(() => {
    if (isProcessing || !inferredState) {
      return;
    }

    const contextIsCurrent =
      lastMatchContext?.eventType === eventType &&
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
  }, [breeds, districtId, eventType, inferredState, isProcessing, lastMatchContext, regionId, runMatchesForInput]);

  return (
    <Card className="relative overflow-hidden border-cyan-200/40 bg-gradient-to-br from-cyan-50/50 via-background to-emerald-50/50 dark:border-cyan-800/30 dark:from-cyan-950/20 dark:via-background dark:to-emerald-950/20">
      <div className="absolute inset-0 bg-grid-black/[0.02] dark:bg-grid-white/[0.02]" />
      <CardHeader className="relative pb-3">
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-cyan-500" />
          <span className="bg-gradient-to-r from-cyan-600 to-emerald-500 bg-clip-text text-transparent dark:from-cyan-400 dark:to-emerald-300">
            {t('pages.report.ai.title')}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="relative space-y-5">
        <p className="text-sm text-muted-foreground">{t('pages.report.ai.description')}</p>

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
                t('pages.report.ai.analyzeCta')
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
                className="h-auto w-full transition-opacity duration-300"
              />
              {isProcessing && <div className="absolute inset-0 animate-pulse bg-cyan-500/10" />}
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

        {lastPrefillConfidence != null ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 duration-500 delay-100 fill-mode-both">
            {t('pages.report.ai.prefillApplied', { confidence: Math.round(lastPrefillConfidence * 100) })}
          </div>
        ) : null}

        {restoredStaleResults ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {t('pages.report.ai.staleResultsWarning')}
          </div>
        ) : null}

        {nearExact ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 duration-500 delay-200 fill-mode-both">
            {t('pages.report.ai.nearExactWarning')}
          </div>
        ) : null}

        {hasStrongOrNearMatch && topMatches[0] ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 space-y-2 rounded-md border border-cyan-200 bg-cyan-50/50 px-3 py-3 duration-500 delay-300 fill-mode-both dark:border-cyan-800/50 dark:bg-cyan-950/20">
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
                className="border-cyan-200 hover:bg-cyan-50 hover:text-cyan-900 dark:border-cyan-800 dark:hover:bg-cyan-900/50 dark:hover:text-cyan-100"
                onClick={() => {
                  setUserContinued(true);
                  onAnalysisStateChange?.({
                    hasMatches: topMatches.length > 0,
                    hasNearExactMatch: nearExact,
                    hasStrongMatch: topMatches.some((match) => match.tier === 'strong'),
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

        {noReliableMatches && !isProcessing ? (
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            {t('pages.report.ai.noReliableMatches')}
          </div>
        ) : null}

        {topMatches.length ? (
          <div className="animate-in fade-in slide-in-from-bottom-2 space-y-3 duration-500 delay-400 fill-mode-both">
            <h3 className="text-sm font-medium">{t('pages.report.ai.closestMatches')}</h3>
            <div className="grid grid-cols-1 gap-3">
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
                      {match.reasonSignals.photoNearDuplicate ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                          {t('pages.report.ai.reasons.photoNearDuplicate')}
                        </span>
                      ) : null}
                      {match.reasonSignals.sameType ? (
                        <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[11px] text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-300">
                          {t('pages.report.ai.reasons.sameType')}
                        </span>
                      ) : null}
                      {match.reasonSignals.sameBreed ? (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] text-sky-800 dark:bg-sky-900/50 dark:text-sky-300">
                          {t('pages.report.ai.reasons.sameBreed')}
                        </span>
                      ) : null}
                      {match.reasonSignals.sameDistrict ? (
                        <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[11px] text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400">
                          {t('pages.report.ai.reasons.sameDistrict')}
                        </span>
                      ) : null}
                      {!match.reasonSignals.sameDistrict && match.reasonSignals.sameRegion ? (
                        <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[11px] text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400">
                          {t('pages.report.ai.reasons.sameRegion')}
                        </span>
                      ) : null}
                      {match.reasonSignals.recent ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-300">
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
                      className="mt-1 w-full border-cyan-200 hover:bg-cyan-50 hover:text-cyan-900 dark:border-cyan-800 dark:hover:bg-cyan-900/50 dark:hover:text-cyan-100">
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
