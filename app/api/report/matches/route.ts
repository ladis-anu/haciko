import { NextResponse } from 'next/server';
import { z } from 'zod';

import {
  buildCandidateEmbedding,
  buildProbeEmbedding,
  cosineSimilarity,
  REPORT_EMBEDDING_DIMENSIONS,
} from '@/lib/report-matching/embedding';
import { MATCH_THRESHOLDS, resolveMatchTier, scoreMatch } from '@/lib/report-matching/score';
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
  districtId: z.number().int().positive().optional(),
  regionId: z.number().int().positive().optional(),
  gender: z.enum(['male', 'female', 'unknown']).optional(),
  size: z.enum(['tiny', 'small', 'medium', 'large']).optional(),
  colorCodes: z.array(z.string().trim().min(1)).max(5).optional(),
  limit: z.number().int().min(1).max(20).default(8),
  minScore: z.number().min(0).max(100).optional(),
  includeSameEventType: z.boolean().default(false),
  queryEmbedding: z.array(z.number().finite()).length(REPORT_EMBEDDING_DIMENSIONS).optional(),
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
    visualStrong: boolean;
    recent: boolean;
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

interface LocationTuning {
  districtPriorityRelaxed: boolean;
  sameDistrictCandidates: number;
  sameRegionCandidates: number;
}

function getLocationPriority(match: RankedMatch, probe: MatchProbe, tuning: LocationTuning): number {
  if (probe.districtId) {
    if (match.summary.districtId === probe.districtId) {
      return 0;
    }

    if (probe.regionId && match.summary.regionId === probe.regionId) {
      return tuning.districtPriorityRelaxed ? 0 : 1;
    }

    return 2;
  }

  if (probe.regionId && match.summary.regionId === probe.regionId) {
    return 0;
  }

  return 1;
}

function sortMatches(items: RankedMatch[], probe: MatchProbe, tuning: LocationTuning): RankedMatch[] {
  const sorted: RankedMatch[] = [];

  for (const item of items) {
    let insertionIndex = sorted.length;
    const itemPriority = getLocationPriority(item, probe, tuning);

    for (let i = 0; i < sorted.length; i += 1) {
      const current = sorted[i];
      const currentPriority = getLocationPriority(current, probe, tuning);

      if (itemPriority < currentPriority) {
        insertionIndex = i;
        break;
      }

      if (itemPriority === currentPriority && current.confidence < item.confidence) {
        insertionIndex = i;
        break;
      }
    }

    sorted.splice(insertionIndex, 0, item);
  }

  return sorted;
}

function buildLocationTuning(probe: MatchProbe, candidates: MatchCandidate[]): LocationTuning {
  const sameDistrictCandidates =
    probe.districtId == null
      ? 0
      : candidates.filter((candidate) => candidate.districtId != null && candidate.districtId === probe.districtId)
          .length;

  const sameRegionCandidates =
    probe.regionId == null
      ? 0
      : candidates.filter((candidate) => candidate.regionId != null && candidate.regionId === probe.regionId).length;

  const districtPriorityRelaxed = Boolean(
    probe.districtId && probe.regionId && sameDistrictCandidates < 3 && sameRegionCandidates >= 5,
  );

  return {
    districtPriorityRelaxed,
    sameDistrictCandidates,
    sameRegionCandidates,
  };
}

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

function isMissingFunctionError(error: unknown, functionName: string): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const maybe = error as { code?: unknown; message?: unknown };
  const code = typeof maybe.code === 'string' ? maybe.code : '';
  const message = typeof maybe.message === 'string' ? maybe.message : '';

  return code === '42883' || code === 'PGRST202' || message.includes(functionName);
}

async function loadAnnCandidateIds(queryEmbedding: number[], count: number): Promise<number[] | null> {
  const admin = createSupabaseAdminClient();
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

async function loadOrBuildStoredEmbeddings(candidates: MatchCandidate[]): Promise<Map<number, number[]>> {
  const fallback = new Map<number, number[]>();
  for (const candidate of candidates) {
    fallback.set(candidate.id, buildCandidateEmbedding(candidate));
  }

  if (candidates.length === 0) {
    return fallback;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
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

    const annCandidateIds = queryEmbedding ? await loadAnnCandidateIds(queryEmbedding, ANN_CANDIDATE_LIMIT) : null;
    const prefilteredCandidateIds = annCandidateIds && annCandidateIds.length > 0 ? annCandidateIds : null;

    const selectBase =
      'id,event_type,status,animal_type,breed_id,gender,size,color,region_id,district_id,event_date,last_seen,city,name,photo_url';

    let data: AnimalRow[] | null = null;
    let queryError: unknown = null;

    let queryWithColor = supabase
      .from('animal')
      .select(`${selectBase},color_codes`)
      .in('event_type', eventsToInclude)
      .neq('status', 'saved')
      .order('last_seen', { ascending: false, nullsFirst: false });

    if (prefilteredCandidateIds) {
      queryWithColor = queryWithColor.in('id', prefilteredCandidateIds);
    }

    ({ data, error: queryError } = await queryWithColor.limit(
      prefilteredCandidateIds
        ? Math.min(FALLBACK_CANDIDATE_LIMIT, prefilteredCandidateIds.length)
        : FALLBACK_CANDIDATE_LIMIT,
    ));

    if (queryError && isMissingColorCodesColumnError(queryError)) {
      let queryWithoutColor = supabase
        .from('animal')
        .select(selectBase)
        .in('event_type', eventsToInclude)
        .neq('status', 'saved')
        .order('last_seen', { ascending: false, nullsFirst: false });

      if (prefilteredCandidateIds) {
        queryWithoutColor = queryWithoutColor.in('id', prefilteredCandidateIds);
      }

      ({ data, error: queryError } = await queryWithoutColor.limit(
        prefilteredCandidateIds
          ? Math.min(FALLBACK_CANDIDATE_LIMIT, prefilteredCandidateIds.length)
          : FALLBACK_CANDIDATE_LIMIT,
      ));
    }

    if (queryError) {
      throw queryError;
    }

    const candidateRows = (data ?? []).map((row) => ({ candidate: toCandidate(row), row }));
    const locationTuning = buildLocationTuning(
      probe,
      candidateRows.map((entry) => entry.candidate),
    );

    const storedEmbeddings = queryEmbedding
      ? await loadOrBuildStoredEmbeddings(candidateRows.map((entry) => entry.candidate))
      : new Map<number, number[]>();

    const ranked = sortMatches(
      candidateRows.map(({ candidate, row }) => {
        const scored = scoreMatch(probe, candidate);

        const metadataScore = scored.score;
        const candidateEmbedding = queryEmbedding
          ? (storedEmbeddings.get(candidate.id) ?? buildCandidateEmbedding(candidate))
          : null;
        const visualSimilarity =
          queryEmbedding && candidateEmbedding
            ? Number((Math.max(0, cosineSimilarity(queryEmbedding, candidateEmbedding)) * 100).toFixed(2))
            : null;

        const blendedScore =
          visualSimilarity == null ? metadataScore : Math.round(metadataScore * 0.78 + visualSimilarity * 0.22);

        const sameDistrict = Boolean(probe.districtId && candidate.districtId === probe.districtId);
        const sameRegion = Boolean(probe.regionId && candidate.regionId === probe.regionId);
        const sameBreed = Boolean(probe.breedId && candidate.breedId === probe.breedId);
        const visualStrong = (visualSimilarity ?? 0) >= 80;
        const recent = Boolean(
          candidate.lastSeen && Date.now() - new Date(candidate.lastSeen).getTime() <= 14 * 24 * 60 * 60 * 1000,
        );

        const districtBoost = sameDistrict ? 3 : 0;
        const regionBoost = !sameDistrict && sameRegion ? 1 : 0;
        const regionFallbackBoost =
          locationTuning.districtPriorityRelaxed && sameRegion && !sameDistrict && probe.districtId != null ? 2 : 0;

        const adjustedScore = Math.min(100, blendedScore + districtBoost + regionBoost + regionFallbackBoost);

        return {
          confidence: adjustedScore,
          id: row.id,
          isNearExact: blendedScore >= MATCH_THRESHOLDS.nearExact,
          metadataScore,
          name: row.name,
          photoUrl: row.photo_url,
          score: blendedScore,
          tier: resolveMatchTier(blendedScore),
          visualSimilarity,
          reasonSignals: {
            sameDistrict,
            sameRegion,
            sameBreed,
            visualStrong,
            recent,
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
        };
      }),
      probe,
      locationTuning,
    );

    const minimumScore = Math.round(input.minScore ?? MATCH_THRESHOLDS.possible);
    const hasNearExactMatch = ranked.some((item) => item.isNearExact);
    const precisionFilteredMatches = ranked.filter((item) => item.score >= minimumScore);
    const paginatedMatches = (precisionFilteredMatches.length > 0 ? precisionFilteredMatches : ranked).slice(
      0,
      input.limit,
    );

    return NextResponse.json({
      hasNearExactMatch,
      matches: paginatedMatches,
      strategy: {
        annCandidateCount: prefilteredCandidateIds?.length ?? 0,
        candidateSource: prefilteredCandidateIds ? 'ann_prefilter' : 'recency_scan',
        considersSameEventType: input.includeSameEventType,
        districtPriorityRelaxed: locationTuning.districtPriorityRelaxed,
        oppositeEventType,
        precisionMode: 'high',
        minScore: minimumScore,
        sameDistrictCandidates: locationTuning.sameDistrictCandidates,
        sameRegionCandidates: locationTuning.sameRegionCandidates,
      },
    });
  } catch (error) {
    console.error('Error matching report candidates:', error);
    return NextResponse.json({ error: 'Failed to calculate candidate matches.' }, { status: 500 });
  }
}
