import { NextResponse } from 'next/server';

import { isReportAdminUser } from '@/lib/report-admin-access';
import {
  mapRescueStationDetailRow,
  mapRescueStationPhotoRows,
  mapRescueStationRegionRows,
  RESCUE_STATION_DETAIL_SELECT,
  RESCUE_STATION_PHOTO_SELECT,
  RESCUE_STATION_REGION_SELECT,
} from '@/lib/rescue-stations/db';
import { rescueStationAdminCreateSchema, rescueStationAdminListQuerySchema } from '@/lib/rescue-stations/schema';
import { slugifyRescueStationName } from '@/lib/rescue-stations/slug';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { error: NextResponse.json({ error: 'Supabase not configured' }, { status: 500 }) } as const;
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const;
  }

  if (!(await isReportAdminUser({ email: user.email, userId: user.id }))) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) } as const;
  }

  return { user } as const;
}

export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) {
      return auth.error;
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const url = new URL(request.url);
    const parsed = rescueStationAdminListQuerySchema.safeParse({ status: url.searchParams.get('status') ?? undefined });
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid query' }, { status: 400 });
    }

    let stationQuery = admin.from('rescue_station').select(RESCUE_STATION_DETAIL_SELECT).order('created_at', {
      ascending: false,
    });
    if (parsed.data.status) {
      stationQuery = stationQuery.eq('status', parsed.data.status);
    }

    const [{ data: stationRows, error: stationError }, { data: regionRows, error: regionError }] = await Promise.all([
      stationQuery,
      admin.from('rescue_station_region').select(RESCUE_STATION_REGION_SELECT).order('sort_order', { ascending: true }),
    ]);

    if (stationError) {
      console.error('Failed to load admin rescue stations:', stationError);
      return NextResponse.json({ error: 'Failed to load rescue stations.' }, { status: 500 });
    }

    if (regionError) {
      console.error('Failed to load admin rescue station regions:', regionError);
      return NextResponse.json({ error: 'Failed to load regions.' }, { status: 500 });
    }

    const stations = (stationRows ?? []).map((row) => mapRescueStationDetailRow(row)).filter((row) => row !== null);

    const stationIds = stations.map((station) => station.id);
    let photosByStationId = new Map<number, ReturnType<typeof mapRescueStationPhotoRows>>();

    if (stationIds.length > 0) {
      const { data: photoRows, error: photoError } = await admin
        .from('rescue_station_photo')
        .select(RESCUE_STATION_PHOTO_SELECT)
        .in('rescue_station_id', stationIds)
        .order('sort_order', { ascending: true });

      if (photoError) {
        console.error('Failed to load admin rescue station photos:', photoError);
        return NextResponse.json({ error: 'Failed to load rescue station photos.' }, { status: 500 });
      }

      for (const photo of mapRescueStationPhotoRows(photoRows)) {
        const existing = photosByStationId.get(photo.rescue_station_id) ?? [];
        existing.push(photo);
        photosByStationId.set(photo.rescue_station_id, existing);
      }
    }

    return NextResponse.json(
      {
        regions: mapRescueStationRegionRows(regionRows),
        stations: stations.map((station) => ({ ...station, photos: photosByStationId.get(station.id) ?? [] })),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error('Unexpected error in GET /api/admin/rescue-stations:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if ('error' in auth) {
      return auth.error;
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const parsedBody = rescueStationAdminCreateSchema.safeParse(await request.json());
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          details: parsedBody.error.flatten(),
          error: 'Invalid request body.',
        },
        { status: 400 },
      );
    }

    const body = parsedBody.data;
    const computedSlug = body.slug ? slugifyRescueStationName(body.slug) : slugifyRescueStationName(body.name);
    const slug = computedSlug.length > 0 ? computedSlug : `rescue-station-${Date.now()}`;

    const isApproved = body.status === 'approved';
    const approvedAt = body.approved_at ?? (isApproved ? new Date().toISOString() : null);
    const approvedBy = body.approved_by_user_id ?? (isApproved ? auth.user.id : null);

    const { data: stationRow, error: stationError } = await admin
      .from('rescue_station')
      .insert([
        {
          address: body.address ?? null,
          approved_at: approvedAt,
          approved_by_user_id: approvedBy,
          coverage_area: body.coverage_area ?? null,
          cover_image_url: body.cover_image_url ?? null,
          email: body.email ?? null,
          map_label: body.map_label ?? null,
          map_lat: body.map_lat ?? null,
          map_lng: body.map_lng ?? null,
          moderation_note: body.moderation_note ?? null,
          name: body.name,
          phone: body.phone ?? null,
          region_key: body.region_key,
          slug,
          source_region_label: body.source_region_label ?? null,
          source_url: body.source_url ?? null,
          station_type: body.station_type ?? null,
          status: body.status ?? 'pending',
          website_url: body.website_url ?? null,
        },
      ])
      .select(RESCUE_STATION_DETAIL_SELECT)
      .single();

    if (stationError) {
      console.error('Failed to create rescue station:', stationError);
      return NextResponse.json({ error: 'Failed to create rescue station.' }, { status: 500 });
    }

    const station = mapRescueStationDetailRow(stationRow);
    if (!station) {
      return NextResponse.json({ error: 'Failed to map rescue station.' }, { status: 500 });
    }

    if (body.photos && body.photos.length > 0) {
      const { error: photoError } = await admin.from('rescue_station_photo').insert(
        body.photos.map((photo, index) => ({
          alt: photo.alt ?? null,
          image_url: photo.image_url,
          rescue_station_id: station.id,
          sort_order: photo.sort_order ?? index,
          thumb_url: photo.thumb_url ?? null,
        })),
      );

      if (photoError) {
        console.error('Failed to create rescue station photos:', photoError);
        return NextResponse.json({ error: 'Failed to create rescue station photos.' }, { status: 500 });
      }
    }

    return NextResponse.json({ station }, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    console.error('Unexpected error in POST /api/admin/rescue-stations:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
