import { NextResponse } from 'next/server';

import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { watchdogPatchSchema } from '@/lib/watchdogs/schema';

function parseWatchdogId(raw: string): number | null {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    return null;
  }
  return value;
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id: idParam } = await context.params;
    const watchdogId = parseWatchdogId(idParam);
    if (!watchdogId) {
      return NextResponse.json({ error: 'Invalid watchdog id.' }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json()) as unknown;
    const parsed = watchdogPatchSchema.safeParse(body);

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

    const { data: ownerRow, error: ownerError } = await admin
      .from('watchdog_subscription')
      .select('user_id')
      .eq('id', watchdogId)
      .maybeSingle();

    if (ownerError) {
      console.error('Failed to verify watchdog ownership:', ownerError);
      return NextResponse.json({ error: 'Failed to verify watchdog ownership.' }, { status: 500 });
    }

    if (!ownerRow || ownerRow.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const updatePayload: {
      criteria_json?: unknown;
      is_active?: boolean;
      min_match_score?: number;
      name?: string | null;
    } = {};

    if (typeof parsed.data.isActive === 'boolean') {
      updatePayload.is_active = parsed.data.isActive;
    }

    if (typeof parsed.data.minMatchScore === 'number') {
      updatePayload.min_match_score = parsed.data.minMatchScore;
    }

    if ('criteria' in parsed.data) {
      updatePayload.criteria_json = parsed.data.criteria;
    }

    if ('name' in parsed.data) {
      updatePayload.name = parsed.data.name;
    }

    const { data, error } = await supabase
      .from('watchdog_subscription')
      .update(updatePayload)
      .eq('id', watchdogId)
      .eq('user_id', user.id)
      .select(
        'id,user_id,target_event_type,is_active,min_match_score,criteria_json,name,last_notified_at,created_at,updated_at',
      )
      .single();

    if (error) {
      console.error('Failed to update watchdog subscription:', error);
      return NextResponse.json({ error: 'Failed to update watchdog.' }, { status: 500 });
    }

    return NextResponse.json({ watchdog: data }, { status: 200 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    console.error('Unexpected error in PATCH /api/watchdogs/[id]:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
