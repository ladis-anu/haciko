import { NextResponse } from 'next/server';
import { z } from 'zod';

import {
  REPORT_EMBEDDING_DIMENSIONS,
  buildCandidateEmbedding,
  buildProbeEmbedding,
  cosineSimilarity,
} from '@/lib/report-matching/embedding';
import {
  PHOTO_FINGERPRINT_ALGORITHM,
  isValidPhotoFingerprint,
  photoFingerprintSimilarity,
} from '@/lib/report-matching/photo-fingerprint';
import { MATCH_THRESHOLDS, resolveMatchTier } from '@/lib/report-matching/score';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type {
  MatchCandidate,
  MatchEventType,
  MatchProbe,
  MatchTier,
  MatchableAnimalType,
  MatchableGender,
  MatchableSize,
} from '@/lib/report-matching/score';

const EMBEDDING_VERSION = 1;
const ANN_CANDIDATE_LIMIT = 220;
const FALLBACK_CANDIDATE_LIMIT = 400;

const requestSchema = z.object({
  eventType: z.enum(['lost', 'found']),
  animalType: z.enum(['dog', 'cat', 'bird', 'other']).optional(),
  breedId: z.number().int().positive().optional(),
  breedConfidence: z.number().min(0).max(1).optional(),
  districtId: z.number().int().positive().optional(),
  regionId: z.number().int().positive().optional(),
  gender: z.enum(['male', 'female', 'unknown']).optional(),
  size: z.enum(['tiny', 'small', 'medium', 'large']).optional(),
  colorCodes: z.array(z.string().trim().min(1)).max(5).optional(),
  limit: z.number().int().min(1).max(20).default(8),
  minScore: z.number().min(0).max(100).optional(),
  includeSameEventType: z.boolean().default(false),
  queryEmbedding: z.array(z.number().finite()).length(REPORT_EMBEDDING_DIMENSIONS).optional(),
  photoFingerprint: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{16}$/)
    .optional(),
  typeConfidence: z.number().min(0).max(1).optional(),
  analysisVersion: z.enum(['v1', 'v2']).default('v2'),
});

type AnimalRow = {
  id: number;
  event_type: MatchEventType;
  status: string | null;
  animal_type: MatchableAnimalType | null;
  breed_id: number | null;
  gender: MatchableGender | null;
  size: MatchableSize | null;
  color_codes?: string[] | null;
  color: string | null;
  region_id: number | null;
  district_id: number | null;
  event_date: string | null;
  last_seen: string | null;
  city: string | null;
  name: string | null;
  photo_url: string | null;
};

type ImageFeatureRow = {
  animal_id: number;
  embedding: number[] | null;
};

type PhotoFingerprintRow = {
  animal_id: number;
  algorithm: string;
  fingerprint: string;
};

type AnnMatchRow = {
  animal_id: number | string;
};

type RankedMatch = {
  confidence: number;
  id: number;
  isNearExact: boolean;
  metadataScore: number;
  name: string | null;
  photoUrl: string | null;
  score: number;
  tier: MatchTier;
  visualSimilarity: number | null;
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
  scoreContributions: {
    photo: number;
    breed: number;
    type: number;
    location: number;
    recency: number;
    capApplied: 'none' | 'breed_mismatch' | 'type_mismatch';
  };
  summary: {
    animalType: MatchableAnimalType | null;
    breedId: number | null;
    city: string | null;
    color: string | null;
    districtId: number | null;
    eventType: MatchEventType;
    gender: MatchableGender | null;
    lastSeen: string | null;
    regionId: number | null;
    size: MatchableSize | null;
    status: string | null;
  };
};

function isMissingColorCodesColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const maybe = error as { code?: unknown; message?: unknown };
  const code = typeof maybe.code === 'string' ? maybe.code : '';
  const message = typeof maybe.message === 'string' ? maybe.message : '';

  return (
    code === '42703' ||
    code === 'PGRST204' ||
    message.includes("Could not find the 'color_codes' column") ||
    message.includes('column color_codes does not exist')
  );
}

function isMissingTableError(error: unknown, tableName: string): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const maybe = error as { code?: unknown; message?: unknown };
  const code = typeof maybe.code === 'string' ? maybe.code : '';
  const message = typeof maybe.message === 'string' ? maybe.message : '';

  return code === '42P01' || code === 'PGRST205' || message.includes(tableName);
}

function isMissingFunctionError(error: unknown, functionName: string): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const maybe = error as { code?: unknown; message?: unknown };
  const code = typeof maybe.code === 'string' ? maybe.code : '';
  const message = typeof maybe.message === 'string' ? maybe.message : '';

  return code === '42883' || code === 'PGRST202' || message.includes(functionName);
}

function extractColorCodesFromColor(color: string | null | undefined): string[] {
  if (!color) {
    return [];
  }

  return color
    .split(/[/,+;]| and | a | i /gi)
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length > 0)
    .slice(0, 5);
}

function toCandidate(row: AnimalRow): MatchCandidate {
  return {
    animalType: row.animal_type,
    breedId: row.breed_id,
    colorCodes: Array.isArray(row.color_codes)
      ? row.color_codes.filter((value): value is string => typeof value === 'string')
      : extractColorCodesFromColor(row.color),
    districtId: row.district_id,
    eventDate: row.event_date,
    eventType: row.event_type,
    gender: row.gender,
    id: row.id,
    lastSeen: row.last_seen,
    regionId: row.region_id,
    size: row.size,
    status: row.status,
  };
}

function normalizeEmbedding(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }

  if (raw.length !== REPORT_EMBEDDING_DIMENSIONS) {
    return null;
  }

  const values: number[] = [];
  for (const item of raw) {
    const value = typeof item === 'number' ? item : Number(item);
    if (!Number.isFinite(value)) {
      return null;
    }
    values.push(value);
  }

  return values;
}

function toVectorLiteral(embedding: number[]): string {
  const normalized = embedding.map((value) => Number(value.toFixed(6)));
  return `[${normalized.join(',')}]`;
}

async function loadAnnCandidateIds(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  queryEmbedding: number[],
  count: number,
): Promise<number[] | null> {
  if (!admin) {
    return null;
  }

  const safeCount = Math.max(1, Math.min(500, Math.round(count)));
  const { data, error } = await admin.rpc('match_animal_embeddings', {
    p_embedding_version: EMBEDDING_VERSION,
    p_match_count: safeCount,
    p_query_embedding: toVectorLiteral(queryEmbedding),
  });

  if (error) {
    if (
      !isMissingFunctionError(error, 'match_animal_embeddings') &&
      !isMissingTableError(error, 'animal_image_feature')
    ) {
      console.error(error);
    }
    return null;
  }

  if (!Array.isArray(data)) {
    return null;
  }

  const ids: number[] = [];
  for (const row of data as AnnMatchRow[]) {
    const rawId = row?.animal_id;
    const id = typeof rawId === 'number' ? rawId : Number(rawId);
    if (Number.isInteger(id) && id > 0) {
      ids.push(id);
    }
  }

  return [...new Set(ids)];
}

async function loadOrBuildStoredEmbeddings(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  candidates: MatchCandidate[],
): Promise<Map<number, number[]>> {
  const fallback = new Map<number, number[]>();
  for (const candidate of candidates) {
    fallback.set(candidate.id, buildCandidateEmbedding(candidate));
  }

  if (candidates.length === 0 || !admin) {
    return fallback;
  }

  const candidateIds = candidates.map((candidate) => candidate.id);

  const { data, error } = await admin
    .from('animal_image_feature')
    .select('animal_id,embedding')
    .eq('embedding_version', EMBEDDING_VERSION)
    .in('animal_id', candidateIds);

  if (error) {
    if (!isMissingTableError(error, 'animal_image_feature')) {
      console.error(error);
    }
    return fallback;
  }

  const embeddingByAnimalId = new Map<number, number[]>();
  for (const row of (data ?? []) as ImageFeatureRow[]) {
    const normalized = normalizeEmbedding(row.embedding);
    if (normalized) {
      embeddingByAnimalId.set(row.animal_id, normalized);
    }
  }

  const missingRows = candidates
    .filter((candidate) => !embeddingByAnimalId.has(candidate.id))
    .map((candidate) => {
      const embedding = fallback.get(candidate.id);
      return embedding
        ? {
            animal_id: candidate.id,
            embedding,
            embedding_vector: toVectorLiteral(embedding),
            embedding_version: EMBEDDING_VERSION,
            source: 'deterministic_v1',
          }
        : null;
    })
    .filter(
      (
        row,
      ): row is {
        animal_id: number;
        embedding: number[];
        embedding_vector: string;
        embedding_version: number;
        source: string;
      } => Boolean(row),
    );

  if (missingRows.length > 0) {
    const { error: upsertError } = await admin
      .from('animal_image_feature')
      .upsert(missingRows, { onConflict: 'animal_id,embedding_version' });

    if (upsertError && !isMissingTableError(upsertError, 'animal_image_feature')) {
      console.error(upsertError);
    }
  }

  for (const candidate of candidates) {
    if (!embeddingByAnimalId.has(candidate.id)) {
      const embedding = fallback.get(candidate.id);
      if (embedding) {
        embeddingByAnimalId.set(candidate.id, embedding);
      }
    }
  }

  return embeddingByAnimalId;
}

async function loadStoredFingerprints(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  candidateIds: number[],
): Promise<Map<number, string>> {
  const out = new Map<number, string>();

  if (!admin || candidateIds.length === 0) {
    return out;
  }

  const { data, error } = await admin
    .from('animal_photo_fingerprint')
    .select('animal_id,algorithm,fingerprint')
    .eq('algorithm', PHOTO_FINGERPRINT_ALGORITHM)
    .in('animal_id', candidateIds);

  if (error) {
    if (!isMissingTableError(error, 'animal_photo_fingerprint')) {
      console.error(error);
    }

    return out;
  }

  for (const row of (data ?? []) as PhotoFingerprintRow[]) {
    if (!isValidPhotoFingerprint(row.fingerprint)) {
      continue;
    }

    out.set(row.animal_id, row.fingerprint.toLowerCase());
  }

  return out;
}

function recencyScore01(referenceDate: string | null): number {
  if (!referenceDate) {
    return 0;
  }

  const parsed = Date.parse(referenceDate);
  if (Number.isNaN(parsed)) {
    return 0;
  }

  const days = Math.max(0, (Date.now() - parsed) / (24 * 60 * 60 * 1000));
  if (days <= 3) {
    return 1;
  }
  if (days <= 7) {
    return 0.85;
  }
  if (days <= 14) {
    return 0.65;
  }
  if (days <= 30) {
    return 0.35;
  }
  if (days <= 60) {
    return 0.15;
  }
  return 0;
}

function typeScore01(probe: MatchProbe, candidate: MatchCandidate): number {
  if (!probe.animalType || !candidate.animalType) {
    return 0.45;
  }

  return probe.animalType === candidate.animalType ? 1 : 0;
}

function breedScore01(probe: MatchProbe, candidate: MatchCandidate): number {
  if (!probe.breedId || !candidate.breedId) {
    return 0.35;
  }

  return probe.breedId === candidate.breedId ? 1 : 0;
}

function locationScore01(probe: MatchProbe, candidate: MatchCandidate): number {
  if (probe.districtId && candidate.districtId && probe.districtId === candidate.districtId) {
    return 1;
  }

  if (probe.regionId && candidate.regionId && probe.regionId === candidate.regionId) {
    return 0.7;
  }

  if (probe.regionId || probe.districtId) {
    return 0;
  }

  return 0.3;
}

function locationPriority(probe: MatchProbe, candidate: MatchCandidate): number {
  if (probe.districtId && candidate.districtId === probe.districtId) {
    return 0;
  }

  if (probe.regionId && candidate.regionId === probe.regionId) {
    return 1;
  }

  return 2;
}

function normalizePhotoScore(photoScore: number | null, visualScore: number | null): number {
  if (photoScore != null) {
    return Math.max(0, Math.min(100, photoScore));
  }

  if (visualScore != null) {
    return Math.max(0, Math.min(100, visualScore));
  }

  return 0;
}

function toEffectiveConfidence(value: number | undefined, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(1, value));
  }

  return fallback;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = requestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          details: parsed.error.flatten(),
          error: 'Invalid request body.',
        },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const oppositeEventType: MatchEventType = input.eventType === 'lost' ? 'found' : 'lost';
    const eventsToInclude = input.includeSameEventType ? [oppositeEventType, input.eventType] : [oppositeEventType];

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const admin = createSupabaseAdminClient();

    const probe: MatchProbe = {
      animalType: input.animalType,
      breedId: input.breedId,
      colorCodes: input.colorCodes,
      districtId: input.districtId,
      eventType: input.eventType,
      gender: input.gender,
      regionId: input.regionId,
      size: input.size,
    };

    const probeEmbedding = buildProbeEmbedding(probe);
    const incomingQueryEmbedding = input.queryEmbedding;
    const queryEmbedding = incomingQueryEmbedding
      ? probeEmbedding.map((value, index) => (value + (incomingQueryEmbedding[index] ?? 0)) / 2)
      : null;

    const queryFingerprint = input.photoFingerprint?.toLowerCase() ?? null;

    const annCandidateIds = queryEmbedding
      ? await loadAnnCandidateIds(admin, queryEmbedding, ANN_CANDIDATE_LIMIT)
      : null;
    const prefilteredCandidateIds = annCandidateIds && annCandidateIds.length > 0 ? annCandidateIds : null;

    const minimumScore = Math.round(input.minScore ?? MATCH_THRESHOLDS.possible);
    const selectBase =
      'id,event_type,status,animal_type,breed_id,gender,size,color,region_id,district_id,event_date,last_seen,city,name,photo_url';

    const loadCandidateRows = async (candidateIds: number[] | null): Promise<AnimalRow[]> => {
      let data: AnimalRow[] | null = null;
      let queryError: unknown = null;

      let queryWithColor = supabase
        .from('animal')
        .select(`${selectBase},color_codes`)
        .in('event_type', eventsToInclude)
        .neq('status', 'saved')
        .order('last_seen', { ascending: false, nullsFirst: false });

      if (candidateIds && candidateIds.length > 0) {
        queryWithColor = queryWithColor.in('id', candidateIds);
      }

      const candidateLimit =
        candidateIds && candidateIds.length > 0
          ? Math.min(FALLBACK_CANDIDATE_LIMIT, candidateIds.length)
          : FALLBACK_CANDIDATE_LIMIT;

      ({ data, error: queryError } = await queryWithColor.limit(candidateLimit));

      if (queryError && isMissingColorCodesColumnError(queryError)) {
        let queryWithoutColor = supabase
          .from('animal')
          .select(selectBase)
          .in('event_type', eventsToInclude)
          .neq('status', 'saved')
          .order('last_seen', { ascending: false, nullsFirst: false });

        if (candidateIds && candidateIds.length > 0) {
          queryWithoutColor = queryWithoutColor.in('id', candidateIds);
        }

        ({ data, error: queryError } = await queryWithoutColor.limit(candidateLimit));
      }

      if (queryError) {
        throw queryError;
      }

      return data ?? [];
    };

    const effectiveTypeConfidence = toEffectiveConfidence(input.typeConfidence, probe.animalType ? 0.75 : 0);
    const effectiveBreedConfidence = toEffectiveConfidence(input.breedConfidence, probe.breedId ? 0.75 : 0);

    const evaluateCandidates = async (rows: AnimalRow[]) => {
      const candidateRows = rows.map((row) => ({ candidate: toCandidate(row), row }));
      const candidates = candidateRows.map((entry) => entry.candidate);
      const candidateIds = candidates.map((candidate) => candidate.id);

      const [storedEmbeddings, storedFingerprints] = await Promise.all([
        queryEmbedding ? loadOrBuildStoredEmbeddings(admin, candidates) : Promise.resolve(new Map<number, number[]>()),
        queryFingerprint ? loadStoredFingerprints(admin, candidateIds) : Promise.resolve(new Map<number, string>()),
      ]);

      const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate] as const));

      const ranked: RankedMatch[] = candidateRows
        .map(({ candidate, row }) => {
          const metadataScore = 0;

          const candidateEmbedding = queryEmbedding
            ? (storedEmbeddings.get(candidate.id) ?? buildCandidateEmbedding(candidate))
            : null;

          const embeddingVisualSimilarity =
            queryEmbedding && candidateEmbedding
              ? Number((Math.max(0, cosineSimilarity(queryEmbedding, candidateEmbedding)) * 100).toFixed(2))
              : null;

          const candidateFingerprint = storedFingerprints.get(candidate.id);
          const fingerprintSimilarity =
            queryFingerprint && candidateFingerprint
              ? photoFingerprintSimilarity(queryFingerprint, candidateFingerprint)
              : null;

          const photoSimilarity = normalizePhotoScore(fingerprintSimilarity, embeddingVisualSimilarity);
          const typeSimilarity = Math.round(typeScore01(probe, candidate) * 100);
          const breedSimilarity = Math.round(breedScore01(probe, candidate) * 100);
          const locationSimilarity = Math.round(locationScore01(probe, candidate) * 100);
          const recencySimilarity = Math.round(recencyScore01(candidate.lastSeen ?? candidate.eventDate) * 100);

          const weightedScoreRaw =
            photoSimilarity * 0.5 +
            breedSimilarity * 0.25 +
            typeSimilarity * 0.15 +
            locationSimilarity * 0.07 +
            recencySimilarity * 0.03;

          let finalScore = Math.round(weightedScoreRaw);
          let capApplied: 'none' | 'breed_mismatch' | 'type_mismatch' = 'none';

          const strongTypeMismatch =
            probe.animalType &&
            candidate.animalType &&
            probe.animalType !== candidate.animalType &&
            effectiveTypeConfidence >= 0.7;

          if (strongTypeMismatch) {
            finalScore = Math.min(finalScore, 35);
            capApplied = 'type_mismatch';
          }

          const highConfidenceBreedMismatch =
            probe.breedId &&
            candidate.breedId &&
            probe.breedId !== candidate.breedId &&
            effectiveBreedConfidence >= 0.7;

          if (highConfidenceBreedMismatch && capApplied !== 'type_mismatch') {
            finalScore = Math.min(finalScore, 45);
            capApplied = 'breed_mismatch';
          }

          finalScore = Math.max(0, Math.min(100, finalScore));

          const sameDistrict = Boolean(probe.districtId && candidate.districtId === probe.districtId);
          const sameRegion = Boolean(probe.regionId && candidate.regionId === probe.regionId);
          const sameBreed = Boolean(probe.breedId && candidate.breedId === probe.breedId);
          const sameType = Boolean(probe.animalType && candidate.animalType === probe.animalType);
          const visualStrong = photoSimilarity >= 80;
          const photoNearDuplicate = photoSimilarity >= 92;
          const recent = recencySimilarity >= 65;

          return {
            confidence: finalScore,
            id: row.id,
            isNearExact: finalScore >= MATCH_THRESHOLDS.nearExact,
            metadataScore,
            name: row.name,
            photoUrl: row.photo_url,
            score: finalScore,
            tier: resolveMatchTier(finalScore),
            visualSimilarity: Number(photoSimilarity.toFixed(2)),
            reasonSignals: {
              sameDistrict,
              sameRegion,
              sameBreed,
              sameType,
              breedConfidenceMatch: sameBreed && effectiveBreedConfidence >= 0.7,
              visualStrong,
              photoNearDuplicate,
              recent,
            },
            scoreContributions: {
              photo: Number((photoSimilarity * 0.5).toFixed(2)),
              breed: Number((breedSimilarity * 0.25).toFixed(2)),
              type: Number((typeSimilarity * 0.15).toFixed(2)),
              location: Number((locationSimilarity * 0.07).toFixed(2)),
              recency: Number((recencySimilarity * 0.03).toFixed(2)),
              capApplied,
            },
            summary: {
              animalType: row.animal_type,
              breedId: row.breed_id,
              city: row.city,
              color: row.color,
              districtId: row.district_id,
              eventType: row.event_type,
              gender: row.gender,
              lastSeen: row.last_seen,
              regionId: row.region_id,
              size: row.size,
              status: row.status,
            },
          } satisfies RankedMatch;
        })
        // oxlint-disable-next-line unicorn/no-array-sort
        .sort((left, right) => {
          if (left.score !== right.score) {
            return right.score - left.score;
          }

          const leftCandidate = candidateById.get(left.id);
          const rightCandidate = candidateById.get(right.id);

          if (leftCandidate && rightCandidate) {
            const leftPriority = locationPriority(probe, leftCandidate);
            const rightPriority = locationPriority(probe, rightCandidate);
            if (leftPriority !== rightPriority) {
              return leftPriority - rightPriority;
            }
          }

          return (right.visualSimilarity ?? 0) - (left.visualSimilarity ?? 0);
        });

      const reliableMatches = ranked.filter((item) => item.score >= minimumScore);

      return {
        fingerprintCoverage: queryFingerprint
          ? Number((storedFingerprints.size / Math.max(1, candidates.length)).toFixed(4))
          : 0,
        matches: reliableMatches.slice(0, input.limit),
        noReliableMatches: reliableMatches.length === 0,
        rankedCount: ranked.length,
        suppressedCount:
          reliableMatches.length === 0 ? ranked.length : Math.max(0, ranked.length - reliableMatches.length),
      };
    };

    const initialRows = await loadCandidateRows(prefilteredCandidateIds);
    let evaluation = await evaluateCandidates(initialRows);
    let candidateSource: 'ann_prefilter' | 'recency_scan' | 'ann_prefilter_with_recency_fallback' =
      prefilteredCandidateIds ? 'ann_prefilter' : 'recency_scan';
    let prefilterFallbackUsed = false;

    if (prefilteredCandidateIds && evaluation.noReliableMatches) {
      const fallbackRows = await loadCandidateRows(null);
      evaluation = await evaluateCandidates(fallbackRows);
      candidateSource = 'ann_prefilter_with_recency_fallback';
      prefilterFallbackUsed = true;
    }

    return NextResponse.json({
      hasNearExactMatch: evaluation.matches.some((item) => item.isNearExact),
      matches: evaluation.matches,
      strategy: {
        analysisVersion: input.analysisVersion,
        annCandidateCount: prefilteredCandidateIds?.length ?? 0,
        candidateSource,
        considersSameEventType: input.includeSameEventType,
        oppositeEventType,
        minScore: minimumScore,
        noReliableMatches: evaluation.noReliableMatches,
        photoFingerprintProvided: Boolean(queryFingerprint),
        prefilterFallbackUsed,
        fingerprintCoverage: evaluation.fingerprintCoverage,
        suppressedCount: evaluation.suppressedCount,
        evaluatedCandidateCount: evaluation.rankedCount,
      },
    });
  } catch (error) {
    console.error('Error matching report candidates:', error);
    return NextResponse.json({ error: 'Failed to calculate candidate matches.' }, { status: 500 });
  }
}
