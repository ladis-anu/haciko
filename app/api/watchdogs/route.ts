import { NextResponse } from 'next/server';

import { watchdogCreateSchema } from '@/lib/watchdogs/schema';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET() {
  try {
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

    const { data, error } = await supabase
      .from('watchdog_subscription')
      .select(
        'id,user_id,target_event_type,is_active,min_match_score,criteria_json,name,last_notified_at,created_at,updated_at',
      )
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Failed to load watchdog subscriptions:', error);
      return NextResponse.json({ error: 'Failed to load watchdogs.' }, { status: 500 });
    }

    return NextResponse.json({ watchdogs: data ?? [] }, { status: 200 });
  } catch (error) {
    console.error('Unexpected error in GET /api/watchdogs:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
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
    const parsed = watchdogCreateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          details: parsed.error.flatten(),
          error: 'Invalid request body.',
        },
        { status: 400 },
      );
    }

    const payload = {
      criteria_json: parsed.data.criteria,
      is_active: parsed.data.isActive ?? true,
      min_match_score: parsed.data.minMatchScore,
      name: parsed.data.name ?? null,
      target_event_type: 'found',
      user_id: user.id,
    };

    const { data, error } = await supabase
      .from('watchdog_subscription')
      .insert([payload])
      .select(
        'id,user_id,target_event_type,is_active,min_match_score,criteria_json,name,last_notified_at,created_at,updated_at',
      )
      .single();

    if (error) {
      console.error('Failed to create watchdog subscription:', error);
      return NextResponse.json({ error: 'Failed to create watchdog.' }, { status: 500 });
    }

    return NextResponse.json({ watchdog: data }, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    console.error('Unexpected error in POST /api/watchdogs:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
