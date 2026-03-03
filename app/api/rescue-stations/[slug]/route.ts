import { NextResponse } from 'next/server';

import {
  mapRescueStationDetailRow,
  mapRescueStationPhotoRows,
  RESCUE_STATION_DETAIL_SELECT,
  RESCUE_STATION_PHOTO_SELECT,
} from '@/lib/rescue-stations/db';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    if (!slug || slug.trim().length === 0) {
      return NextResponse.json({ error: 'Invalid slug' }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const { data: stationRow, error: stationError } = await supabase
      .from('rescue_station')
      .select(RESCUE_STATION_DETAIL_SELECT)
      .eq('slug', slug)
      .eq('status', 'approved')
      .maybeSingle();

    if (stationError) {
      console.error('Failed to load rescue station detail:', stationError);
      return NextResponse.json({ error: 'Failed to load rescue station detail.' }, { status: 500 });
    }

    const station = mapRescueStationDetailRow(stationRow);
    if (!station) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const [{ data: photoRows, error: photoError }, { data: regionRow, error: regionError }] = await Promise.all([
      supabase
        .from('rescue_station_photo')
        .select(RESCUE_STATION_PHOTO_SELECT)
        .eq('rescue_station_id', station.id)
        .order('sort_order', { ascending: true }),
      supabase.from('rescue_station_region').select('key,name_cs,name_en').eq('key', station.region_key).maybeSingle(),
    ]);

    if (photoError) {
      console.error('Failed to load rescue station photos:', photoError);
      return NextResponse.json({ error: 'Failed to load rescue station photos.' }, { status: 500 });
    }

    if (regionError) {
      console.error('Failed to load rescue station region:', regionError);
      return NextResponse.json({ error: 'Failed to load rescue station region.' }, { status: 500 });
    }

    return NextResponse.json(
      {
        region: regionRow,
        station: { ...station, photos: mapRescueStationPhotoRows(photoRows) },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error('Unexpected error in GET /api/rescue-stations/[slug]:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
