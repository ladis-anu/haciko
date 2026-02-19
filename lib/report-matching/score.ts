export type MatchEventType = 'lost' | 'found';
export type MatchableAnimalType = 'dog' | 'cat' | 'bird' | 'other';
export type MatchableGender = 'male' | 'female' | 'unknown';
export type MatchableSize = 'tiny' | 'small' | 'medium' | 'large';
export type MatchTier = 'near_exact' | 'strong' | 'possible' | 'weak';

export const MATCH_THRESHOLDS = {
  nearExact: 92,
  possible: 50,
  strong: 75,
} as const;

export interface MatchProbe {
  eventType: MatchEventType;
  animalType?: MatchableAnimalType | null;
  breedId?: number | null;
  gender?: MatchableGender | null;
  size?: MatchableSize | null;
  colorCodes?: string[];
  regionId?: number | null;
  districtId?: number | null;
}

export interface MatchCandidate {
  id: number;
  eventType: MatchEventType;
  status: string | null;
  animalType: MatchableAnimalType | null;
  breedId: number | null;
  gender: MatchableGender | null;
  size: MatchableSize | null;
  colorCodes: string[];
  regionId: number | null;
  districtId: number | null;
  eventDate: string | null;
  lastSeen: string | null;
}

export interface MatchScoreBreakdown {
  oppositeEventType: number;
  animalType: number;
  breed: number;
  district: number;
  region: number;
  gender: number;
  size: number;
  color: number;
  recency: number;
  statusPenalty: number;
}

export interface MatchScoreResult {
  score: number;
  confidence: number;
  breakdown: MatchScoreBreakdown;
}

const MAX_SCORE = 100;
const DAYS_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

function normalizedColorSet(input: string[]): Set<string> {
  return new Set(input.map((value) => value.trim().toLowerCase()).filter((value) => value.length > 0));
}

function colorOverlapScore(probeColors: string[], candidateColors: string[]): number {
  const probeSet = normalizedColorSet(probeColors);
  const candidateSet = normalizedColorSet(candidateColors);

  if (probeSet.size === 0 || candidateSet.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const color of probeSet) {
    if (candidateSet.has(color)) {
      intersection += 1;
    }
  }

  const union = new Set([...probeSet, ...candidateSet]).size;
  if (union === 0) {
    return 0;
  }

  const jaccard = intersection / union;
  return Math.round(jaccard * 12);
}

function recencyScore(referenceDate: string | null): number {
  if (!referenceDate) {
    return 0;
  }

  const parsedDate = Date.parse(referenceDate);
  if (Number.isNaN(parsedDate)) {
    return 0;
  }

  const now = Date.now();
  const ageInDays = Math.max(0, (now - parsedDate) / DAYS_IN_MILLISECONDS);

  if (ageInDays <= 3) {
    return 8;
  }
  if (ageInDays <= 7) {
    return 6;
  }
  if (ageInDays <= 14) {
    return 4;
  }
  if (ageInDays <= 30) {
    return 2;
  }
  return 0;
}

export function scoreMatch(probe: MatchProbe, candidate: MatchCandidate): MatchScoreResult {
  const oppositeEventType: MatchEventType = probe.eventType === 'lost' ? 'found' : 'lost';

  const breakdown: MatchScoreBreakdown = {
    animalType: probe.animalType && candidate.animalType && probe.animalType === candidate.animalType ? 16 : 0,
    breed: probe.breedId && candidate.breedId && probe.breedId === candidate.breedId ? 26 : 0,
    color: colorOverlapScore(probe.colorCodes ?? [], candidate.colorCodes),
    district:
      probe.districtId && candidate.districtId && probe.districtId === candidate.districtId
        ? 18
        : probe.regionId && candidate.regionId && probe.regionId === candidate.regionId
          ? 0
          : 0,
    gender: probe.gender && probe.gender !== 'unknown' && candidate.gender && probe.gender === candidate.gender ? 8 : 0,
    oppositeEventType: candidate.eventType === oppositeEventType ? 18 : 0,
    recency: recencyScore(candidate.lastSeen ?? candidate.eventDate),
    region: probe.regionId && candidate.regionId && probe.regionId === candidate.regionId ? 8 : 0,
    size: probe.size && candidate.size && probe.size === candidate.size ? 6 : 0,
    statusPenalty: candidate.status === 'saved' ? -8 : 0,
  };

  if (breakdown.district > 0) {
    breakdown.region = Math.min(breakdown.region, 4);
  }

  const rawScore = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
  const score = Math.max(0, Math.min(MAX_SCORE, rawScore));

  return {
    breakdown,
    confidence: Math.round((score / MAX_SCORE) * 100),
    score,
  };
}

export function resolveMatchTier(score: number): MatchTier {
  if (score >= MATCH_THRESHOLDS.nearExact) {
    return 'near_exact';
  }

  if (score >= MATCH_THRESHOLDS.strong) {
    return 'strong';
  }

  if (score >= MATCH_THRESHOLDS.possible) {
    return 'possible';
  }

  return 'weak';
}

export function isNearExactMatch(result: MatchScoreResult): boolean {
  return result.score >= MATCH_THRESHOLDS.nearExact;
}
