import { NextResponse } from 'next/server';
import { z } from 'zod';

import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const requestSchema = z.object({
  eventName: z.enum(['analysis_completed', 'near_exact_shown', 'match_opened', 'report_continued', 'report_submitted']),
  reportEventType: z.enum(['lost', 'found']),
  sessionId: z.string().uuid(),
  districtId: z.number().int().positive().nullable().optional(),
  regionId: z.number().int().positive().nullable().optional(),
  matchedAnimalId: z.number().int().positive().nullable().optional(),
  matchedAnimalIds: z.array(z.number().int().positive()).max(10).optional(),
  nearExact: z.boolean().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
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
    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const { error } = await supabase.from('report_match_events').insert([
      {
        district_id: input.districtId ?? null,
        event_name: input.eventName,
        matched_animal_id: input.matchedAnimalId ?? null,
        matched_animal_ids: input.matchedAnimalIds ?? [],
        metadata: input.metadata ?? {},
        near_exact: input.nearExact ?? false,
        region_id: input.regionId ?? null,
        report_event_type: input.reportEventType,
        session_id: input.sessionId,
      },
    ]);

    if (error) {
      throw error;
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error recording report match event:', error);
    return NextResponse.json({ error: 'Failed to record report match event.' }, { status: 500 });
  }
}
