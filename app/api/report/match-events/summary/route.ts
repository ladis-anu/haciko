import { NextResponse } from 'next/server';

import { createSupabaseAdminClient } from '@/lib/supabase/admin';

type EventName = 'analysis_completed' | 'near_exact_shown' | 'match_opened';

interface ReportMatchEventRow {
  created_at: string;
  event_name: EventName;
  matched_animal_id: number | null;
  metadata: Record<string, unknown> | null;
  near_exact: boolean;
  region_id: number | null;
  session_id: string;
}

interface SessionAggregate {
  analysis: ReportMatchEventRow | null;
  hasNearExactShown: boolean;
  matchOpenedCount: number;
}

interface RankedStat {
  count: number;
  key: string;
}

function parseRangeDays(value: string | null): number {
  if (!value) {
    return 14;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return 14;
  }

  const rounded = Math.round(parsed);
  return Math.max(1, Math.min(90, rounded));
}

function safeRate(numerator: number, denominator: number): number {
  if (denominator <= 0) {
    return 0;
  }

  return Number((numerator / denominator).toFixed(4));
}

function toNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return null;
}

function toStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function insertStatDescending(stats: RankedStat[], item: RankedStat): void {
  let insertionIndex = stats.length;

  for (let i = 0; i < stats.length; i += 1) {
    if (stats[i].count < item.count) {
      insertionIndex = i;
      break;
    }
  }

  stats.splice(insertionIndex, 0, item);
}

function mapToRankedStats(input: Map<string, number>, limit = 10): RankedStat[] {
  const ranked: RankedStat[] = [];

  for (const [key, count] of input.entries()) {
    insertStatDescending(ranked, { count, key });
  }

  return ranked.slice(0, limit);
}

async function resolveRegionNames(supabase: ReturnType<typeof createSupabaseAdminClient>, ids: number[]) {
  if (!supabase || ids.length === 0) {
    return new Map<number, string>();
  }

  const { data, error } = await supabase.from('region').select('id,name').in('id', ids);
  if (error) {
    throw error;
  }

  const names = new Map<number, string>();
  for (const row of data ?? []) {
    if (typeof row.id === 'number' && typeof row.name === 'string') {
      names.set(row.id, row.name);
    }
  }

  return names;
}

async function resolveBreedNames(supabase: ReturnType<typeof createSupabaseAdminClient>, ids: number[]) {
  if (!supabase || ids.length === 0) {
    return new Map<number, string>();
  }

  const { data, error } = await supabase.from('breed').select('id,name').in('id', ids);
  if (error) {
    throw error;
  }

  const names = new Map<number, string>();
  for (const row of data ?? []) {
    if (typeof row.id === 'number' && typeof row.name === 'string') {
      names.set(row.id, row.name);
    }
  }

  return names;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rangeDays = parseRangeDays(url.searchParams.get('days'));
    const since = new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000).toISOString();

    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const { data, error } = await supabase
      .from('report_match_events')
      .select('created_at,event_name,matched_animal_id,metadata,near_exact,region_id,session_id')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(5000);

    if (error) {
      throw error;
    }

    const rows = (data ?? []) as ReportMatchEventRow[];

    let analysisCompleted = 0;
    let matchOpened = 0;
    let nearExactShown = 0;

    const sessions = new Map<string, SessionAggregate>();
    const topOpenedAnimalCounts = new Map<string, number>();

    for (const row of rows) {
      const session = sessions.get(row.session_id) ?? {
        analysis: null,
        hasNearExactShown: false,
        matchOpenedCount: 0,
      };

      if (row.event_name === 'analysis_completed') {
        analysisCompleted += 1;
        if (!session.analysis) {
          session.analysis = row;
        }
      }

      if (row.event_name === 'near_exact_shown') {
        nearExactShown += 1;
        session.hasNearExactShown = true;
      }

      if (row.event_name === 'match_opened') {
        matchOpened += 1;
        session.matchOpenedCount += 1;

        if (row.matched_animal_id) {
          const key = String(row.matched_animal_id);
          const next = (topOpenedAnimalCounts.get(key) ?? 0) + 1;
          topOpenedAnimalCounts.set(key, next);
        }
      }

      sessions.set(row.session_id, session);
    }

    let analysisSessions = 0;
    let sessionsWithOpens = 0;
    let sessionsWithNearExact = 0;

    const falsePositiveBreedCounts = new Map<string, number>();
    const falsePositiveRegionCounts = new Map<string, number>();

    for (const [, session] of sessions) {
      if (!session.analysis) {
        continue;
      }

      analysisSessions += 1;
      if (session.matchOpenedCount > 0) {
        sessionsWithOpens += 1;
      }

      if (session.hasNearExactShown || session.analysis.near_exact) {
        sessionsWithNearExact += 1;
      }

      const isPotentialFalsePositive = session.matchOpenedCount === 0;
      if (!isPotentialFalsePositive) {
        continue;
      }

      const metadata = session.analysis.metadata ?? {};
      const inferredBreedId = toNumberOrNull(metadata.inferredBreedId);
      const inferredBreedCandidate = toStringOrNull(metadata.inferredBreedCandidate);

      if (inferredBreedId) {
        const key = `id:${inferredBreedId}`;
        falsePositiveBreedCounts.set(key, (falsePositiveBreedCounts.get(key) ?? 0) + 1);
      } else if (inferredBreedCandidate) {
        const key = `name:${inferredBreedCandidate.toLowerCase()}`;
        falsePositiveBreedCounts.set(key, (falsePositiveBreedCounts.get(key) ?? 0) + 1);
      }

      const regionId = session.analysis.region_id;
      if (regionId) {
        const key = String(regionId);
        falsePositiveRegionCounts.set(key, (falsePositiveRegionCounts.get(key) ?? 0) + 1);
      }
    }

    const topOpenedAnimals = mapToRankedStats(topOpenedAnimalCounts).map((item) => ({
      animalId: Number(item.key),
      opens: item.count,
    }));

    const topBreedStatsRaw = mapToRankedStats(falsePositiveBreedCounts, 12);
    const topRegionStatsRaw = mapToRankedStats(falsePositiveRegionCounts, 12);

    const breedIds = topBreedStatsRaw
      .map((item) => (item.key.startsWith('id:') ? Number(item.key.slice(3)) : null))
      .filter((value): value is number => value !== null);

    const regionIds = topRegionStatsRaw.map((item) => Number(item.key)).filter((value) => Number.isFinite(value));

    const [breedNames, regionNames] = await Promise.all([
      resolveBreedNames(supabase, breedIds),
      resolveRegionNames(supabase, regionIds),
    ]);

    const topFalsePositiveBreeds = topBreedStatsRaw.map((item) => {
      if (item.key.startsWith('id:')) {
        const breedId = Number(item.key.slice(3));
        return {
          breedId,
          count: item.count,
          label: breedNames.get(breedId) ?? `Breed #${breedId}`,
        };
      }

      return {
        breedId: null,
        count: item.count,
        label: item.key.slice(5),
      };
    });

    const topFalsePositiveRegions = topRegionStatsRaw.map((item) => {
      const regionId = Number(item.key);
      return {
        count: item.count,
        label: regionNames.get(regionId) ?? `Region #${regionId}`,
        regionId,
      };
    });

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      rangeDays,
      totals: {
        analysisCompleted,
        analysisSessions,
        matchOpened,
        nearExactShown,
        sessionsWithNearExact,
        sessionsWithOpens,
      },
      trends: {
        nearExactRate: safeRate(sessionsWithNearExact, analysisSessions),
        openThroughRate: safeRate(sessionsWithOpens, analysisSessions),
      },
      views: {
        topFalsePositiveBreeds,
        topFalsePositiveRegions,
        topOpenedAnimals,
      },
    });
  } catch (error) {
    console.error('Error building report match telemetry summary:', error);
    return NextResponse.json({ error: 'Failed to build match summary.' }, { status: 500 });
  }
}
