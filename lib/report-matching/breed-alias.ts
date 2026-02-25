import type { SupabaseClient } from '@supabase/supabase-js';

import type { HfBreedPrediction } from '@/lib/report-matching/hf-client';
import type { MatchableAnimalType } from '@/lib/report-matching/score';

interface BreedRow {
  animal_type: MatchableAnimalType;
  id: number;
  name: string;
}

interface BreedAliasRow {
  alias: string;
  breed_id: number;
}

interface BreedIndexItem {
  animalType: MatchableAnimalType;
  breedId: number;
  breedName: string;
}

export interface BreedAliasIndex {
  byBreedId: Map<number, BreedIndexItem>;
  byNormalizedAlias: Map<string, BreedIndexItem>;
}

export interface BreedCandidateDetailed {
  animalType: MatchableAnimalType | null;
  breedId: number | null;
  confidence: number;
  name: string;
  source: 'fusion' | 'gemini' | 'hf';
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

export function normalizeBreedLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\p{L}\s]+/gu, ' ')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export async function loadBreedAliasIndex(supabase: SupabaseClient | null): Promise<BreedAliasIndex> {
  const byBreedId = new Map<number, BreedIndexItem>();
  const byNormalizedAlias = new Map<string, BreedIndexItem>();

  if (!supabase) {
    return {
      byBreedId,
      byNormalizedAlias,
    };
  }

  const { data: breedData, error: breedError } = await supabase.from('breed').select('id,name,animal_type');
  if (breedError) {
    throw breedError;
  }

  for (const row of (breedData ?? []) as BreedRow[]) {
    if (!Number.isInteger(row.id) || row.id <= 0 || typeof row.name !== 'string') {
      continue;
    }

    const item: BreedIndexItem = {
      animalType: row.animal_type,
      breedId: row.id,
      breedName: row.name,
    };

    byBreedId.set(row.id, item);

    const normalizedName = normalizeBreedLabel(row.name);
    if (normalizedName) {
      byNormalizedAlias.set(normalizedName, item);
    }
  }

  const { data: aliasData, error: aliasError } = await supabase.from('breed_alias').select('breed_id,alias');
  if (aliasError && !isMissingTableError(aliasError, 'breed_alias')) {
    throw aliasError;
  }

  for (const row of ((aliasData ?? []) as BreedAliasRow[]).filter((item) => item && typeof item.alias === 'string')) {
    const targetBreed = byBreedId.get(row.breed_id);
    if (!targetBreed) {
      continue;
    }

    const normalizedAlias = normalizeBreedLabel(row.alias);
    if (normalizedAlias) {
      byNormalizedAlias.set(normalizedAlias, targetBreed);
    }
  }

  return {
    byBreedId,
    byNormalizedAlias,
  };
}

export function resolveBreedLabel(label: string, index: BreedAliasIndex): BreedIndexItem | null {
  const normalized = normalizeBreedLabel(label);
  if (!normalized) {
    return null;
  }

  return index.byNormalizedAlias.get(normalized) ?? null;
}

function inferAnimalTypeFromKeywords(label: string): MatchableAnimalType | null {
  const normalized = normalizeBreedLabel(label);
  if (!normalized) {
    return null;
  }

  if (normalized.includes('cat') || normalized.includes('feline') || normalized.includes('kitten')) {
    return 'cat';
  }

  if (normalized.includes('dog') || normalized.includes('canine') || normalized.includes('puppy')) {
    return 'dog';
  }

  if (normalized.includes('bird')) {
    return 'bird';
  }

  return null;
}

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(1, Number(value.toFixed(4))));
}

function getGeminiSeedConfidence(baseConfidence: number, index: number): number {
  const calibratedBase = Math.max(0.45, Math.min(0.9, baseConfidence || 0.6));
  return clampConfidence(calibratedBase - index * 0.1);
}

interface MutableCandidate {
  animalType: MatchableAnimalType | null;
  breedId: number | null;
  confidence: number;
  label: string;
  source: 'fusion' | 'gemini' | 'hf';
}

function upsertCandidate(
  map: Map<string, MutableCandidate>,
  payload: {
    confidence: number;
    label: string;
    resolved: BreedIndexItem | null;
    source: 'gemini' | 'hf';
  },
): void {
  const key = payload.resolved
    ? `id:${payload.resolved.breedId}`
    : `name:${normalizeBreedLabel(payload.label) || payload.label.toLowerCase()}`;
  const normalizedLabel = payload.label.trim();
  const fallbackResolvedLabel = payload.resolved?.breedName?.trim() ?? '';
  const preferredLabel = normalizedLabel || fallbackResolvedLabel || payload.label;

  const existing = map.get(key);
  if (!existing) {
    map.set(key, {
      animalType: payload.resolved?.animalType ?? inferAnimalTypeFromKeywords(payload.label),
      breedId: payload.resolved?.breedId ?? null,
      confidence: clampConfidence(payload.confidence),
      label: preferredLabel,
      source: payload.source,
    });
    return;
  }

  const nextConfidence = clampConfidence(payload.confidence);
  if (preferredLabel && nextConfidence > existing.confidence) {
    existing.label = preferredLabel;
  }

  existing.confidence = clampConfidence(Math.max(existing.confidence, payload.confidence));
  if (payload.resolved && !existing.breedId) {
    existing.breedId = payload.resolved.breedId;
    existing.animalType = payload.resolved.animalType;
  }

  if (existing.source !== payload.source) {
    existing.source = 'fusion';
  }
}

export function fuseBreedCandidates(input: {
  geminiCandidates: string[];
  geminiConfidence: number;
  hfPredictions: HfBreedPrediction[];
  index: BreedAliasIndex;
}): BreedCandidateDetailed[] {
  const merged = new Map<string, MutableCandidate>();

  for (const [candidateIndex, candidate] of input.geminiCandidates.slice(0, 5).entries()) {
    const resolved = resolveBreedLabel(candidate, input.index);
    upsertCandidate(merged, {
      confidence: getGeminiSeedConfidence(input.geminiConfidence, candidateIndex),
      label: candidate,
      resolved,
      source: 'gemini',
    });
  }

  for (const prediction of input.hfPredictions.slice(0, 8)) {
    const resolved = resolveBreedLabel(prediction.label, input.index);
    upsertCandidate(merged, {
      confidence: prediction.score,
      label: prediction.label,
      resolved,
      source: 'hf',
    });
  }

  const output = Array.from(merged.values()).map((item) => ({
    animalType: item.animalType,
    breedId: item.breedId,
    confidence: clampConfidence(item.confidence),
    name: item.label,
    source: item.source,
  }));

  output.sort((left, right) => right.confidence - left.confidence);
  return output.slice(0, 8);
}

export function inferDominantAnimalType(candidates: BreedCandidateDetailed[]): MatchableAnimalType | null {
  for (const candidate of candidates) {
    if (candidate.animalType) {
      return candidate.animalType;
    }
  }

  return null;
}
