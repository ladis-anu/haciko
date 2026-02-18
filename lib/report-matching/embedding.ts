import type { MatchCandidate, MatchProbe, MatchableAnimalType, MatchableGender, MatchableSize } from './score';

export const REPORT_EMBEDDING_DIMENSIONS = 64;

interface ReportEmbeddingInput {
  animalType?: MatchableAnimalType | null;
  breedId?: number | null;
  breedCandidates?: string[];
  colorHints?: string[];
  description?: string | null;
  eventType?: 'lost' | 'found' | null;
  gender?: MatchableGender | null;
  regionId?: number | null;
  districtId?: number | null;
  size?: MatchableSize | null;
}

function hashToken(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = Math.imul(hash, 31) + value.charCodeAt(i);
    if (!Number.isFinite(hash)) {
      hash = 0;
    }
  }

  return Math.abs(hash);
}

function normalizeVector(values: number[]): number[] {
  let sumSquares = 0;
  for (const value of values) {
    sumSquares += value * value;
  }

  if (sumSquares <= 0) {
    return values;
  }

  const norm = Math.sqrt(sumSquares);
  return values.map((value) => Number((value / norm).toFixed(6)));
}

function tokenListFromDescription(description: string | null | undefined): string[] {
  if (!description) {
    return [];
  }

  return description
    .toLowerCase()
    .split(/[^a-z0-9\p{L}]+/u)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3)
    .slice(0, 16);
}

function applyToken(values: number[], token: string, weight: number): void {
  const hash = hashToken(token);
  const index = hash % REPORT_EMBEDDING_DIMENSIONS;
  const sign = hash % 2 === 0 ? 1 : -1;
  values[index] += sign * weight;
}

export function buildReportEmbedding(input: ReportEmbeddingInput): number[] {
  const values = Array.from({ length: REPORT_EMBEDDING_DIMENSIONS }, () => 0);

  if (input.animalType) {
    applyToken(values, `type:${input.animalType}`, 2);
  }

  if (input.breedId) {
    applyToken(values, `breed-id:${input.breedId}`, 2.5);
  }

  for (const [idx, breed] of (input.breedCandidates ?? []).slice(0, 3).entries()) {
    applyToken(values, `breed-name:${breed.toLowerCase()}`, 1.8 - idx * 0.4);
  }

  if (input.gender && input.gender !== 'unknown') {
    applyToken(values, `gender:${input.gender}`, 1.2);
  }

  if (input.size) {
    applyToken(values, `size:${input.size}`, 1.2);
  }

  if (input.eventType) {
    applyToken(values, `event:${input.eventType}`, 0.8);
  }

  if (input.regionId) {
    applyToken(values, `region:${input.regionId}`, 0.8);
  }

  if (input.districtId) {
    applyToken(values, `district:${input.districtId}`, 1);
  }

  for (const color of (input.colorHints ?? []).slice(0, 5)) {
    applyToken(values, `color:${color.toLowerCase()}`, 1.1);
  }

  for (const token of tokenListFromDescription(input.description)) {
    applyToken(values, `desc:${token}`, 0.35);
  }

  return normalizeVector(values);
}

export function buildCandidateEmbedding(candidate: MatchCandidate): number[] {
  return buildReportEmbedding({
    animalType: candidate.animalType,
    breedId: candidate.breedId,
    colorHints: candidate.colorCodes,
    districtId: candidate.districtId,
    eventType: candidate.eventType,
    gender: candidate.gender,
    regionId: candidate.regionId,
    size: candidate.size,
  });
}

export function buildProbeEmbedding(probe: MatchProbe): number[] {
  return buildReportEmbedding({
    animalType: probe.animalType,
    breedId: probe.breedId,
    colorHints: probe.colorCodes,
    districtId: probe.districtId,
    eventType: probe.eventType,
    gender: probe.gender,
    regionId: probe.regionId,
    size: probe.size,
  });
}

export function cosineSimilarity(left: number[], right: number[]): number {
  if (left.length !== right.length || left.length === 0) {
    return 0;
  }

  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let i = 0; i < left.length; i += 1) {
    const a = left[i] ?? 0;
    const b = right[i] ?? 0;
    dot += a * b;
    leftNorm += a * a;
    rightNorm += b * b;
  }

  if (leftNorm <= 0 || rightNorm <= 0) {
    return 0;
  }

  const similarity = dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
  return Math.max(-1, Math.min(1, similarity));
}
