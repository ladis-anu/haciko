import { NextResponse } from 'next/server';

import { rescueStationRegistrationSchema } from '@/lib/rescue-stations/schema';
import { slugifyRescueStationName } from '@/lib/rescue-stations/slug';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

function maybePgErrorCode(error: unknown): string {
  if (!error || typeof error !== 'object' || !('code' in error)) {
    return '';
  }
  return String((error as { code?: string }).code ?? '');
}

export async function POST(request: Request) {
  try {
    const parsedBody = rescueStationRegistrationSchema.safeParse(await request.json());
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          details: parsedBody.error.flatten(),
          error: 'Invalid request body.',
        },
        { status: 400 },
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const payload = parsedBody.data;
    const slugBase = slugifyRescueStationName(payload.name);
    const slug = slugBase.length > 0 ? slugBase : `rescue-station-${Date.now()}`;

    const { data, error } = await admin
      .from('rescue_station')
      .insert([
        {
          address: payload.address,
          coverage_area: payload.coverage_area ?? null,
          cover_image_url: payload.cover_image_url ?? null,
          email: payload.email,
          map_label: payload.map_label ?? null,
          map_lat: payload.map_lat ?? null,
          map_lng: payload.map_lng ?? null,
          moderation_note: payload.moderation_note ?? null,
          name: payload.name,
          phone: payload.phone,
          region_key: payload.region_key,
          slug,
          source_region_label: payload.source_region_label ?? null,
          source_url: payload.source_url ?? null,
          station_type: payload.station_type ?? null,
          status: 'pending',
          submitted_by_email: payload.submitted_by_email ?? payload.email,
          submitted_by_name: payload.submitted_by_name ?? null,
          submitted_by_phone: payload.submitted_by_phone ?? payload.phone,
          submitted_by_user_id: user?.id ?? null,
          website_url: payload.website_url ?? null,
        },
      ])
      .select('id,slug,name,status')
      .single();

    if (error) {
      const code = maybePgErrorCode(error);
      if (code === '23505') {
        return NextResponse.json({ error: 'A station with this identifier already exists.' }, { status: 409 });
      }
      console.error('Failed to register rescue station:', error);
      return NextResponse.json({ error: 'Failed to register rescue station.' }, { status: 500 });
    }

    return NextResponse.json({ station: data }, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    console.error('Unexpected error in POST /api/rescue-stations/register:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
