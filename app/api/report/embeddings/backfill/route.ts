import { NextResponse } from 'next/server';
import { z } from 'zod';

import { isReportAdminUser } from '@/lib/report-admin-access';
import { buildCandidateEmbedding } from '@/lib/report-matching/embedding';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type {
  MatchCandidate,
  MatchEventType,
  MatchableAnimalType,
  MatchableGender,
  MatchableSize,
} from '@/lib/report-matching/score';

const EMBEDDING_VERSION = 1;

function toVectorLiteral(embedding: number[]): string {
  const normalized = embedding.map((value) => Number(value.toFixed(6)));
  return `[${normalized.join(',')}]`;
}

const requestSchema = z.object({
  afterId: z.number().int().nonnegative().default(0),
  limit: z.number().int().min(1).max(500).default(200),
});

type AnimalRow = {
  id: number;
  event_type: MatchEventType;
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
};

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

function toCandidate(row: AnimalRow): MatchCandidate {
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

    const input = parsed.data;
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const selectBase =
      'id,event_type,status,animal_type,breed_id,gender,size,color,region_id,district_id,event_date,last_seen';

    let data: AnimalRow[] | null = null;
    let fetchError: unknown = null;

    ({ data, error: fetchError } = await admin
      .from('animal')
      .select(`${selectBase},color_codes`)
      .gt('id', input.afterId)
      .order('id', { ascending: true })
      .limit(input.limit));

    if (fetchError && isMissingColorCodesColumnError(fetchError)) {
      ({ data, error: fetchError } = await admin
        .from('animal')
        .select(selectBase)
        .gt('id', input.afterId)
        .order('id', { ascending: true })
        .limit(input.limit));
    }

    if (fetchError) {
      throw fetchError;
    }

    const rows = (data ?? []) as AnimalRow[];
    if (rows.length === 0) {
      return NextResponse.json({
        nextAfterId: input.afterId,
        processed: 0,
      });
    }

    const payload = rows.map((row) => {
      const embedding = buildCandidateEmbedding(toCandidate(row));

      return {
        animal_id: row.id,
        embedding,
        embedding_vector: toVectorLiteral(embedding),
        embedding_version: EMBEDDING_VERSION,
        source: 'deterministic_v1',
      };
    });

    const { error: upsertError } = await admin
      .from('animal_image_feature')
      .upsert(payload, { onConflict: 'animal_id,embedding_version' });

    if (upsertError) {
      throw upsertError;
    }

    const nextAfterId = rows[rows.length - 1]?.id ?? input.afterId;

    return NextResponse.json({
      nextAfterId,
      processed: rows.length,
    });
  } catch (error) {
    console.error('Error backfilling animal image features:', error);
    return NextResponse.json({ error: 'Failed to backfill image features.' }, { status: 500 });
  }
}
