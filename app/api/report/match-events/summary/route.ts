import { NextResponse } from 'next/server';

import { isReportAdminUser } from '@/lib/report-admin-access';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

type EventName = 'analysis_completed' | 'near_exact_shown' | 'match_opened' | 'report_continued' | 'report_submitted';
type ReportEventType = 'lost' | 'found';

interface ReportMatchEventRow {
  created_at: string;
  event_name: EventName;
  matched_animal_id: number | null;
  metadata: Record<string, unknown> | null;
  near_exact: boolean;
  region_id: number | null;
  report_event_type: ReportEventType;
  session_id: string;
}

interface ReportMatchFeedbackRow {
  animal_id: number;
  created_at: string;
}

interface SessionAggregate {
  analysis: ReportMatchEventRow | null;
  hasNearExactShown: boolean;
  hasReportContinue: boolean;
  hasReportSubmitted: boolean;
  matchOpenedCount: number;
}

interface RankedStat {
  count: number;
  key: string;
}

interface WindowKpis {
  nearExactRate: number;
  openAfterNearExactRate: number;
  openThroughRate: number;
  reportContinueRate: number;
  reportSubmitRate: number;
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

function toPercentagePointDelta(current: number, previous: number): number {
  return Number(((current - previous) * 100).toFixed(2));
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

function getMetadataSource(metadata: Record<string, unknown> | null): string | null {
  if (!metadata) {
    return null;
  }

  return toStringOrNull(metadata.source);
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

function computeWindowKpis(rows: ReportMatchEventRow[]): WindowKpis {
  const sessions = new Map<string, SessionAggregate>();

  for (const row of rows) {
    const session = sessions.get(row.session_id) ?? {
      analysis: null,
      hasNearExactShown: false,
      hasReportContinue: false,
      hasReportSubmitted: false,
      matchOpenedCount: 0,
    };

    if (row.event_name === 'analysis_completed' && !session.analysis) {
      session.analysis = row;
    }

    if (row.event_name === 'near_exact_shown') {
      session.hasNearExactShown = true;
    }

    if (row.event_name === 'match_opened') {
      session.matchOpenedCount += 1;
    }

    if (row.event_name === 'report_continued') {
      session.hasReportContinue = true;
    }

    if (row.event_name === 'report_submitted') {
      session.hasReportSubmitted = true;
    }

    sessions.set(row.session_id, session);
  }

  let analysisSessions = 0;
  let reportFormAnalysisSessions = 0;
  let sessionsWithNearExact = 0;
  let sessionsWithOpens = 0;
  let sessionsWithOpenAfterNearExact = 0;
  let sessionsWithReportContinue = 0;
  let sessionsWithReportSubmitted = 0;

  for (const [, session] of sessions) {
    if (!session.analysis) {
      continue;
    }

    analysisSessions += 1;
    if (getMetadataSource(session.analysis.metadata) === 'report_form') {
      reportFormAnalysisSessions += 1;
    }

    const hasNearExact = session.hasNearExactShown || session.analysis.near_exact;

    if (hasNearExact) {
      sessionsWithNearExact += 1;
      if (session.matchOpenedCount > 0) {
        sessionsWithOpenAfterNearExact += 1;
      }
    }

    if (session.matchOpenedCount > 0) {
      sessionsWithOpens += 1;
    }

    if (session.hasReportContinue) {
      sessionsWithReportContinue += 1;
    }

    if (session.hasReportSubmitted) {
      sessionsWithReportSubmitted += 1;
    }
  }

  return {
    nearExactRate: safeRate(sessionsWithNearExact, analysisSessions),
    openAfterNearExactRate: safeRate(sessionsWithOpenAfterNearExact, sessionsWithNearExact),
    openThroughRate: safeRate(sessionsWithOpens, analysisSessions),
    reportContinueRate: safeRate(sessionsWithReportContinue, reportFormAnalysisSessions),
    reportSubmitRate: safeRate(sessionsWithReportSubmitted, reportFormAnalysisSessions),
  };
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const maybe = error as { code?: unknown; message?: unknown };
  const code = typeof maybe.code === 'string' ? maybe.code : '';
  const message = typeof maybe.message === 'string' ? maybe.message : '';

  return code === '42P01' || code === 'PGRST205' || message.includes('does not exist');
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
    const compareDays = parseRangeDays(url.searchParams.get('compareDays') ?? url.searchParams.get('days'));
    const dayInMs = 24 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const since = new Date(nowMs - rangeDays * dayInMs).toISOString();
    const compareUntil = new Date(nowMs - rangeDays * dayInMs).toISOString();
    const compareSince = new Date(nowMs - (rangeDays + compareDays) * dayInMs).toISOString();

    const serverClient = await createSupabaseServerClient();
    if (!serverClient) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const {
      data: { user },
      error: userError,
    } = await serverClient.auth.getUser();

    if (userError) {
      console.error(userError);
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!user || !(await isReportAdminUser({ email: user.email, userId: user.id }))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const [
      { data: eventData, error: eventError },
      { data: feedbackData, error: feedbackError },
      { data: compareEventData, error: compareEventError },
    ] = await Promise.all([
      supabase
        .from('report_match_events')
        .select('created_at,event_name,matched_animal_id,metadata,near_exact,region_id,report_event_type,session_id')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(5000),
      supabase
        .from('report_match_feedback')
        .select('animal_id,created_at')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(5000),
      supabase
        .from('report_match_events')
        .select('created_at,event_name,matched_animal_id,metadata,near_exact,region_id,report_event_type,session_id')
        .gte('created_at', compareSince)
        .lt('created_at', compareUntil)
        .order('created_at', { ascending: false })
        .limit(5000),
    ]);

    if (eventError) {
      throw eventError;
    }

    if (feedbackError && !isMissingTableError(feedbackError)) {
      throw feedbackError;
    }
    if (compareEventError) {
      throw compareEventError;
    }

    const rows = (eventData ?? []) as ReportMatchEventRow[];
    const feedbackRows = isMissingTableError(feedbackError) ? [] : ((feedbackData ?? []) as ReportMatchFeedbackRow[]);
    const compareRows = (compareEventData ?? []) as ReportMatchEventRow[];

    let analysisCompleted = 0;
    let reportFormAnalysisCompleted = 0;
    let matchOpened = 0;
    let nearExactShown = 0;
    let reportContinued = 0;
    let reportSubmitted = 0;
    let quickSearchAnalyses = 0;
    let reportFormAnalyses = 0;
    let lowConfidenceSuppressed = 0;
    let staleRestoredResults = 0;

    const sessions = new Map<string, SessionAggregate>();
    const topOpenedAnimalCounts = new Map<string, number>();

    const byType = {
      found: { analysisSessions: 0, sessionsWithNearExact: 0, sessionsWithOpens: 0 },
      lost: { analysisSessions: 0, sessionsWithNearExact: 0, sessionsWithOpens: 0 },
    };

    for (const row of rows) {
      const session = sessions.get(row.session_id) ?? {
        analysis: null,
        hasNearExactShown: false,
        hasReportContinue: false,
        hasReportSubmitted: false,
        matchOpenedCount: 0,
      };

      if (row.event_name === 'analysis_completed') {
        analysisCompleted += 1;
        const source = getMetadataSource(row.metadata);
        const metadata = row.metadata ?? {};
        if (metadata.lowConfidenceSuppressed === true) {
          lowConfidenceSuppressed += 1;
        }
        if (metadata.restoredStaleResults === true) {
          staleRestoredResults += 1;
        }
        if (source === 'listing_quick_search') {
          quickSearchAnalyses += 1;
        }
        if (source === 'report_form') {
          reportFormAnalyses += 1;
          reportFormAnalysisCompleted += 1;
        }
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

      if (row.event_name === 'report_continued') {
        reportContinued += 1;
        session.hasReportContinue = true;
      }

      if (row.event_name === 'report_submitted') {
        reportSubmitted += 1;
        session.hasReportSubmitted = true;
      }

      sessions.set(row.session_id, session);
    }

    let analysisSessions = 0;
    let sessionsWithOpens = 0;
    let sessionsWithNearExact = 0;
    let sessionsWithOpenAfterNearExact = 0;
    let sessionsWithReportContinue = 0;
    let sessionsWithReportSubmitted = 0;

    const falsePositiveBreedCounts = new Map<string, number>();
    const falsePositiveRegionCounts = new Map<string, number>();

    for (const [, session] of sessions) {
      if (!session.analysis) {
        continue;
      }

      analysisSessions += 1;
      const eventType = session.analysis.report_event_type;
      byType[eventType].analysisSessions += 1;

      if (session.matchOpenedCount > 0) {
        sessionsWithOpens += 1;
        byType[eventType].sessionsWithOpens += 1;
      }

      const hasNearExact = session.hasNearExactShown || session.analysis.near_exact;
      if (hasNearExact) {
        sessionsWithNearExact += 1;
        byType[eventType].sessionsWithNearExact += 1;
        if (session.matchOpenedCount > 0) {
          sessionsWithOpenAfterNearExact += 1;
        }
      }

      if (session.hasReportContinue) {
        sessionsWithReportContinue += 1;
      }

      if (session.hasReportSubmitted) {
        sessionsWithReportSubmitted += 1;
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

    const feedbackCount = feedbackRows.length;
    const falsePositiveFlagRate = safeRate(feedbackCount, matchOpened);
    const precisionProxy = Math.max(0, Number((1 - falsePositiveFlagRate).toFixed(4)));
    const compareKpis = computeWindowKpis(compareRows);
    const currentKpis: WindowKpis = {
      nearExactRate: safeRate(sessionsWithNearExact, analysisSessions),
      openAfterNearExactRate: safeRate(sessionsWithOpenAfterNearExact, sessionsWithNearExact),
      openThroughRate: safeRate(sessionsWithOpens, analysisSessions),
      reportContinueRate: safeRate(sessionsWithReportContinue, analysisSessions),
      reportSubmitRate: safeRate(sessionsWithReportSubmitted, analysisSessions),
    };

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      compareDays,
      rangeDays,
      totals: {
        analysisCompleted,
        analysisSessions,
        feedbackCount,
        matchOpened,
        nearExactShown,
        quickSearchAnalyses,
        reportContinued,
        reportFormAnalyses,
        reportSubmitted,
        sessionsWithNearExact,
        sessionsWithOpens,
        lowConfidenceSuppressed,
        staleRestoredResults,
      },
      trends: {
        falsePositiveFlagRate,
        nearExactRate: currentKpis.nearExactRate,
        openAfterNearExactRate: currentKpis.openAfterNearExactRate,
        openThroughRate: currentKpis.openThroughRate,
        precisionProxy,
        reportContinueRate: safeRate(reportContinued, reportFormAnalysisCompleted),
        reportSubmitRate: safeRate(reportSubmitted, reportFormAnalysisCompleted),
      },
      deltas: {
        nearExactRate: toPercentagePointDelta(currentKpis.nearExactRate, compareKpis.nearExactRate),
        openAfterNearExactRate: toPercentagePointDelta(
          currentKpis.openAfterNearExactRate,
          compareKpis.openAfterNearExactRate,
        ),
        openThroughRate: toPercentagePointDelta(currentKpis.openThroughRate, compareKpis.openThroughRate),
        reportContinueRate: toPercentagePointDelta(
          safeRate(reportContinued, reportFormAnalysisCompleted),
          compareKpis.reportContinueRate,
        ),
        reportSubmitRate: toPercentagePointDelta(
          safeRate(reportSubmitted, reportFormAnalysisCompleted),
          compareKpis.reportSubmitRate,
        ),
      },
      views: {
        byReportType: {
          found: {
            nearExactRate: safeRate(byType.found.sessionsWithNearExact, byType.found.analysisSessions),
            openThroughRate: safeRate(byType.found.sessionsWithOpens, byType.found.analysisSessions),
            sessions: byType.found.analysisSessions,
          },
          lost: {
            nearExactRate: safeRate(byType.lost.sessionsWithNearExact, byType.lost.analysisSessions),
            openThroughRate: safeRate(byType.lost.sessionsWithOpens, byType.lost.analysisSessions),
            sessions: byType.lost.analysisSessions,
          },
        },
        bySource: {
          listingQuickSearch: {
            analyses: quickSearchAnalyses,
            share: safeRate(quickSearchAnalyses, analysisCompleted),
          },
          reportForm: {
            analyses: reportFormAnalyses,
            share: safeRate(reportFormAnalyses, analysisCompleted),
          },
        },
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
