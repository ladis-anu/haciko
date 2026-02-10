import { NextResponse } from 'next/server';

import type { Region } from '#shared/types';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const { data, error } = await supabase.from('region').select('*');
    if (error) {
      throw error;
    }

    const regions: Region[] = (data ?? []).map((region) => ({
      id: region.id as number,
      name: region.name as string,
    }));

    return NextResponse.json(regions);
  } catch (error) {
    console.error('Error fetching regions:', error);
    return NextResponse.json({ error: 'Nepodarilo se nacist kraje.' }, { status: 500 });
  }
}
