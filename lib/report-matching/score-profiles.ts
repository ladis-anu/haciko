import { MATCH_THRESHOLDS } from '@/lib/report-matching/score';

type MatchScoreProfileSource = 'report_form' | 'listing_quick_search';
type MatchScoreProfileEventType = 'lost' | 'found';

interface RawMatchScoreProfile {
  id?: unknown;
  source?: unknown;
  eventType?: unknown;
  regionId?: unknown;
  districtId?: unknown;
  minScore?: unknown;
}

interface MatchScoreProfile {
  districtId: number | null;
  eventType: MatchScoreProfileEventType | null;
  id: string;
  minScore: number;
  regionId: number | null;
  source: MatchScoreProfileSource | null;
}

export interface MatchScoreProfileContext {
  districtId: number | null;
  eventType: MatchScoreProfileEventType;
  regionId: number | null;
  source: MatchScoreProfileSource;
}

export interface MatchScoreProfileResolution {
  matchedProfileId: string | null;
  minScore: number;
}

const MATCH_SCORE_PROFILE_ENV = 'NEXT_PUBLIC_MATCH_SCORE_PROFILES_JSON';

function toOptionalPositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return null;
}

function toOptionalEventType(value: unknown): MatchScoreProfileEventType | null {
  return value === 'lost' || value === 'found' ? value : null;
}

function toOptionalSource(value: unknown): MatchScoreProfileSource | null {
  return value === 'report_form' || value === 'listing_quick_search' ? value : null;
}

function toMinScore(value: unknown): number | null {
  const raw = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isFinite(raw)) {
    return null;
  }

  return Math.max(0, Math.min(100, Math.round(raw)));
}

function parseProfiles(value: unknown): MatchScoreProfile[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const parsed: MatchScoreProfile[] = [];

  for (const entry of value) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }

    const profile = entry as RawMatchScoreProfile;
    const id = typeof profile.id === 'string' ? profile.id.trim() : '';
    const minScore = toMinScore(profile.minScore);

    if (!id || minScore == null) {
      continue;
    }

    parsed.push({
      districtId: toOptionalPositiveInt(profile.districtId),
      eventType: toOptionalEventType(profile.eventType),
      id,
      minScore,
      regionId: toOptionalPositiveInt(profile.regionId),
      source: toOptionalSource(profile.source),
    });
  }

  return parsed;
}

function scoreProfileMatch(profile: MatchScoreProfile, context: MatchScoreProfileContext): number {
  if (profile.source && profile.source !== context.source) {
    return -1;
  }

  if (profile.eventType && profile.eventType !== context.eventType) {
    return -1;
  }

  if (profile.regionId && profile.regionId !== context.regionId) {
    return -1;
  }

  if (profile.districtId && profile.districtId !== context.districtId) {
    return -1;
  }

  let score = 0;
  if (profile.source) {
    score += 1;
  }
  if (profile.eventType) {
    score += 2;
  }
  if (profile.regionId) {
    score += 4;
  }
  if (profile.districtId) {
    score += 8;
  }
  return score;
}

let cachedProfiles: MatchScoreProfile[] | null = null;

function defaultMinScoreForSource(source: MatchScoreProfileSource): number {
  if (source === 'listing_quick_search') {
    return 40;
  }

  return MATCH_THRESHOLDS.possible;
}

function loadProfiles(): MatchScoreProfile[] {
  if (cachedProfiles) {
    return cachedProfiles;
  }

  const raw = process.env[MATCH_SCORE_PROFILE_ENV];
  if (!raw) {
    cachedProfiles = [];
    return cachedProfiles;
  }

  try {
    const json = JSON.parse(raw) as unknown;
    cachedProfiles = parseProfiles(json);
  } catch (error) {
    console.error(`Invalid ${MATCH_SCORE_PROFILE_ENV}. Falling back to defaults.`, error);
    cachedProfiles = [];
  }

  return cachedProfiles;
}

export function resolveMatchMinScore(context: MatchScoreProfileContext): MatchScoreProfileResolution {
  const profiles = loadProfiles();
  let bestProfile: MatchScoreProfile | null = null;
  let bestScore = -1;

  for (const profile of profiles) {
    const profileScore = scoreProfileMatch(profile, context);
    if (profileScore < 0) {
      continue;
    }
    if (profileScore <= bestScore) {
      continue;
    }

    bestScore = profileScore;
    bestProfile = profile;
  }

  if (!bestProfile) {
    return {
      matchedProfileId: null,
      minScore: defaultMinScoreForSource(context.source),
    };
  }

  return {
    matchedProfileId: bestProfile.id,
    minScore: bestProfile.minScore,
  };
}
