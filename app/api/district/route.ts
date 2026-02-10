import { NextResponse } from 'next/server';

import type { District } from '#shared/types';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const { data, error } = await supabase.from('district').select('*');
    if (error) {
      throw error;
    }

    const districts: District[] = (data ?? []).map((district) => ({
      id: district.id as number,
      name: district.name as string,
      region_id: district.region_id as number,
    }));

    return NextResponse.json(districts);
  } catch (error) {
    console.error('Error fetching districts:', error);
    return NextResponse.json({ error: 'Nepodarilo se nacist okresy.' }, { status: 500 });
  }
}
