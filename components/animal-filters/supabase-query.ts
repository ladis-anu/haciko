import type { SupabaseClient } from '@supabase/supabase-js';

import type { AnimalFilters } from './types';
import type { AnimalSort } from './list-params';
import { buildAnimalColorSearchTerms, extractAnimalColorKeys } from '@/lib/animal-colors';

export interface AnimalListItem {
  id: number;
  name: string | null;
  animal_type: string;
  event_type: 'lost' | 'found';
  status: string | null;
  last_seen: string | null;
  photo_url: string | null;
  city: string | null;
  breed_id: number | null;
  gender: string | null;
  color: string | null;
  size: string | null;
  region_id: number | null;
  district_id: number | null;
  reward?: number | string | null;
}

export function buildFilteredQuery(
  supabase: SupabaseClient,
  eventType: 'lost' | 'found',
  filters: AnimalFilters,
  sort?: AnimalSort,
  options?: { includeColorCodes?: boolean },
) {
  const includeColorCodes = options?.includeColorCodes ?? true;
  let query = supabase
    .from('animal')
    .select(
      'id,name,animal_type,event_type,status,last_seen,photo_url,city,breed_id,gender,color,size,region_id,district_id,reward',
    )
    .eq('event_type', eventType);

  // Keep active listings first, regardless of the user-selected sort.
  query = query.order('status', { ascending: true, nullsFirst: true });

  if (filters.animalType) {
    query = query.eq('animal_type', filters.animalType);
  }
  if (filters.breedId) {
    query = query.eq('breed_id', filters.breedId);
  }
  if (filters.gender) {
    query = query.eq('gender', filters.gender);
  }
  if (filters.size) {
    query = query.eq('size', filters.size);
  }
  if (filters.reward === 'with') {
    query = query.gt('reward', 0);
  }
  if (filters.reward === 'without') {
    query = query.or('reward.is.null,reward.lte.0');
  }
  if (filters.color?.trim()) {
    const colorKeys = extractAnimalColorKeys(filters.color);
    const colorTerms = buildAnimalColorSearchTerms(filters.color);
    const orClauses: Array<string> = [];
    if (includeColorCodes && colorKeys.length > 0) {
      const arrayLiteral = `{${colorKeys.join(',')}}`;
      orClauses.push(`color_codes.ov.${arrayLiteral}`);
    }
    if (colorTerms.length > 0) {
      orClauses.push(...colorTerms.map((term) => `color.ilike.%${term}%`));
    }
    if (orClauses.length > 0) {
      const orFilter = orClauses.join(',');
      query = query.or(orFilter);
    } else {
      query = query.ilike('color', `%${filters.color.trim()}%`);
    }
  }
  if (filters.regionId) {
    query = query.eq('region_id', filters.regionId);
  }
  if (filters.districtId) {
    query = query.eq('district_id', filters.districtId);
  }
  if (filters.city?.trim()) {
    query = query.ilike('city', `%${filters.city.trim()}%`);
  }

  return applySort(query, sort);
}

interface OrderableQuery<Q> {
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => Q;
}

function applySort<Q extends OrderableQuery<Q>>(query: Q, sort: AnimalSort | undefined): Q {
  switch (sort) {
    case 'created_asc': {
      return query.order('created', { ascending: true });
    }
    case 'last_seen_desc': {
      return query.order('last_seen', { ascending: false, nullsFirst: false }).order('created', { ascending: false });
    }
    case 'last_seen_asc': {
      return query.order('last_seen', { ascending: true, nullsFirst: false }).order('created', { ascending: false });
    }
    case 'created_desc':
    default: {
      return query.order('created', { ascending: false });
    }
  }
}
