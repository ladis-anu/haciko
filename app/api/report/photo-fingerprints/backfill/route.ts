import { NextResponse } from 'next/server';
import { z } from 'zod';

import { isReportAdminUser } from '@/lib/report-admin-access';
import {
  PHOTO_FINGERPRINT_ALGORITHM,
  buildPhotoFingerprintFromUrl,
  isValidPhotoFingerprint,
} from '@/lib/report-matching/photo-fingerprint';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const requestSchema = z.object({
  afterId: z.number().int().nonnegative().default(0),
  limit: z.number().int().min(1).max(250).default(100),
});

interface AnimalRow {
  id: number;
  photo_url: string | null;
  photo_urls: string[] | null;
}

function resolvePrimaryPhotoUrl(row: AnimalRow): string | null {
  if (Array.isArray(row.photo_urls) && row.photo_urls.length > 0) {
    const first = row.photo_urls.find((value) => typeof value === 'string' && value.trim().length > 0);
    if (first) {
      return first;
    }
  }

  return typeof row.photo_url === 'string' && row.photo_url.trim().length > 0 ? row.photo_url : null;
}

export async function POST(request: Request) {
  try {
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

    const body = await request.json().catch(() => ({}));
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

    const input = parsed.data;
    const { data, error } = await admin
      .from('animal')
      .select('id,photo_url,photo_urls')
      .gt('id', input.afterId)
      .order('id', { ascending: true })
      .limit(input.limit);

    if (error) {
      throw error;
    }

    const rows = (data ?? []) as AnimalRow[];
    if (rows.length === 0) {
      return NextResponse.json({
        algorithm: PHOTO_FINGERPRINT_ALGORITHM,
        failed: 0,
        nextAfterId: input.afterId,
        processed: 0,
        saved: 0,
      });
    }

    const payload: Array<{
      algorithm: string;
      animal_id: number;
      fingerprint: string;
      source: string;
    }> = [];
    let failed = 0;

    for (const row of rows) {
      const photoUrl = resolvePrimaryPhotoUrl(row);
      if (!photoUrl) {
        continue;
      }

      const fingerprint = await buildPhotoFingerprintFromUrl(photoUrl);
      if (!isValidPhotoFingerprint(fingerprint)) {
        failed += 1;
        continue;
      }

      payload.push({
        algorithm: PHOTO_FINGERPRINT_ALGORITHM,
        animal_id: row.id,
        fingerprint: fingerprint.toLowerCase(),
        source: 'derived_v1',
      });
    }

    if (payload.length > 0) {
      const { error: upsertError } = await admin
        .from('animal_photo_fingerprint')
        .upsert(payload, { onConflict: 'animal_id,algorithm' });

      if (upsertError) {
        throw upsertError;
      }
    }

    return NextResponse.json({
      algorithm: PHOTO_FINGERPRINT_ALGORITHM,
      failed,
      nextAfterId: rows[rows.length - 1]?.id ?? input.afterId,
      processed: rows.length,
      saved: payload.length,
    });
  } catch (error) {
    console.error('Error backfilling animal photo fingerprints:', error);
    return NextResponse.json({ error: 'Failed to backfill photo fingerprints.' }, { status: 500 });
  }
}
