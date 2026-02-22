import { NextResponse } from 'next/server';
import { z } from 'zod';

import { scoreMatch } from '@/lib/report-matching/score';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { watchdogCriteriaSchema } from '@/lib/watchdogs/schema';
import type { MatchCandidate, MatchProbe, MatchableAnimalType, MatchableGender, MatchableSize } from '@/lib/report-matching/score';

const requestSchema = z
  .object({
    animalId: z.number().int().positive(),
  })
  .strict();

interface AnimalListingRow {
  id: number;
  event_type: 'lost' | 'found';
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
}

interface WatchdogRow {
  id: number;
  min_match_score: number;
  criteria_json: unknown;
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

function toCandidate(row: AnimalListingRow): MatchCandidate {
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

function watchdogMatchesLocation(criteria: z.infer<typeof watchdogCriteriaSchema>, listing: AnimalListingRow): boolean {
  const districtFilter = criteria.districtId ?? null;
  const regionFilter = criteria.regionId ?? null;

  if (!districtFilter && !regionFilter) {
    return true;
  }

  if (districtFilter && listing.district_id === districtFilter) {
    return true;
  }

  if (regionFilter && listing.region_id === regionFilter) {
    return true;
  }

  return false;
}

function toProbe(criteria: z.infer<typeof watchdogCriteriaSchema>): MatchProbe {
  return {
    animalType: criteria.animalType,
    breedId: criteria.breedId,
    colorCodes: criteria.colorCodes,
    districtId: criteria.districtId,
    eventType: 'lost',
    gender: criteria.gender,
    regionId: criteria.regionId,
    size: criteria.size,
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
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

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const selectBase = 'id,event_type,status,animal_type,breed_id,gender,size,color,region_id,district_id,event_date,last_seen';

    let listing: AnimalListingRow | null = null;
    let listingError: unknown = null;

    ({ data: listing, error: listingError } = await admin
      .from('animal')
      .select(`${selectBase},color_codes`)
      .eq('id', parsed.data.animalId)
      .maybeSingle());

    if (listingError && isMissingColorCodesColumnError(listingError)) {
      ({ data: listing, error: listingError } = await admin
        .from('animal')
        .select(selectBase)
        .eq('id', parsed.data.animalId)
        .maybeSingle());
    }

    if (listingError) {
      console.error('Failed to load listing for watchdog evaluation:', listingError);
      return NextResponse.json({ error: 'Failed to load listing.' }, { status: 500 });
    }

    if (!listing) {
      return NextResponse.json({ error: 'Listing not found.' }, { status: 400 });
    }

    if (listing.event_type !== 'found') {
      return NextResponse.json({ error: "Only 'found' listings can be evaluated." }, { status: 400 });
    }

    const { data: activeWatchdogs, error: watchdogError } = await admin
      .from('watchdog_subscription')
      .select('id,min_match_score,criteria_json')
      .eq('is_active', true)
      .eq('target_event_type', 'found');

    if (watchdogError) {
      console.error('Failed to load active watchdog subscriptions:', watchdogError);
      return NextResponse.json({ error: 'Failed to load active watchdogs.' }, { status: 500 });
    }

    const candidate = toCandidate(listing);

    const filteredWatchdogs: Array<{ id: number; minMatchScore: number; probe: MatchProbe }> = [];
    for (const row of (activeWatchdogs ?? []) as WatchdogRow[]) {
      const criteriaParsed = watchdogCriteriaSchema.safeParse(row.criteria_json ?? {});
      if (!criteriaParsed.success) {
        continue;
      }

      if (!watchdogMatchesLocation(criteriaParsed.data, listing)) {
        continue;
      }

      filteredWatchdogs.push({
        id: row.id,
        minMatchScore: row.min_match_score,
        probe: toProbe(criteriaParsed.data),
      });
    }

    const matchedWatchdogIds: number[] = [];
    for (const watchdog of filteredWatchdogs) {
      const { score } = scoreMatch(watchdog.probe, candidate);
      if (score >= watchdog.minMatchScore) {
        matchedWatchdogIds.push(watchdog.id);
      }
    }

    return NextResponse.json({
      evaluatedCount: filteredWatchdogs.length,
      matchedCount: matchedWatchdogIds.length,
      matchedWatchdogIds,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    console.error('Unexpected error in POST /api/watchdogs/evaluate-new-listing:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
