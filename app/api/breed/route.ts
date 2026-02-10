import { NextResponse } from 'next/server';

import type { AnimalBreed, AnimalType } from '#shared/types';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const { data, error } = await supabase.from('breed').select('id, name, animal_type');
    if (error) {
      throw error;
    }

    const breeds: AnimalBreed[] = (data ?? []).map((breed) => ({
      animal_type: breed.animal_type as AnimalType,
      id: breed.id as number,
      name: breed.name as string,
    }));

    return NextResponse.json(breeds);
  } catch (error) {
    console.error('Error fetching breeds:', error);
    return NextResponse.json({ error: 'Nepodarilo se nacist plemena.' }, { status: 500 });
  }
}
