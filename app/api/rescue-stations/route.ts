import { NextResponse } from 'next/server';

import {
  mapRescueStationListRows,
  mapRescueStationRegionRows,
  RESCUE_STATION_LIST_SELECT,
  RESCUE_STATION_REGION_SELECT,
} from '@/lib/rescue-stations/db';
import { rescueStationListQuerySchema } from '@/lib/rescue-stations/schema';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface IpLocation {
  lat: number;
  lng: number;
}

export const dynamic = 'force-dynamic';

function parseCoordinate(raw: string | null, min: number, max: number): number | null {
  if (!raw) {
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return null;
  }
  return parsed;
}

function parseVercelIpLocation(headers: Headers): IpLocation | null {
  const lat = parseCoordinate(headers.get('x-vercel-ip-latitude'), -90, 90);
  const lng = parseCoordinate(headers.get('x-vercel-ip-longitude'), -180, 180);
  if (lat == null || lng == null) {
    return null;
  }
  return { lat, lng };
}

export async function GET(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const url = new URL(request.url);
    const parsed = rescueStationListQuerySchema.safeParse({ region: url.searchParams.get('region') ?? undefined });
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid query' }, { status: 400 });
    }

    let stationsQuery = supabase
      .from('rescue_station')
      .select(RESCUE_STATION_LIST_SELECT)
      .eq('status', 'approved')
      .order('name', { ascending: true });

    if (parsed.data.region) {
      stationsQuery = stationsQuery.eq('region_key', parsed.data.region);
    }

    const [{ data: stationRows, error: stationError }, { data: regionRows, error: regionError }] = await Promise.all([
      stationsQuery,
      supabase
        .from('rescue_station_region')
        .select(RESCUE_STATION_REGION_SELECT)
        .order('sort_order', { ascending: true }),
    ]);

    if (stationError) {
      console.error('Failed to load rescue station list:', stationError);
      return NextResponse.json({ error: 'Failed to load rescue stations.' }, { status: 500 });
    }

    if (regionError) {
      console.error('Failed to load rescue station regions:', regionError);
      return NextResponse.json({ error: 'Failed to load rescue station regions.' }, { status: 500 });
    }

    return NextResponse.json(
      {
        ip_location: parseVercelIpLocation(request.headers),
        regions: mapRescueStationRegionRows(regionRows),
        stations: mapRescueStationListRows(stationRows),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error('Unexpected error in GET /api/rescue-stations:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
