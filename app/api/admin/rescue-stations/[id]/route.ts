import { NextResponse } from 'next/server';

import { isReportAdminUser } from '@/lib/report-admin-access';
import {
  mapRescueStationDetailRow,
  mapRescueStationPhotoRows,
  RESCUE_STATION_DETAIL_SELECT,
  RESCUE_STATION_PHOTO_SELECT,
} from '@/lib/rescue-stations/db';
import { rescueStationAdminPatchSchema } from '@/lib/rescue-stations/schema';
import { slugifyRescueStationName } from '@/lib/rescue-stations/slug';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

function parseId(raw: string): number | null {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    return null;
  }
  return value;
}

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

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id: idParam } = await context.params;
    const stationId = parseId(idParam);
    if (!stationId) {
      return NextResponse.json({ error: 'Invalid station id.' }, { status: 400 });
    }

    const auth = await requireAdmin();
    if ('error' in auth) {
      return auth.error;
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const parsedBody = rescueStationAdminPatchSchema.safeParse(await request.json());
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
    const updatePayload: Record<string, unknown> = {};

    if ('name' in body && body.name != null) updatePayload.name = body.name;
    if ('slug' in body && body.slug != null) {
      const normalizedSlug = slugifyRescueStationName(body.slug);
      updatePayload.slug = normalizedSlug.length > 0 ? normalizedSlug : `rescue-station-${Date.now()}`;
    }
    if ('status' in body) updatePayload.status = body.status;
    if ('region_key' in body && body.region_key != null) updatePayload.region_key = body.region_key;
    if ('station_type' in body) updatePayload.station_type = body.station_type ?? null;
    if ('address' in body) updatePayload.address = body.address ?? null;
    if ('coverage_area' in body) updatePayload.coverage_area = body.coverage_area ?? null;
    if ('phone' in body) updatePayload.phone = body.phone ?? null;
    if ('email' in body) updatePayload.email = body.email ?? null;
    if ('website_url' in body) updatePayload.website_url = body.website_url ?? null;
    if ('source_url' in body) updatePayload.source_url = body.source_url ?? null;
    if ('source_region_label' in body) updatePayload.source_region_label = body.source_region_label ?? null;
    if ('map_lat' in body) updatePayload.map_lat = body.map_lat ?? null;
    if ('map_lng' in body) updatePayload.map_lng = body.map_lng ?? null;
    if ('map_label' in body) updatePayload.map_label = body.map_label ?? null;
    if ('cover_image_url' in body) updatePayload.cover_image_url = body.cover_image_url ?? null;
    if ('moderation_note' in body) updatePayload.moderation_note = body.moderation_note ?? null;

    if ('status' in body) {
      if (body.status === 'approved') {
        updatePayload.approved_at = body.approved_at ?? new Date().toISOString();
        updatePayload.approved_by_user_id = body.approved_by_user_id ?? auth.user.id;
      } else {
        updatePayload.approved_at = null;
        updatePayload.approved_by_user_id = null;
      }
    } else {
      if ('approved_at' in body) updatePayload.approved_at = body.approved_at ?? null;
      if ('approved_by_user_id' in body) updatePayload.approved_by_user_id = body.approved_by_user_id ?? null;
    }

    const { data: stationRow, error: stationError } = await admin
      .from('rescue_station')
      .update(updatePayload)
      .eq('id', stationId)
      .select(RESCUE_STATION_DETAIL_SELECT)
      .single();

    if (stationError) {
      console.error('Failed to update rescue station:', stationError);
      return NextResponse.json({ error: 'Failed to update rescue station.' }, { status: 500 });
    }

    const station = mapRescueStationDetailRow(stationRow);
    if (!station) {
      return NextResponse.json({ error: 'Failed to map rescue station.' }, { status: 500 });
    }

    if ('photos' in body) {
      const { data: existingPhotoRows, error: existingPhotosError } = await admin
        .from('rescue_station_photo')
        .select(RESCUE_STATION_PHOTO_SELECT)
        .eq('rescue_station_id', stationId)
        .order('sort_order', { ascending: true });

      if (existingPhotosError) {
        console.error('Failed to load rescue station photos before update:', existingPhotosError);
        return NextResponse.json({ error: 'Failed to replace rescue station photos.' }, { status: 500 });
      }

      const existingPhotos = mapRescueStationPhotoRows(existingPhotoRows);

      const { error: deletePhotosError } = await admin
        .from('rescue_station_photo')
        .delete()
        .eq('rescue_station_id', stationId);
      if (deletePhotosError) {
        console.error('Failed to replace rescue station photos:', deletePhotosError);
        return NextResponse.json({ error: 'Failed to replace rescue station photos.' }, { status: 500 });
      }

      if (body.photos && body.photos.length > 0) {
        const { error: insertPhotosError } = await admin.from('rescue_station_photo').insert(
          body.photos.map((photo, index) => ({
            alt: photo.alt ?? null,
            image_url: photo.image_url,
            rescue_station_id: stationId,
            sort_order: photo.sort_order ?? index,
            thumb_url: photo.thumb_url ?? null,
          })),
        );

        if (insertPhotosError) {
          console.error('Failed to insert rescue station photos:', insertPhotosError);

          if (existingPhotos.length > 0) {
            const { error: rollbackPhotosError } = await admin.from('rescue_station_photo').insert(
              existingPhotos.map((photo) => ({
                alt: photo.alt,
                image_url: photo.image_url,
                rescue_station_id: stationId,
                sort_order: photo.sort_order,
                thumb_url: photo.thumb_url,
              })),
            );

            if (rollbackPhotosError) {
              console.error('Failed to rollback rescue station photos after insert error:', rollbackPhotosError);
            }
          }

          return NextResponse.json({ error: 'Failed to insert rescue station photos.' }, { status: 500 });
        }
      }
    }

    const { data: photoRows, error: photoError } = await admin
      .from('rescue_station_photo')
      .select(RESCUE_STATION_PHOTO_SELECT)
      .eq('rescue_station_id', station.id)
      .order('sort_order', { ascending: true });

    if (photoError) {
      console.error('Failed to load updated rescue station photos:', photoError);
      return NextResponse.json({ error: 'Failed to load updated rescue station photos.' }, { status: 500 });
    }

    return NextResponse.json(
      { station: { ...station, photos: mapRescueStationPhotoRows(photoRows) } },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }
    console.error('Unexpected error in PATCH /api/admin/rescue-stations/[id]:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id: idParam } = await context.params;
    const stationId = parseId(idParam);
    if (!stationId) {
      return NextResponse.json({ error: 'Invalid station id.' }, { status: 400 });
    }

    const auth = await requireAdmin();
    if ('error' in auth) {
      return auth.error;
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const { error } = await admin.from('rescue_station').delete().eq('id', stationId);
    if (error) {
      console.error('Failed to delete rescue station:', error);
      return NextResponse.json({ error: 'Failed to delete rescue station.' }, { status: 500 });
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error('Unexpected error in DELETE /api/admin/rescue-stations/[id]:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
