import { NextResponse } from 'next/server';
import { z } from 'zod';

import { isReportAdminUser } from '@/lib/report-admin-access';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const requestSchema = z.object({
  animalId: z.number().int().positive(),
  note: z.string().trim().max(500).optional(),
  reason: z.enum(['false_positive', 'other']).default('false_positive'),
  source: z.enum(['admin_dashboard']).default('admin_dashboard'),
});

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

    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const input = parsed.data;

    const { error } = await supabase.from('report_match_feedback').insert([
      {
        animal_id: input.animalId,
        created_by_email: user.email ?? null,
        created_by_user_id: user.id,
        note: input.note ?? null,
        reason: input.reason,
        source: input.source,
      },
    ]);

    if (error) {
      throw error;
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error recording report match feedback:', error);
    return NextResponse.json({ error: 'Failed to record feedback.' }, { status: 500 });
  }
}
