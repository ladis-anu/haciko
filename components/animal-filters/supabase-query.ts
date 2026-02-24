import type { SupabaseClient } from '@supabase/supabase-js';

import type { AnimalListItem } from '@/components/animal-card';
import type { AnimalFilters } from './types';
import type { AnimalSort } from './list-params';
import { buildAnimalColorSearchTerms, extractAnimalColorKeys } from '@/lib/animal-colors';

export const ANIMAL_CARD_SELECT =
  'id,name,animal_type,event_type,status,last_seen,photo_url,city,gender,color,size,reward,breed:breed_id(name)';

export const ANIMAL_CARD_SELECT_WITH_LOCATION_IDS = `${ANIMAL_CARD_SELECT},breed_id,region_id,district_id`;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  return value as Record<string, unknown>;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readBreedName(breed: unknown): string | null {
  if (Array.isArray(breed)) {
    return readBreedName(breed[0]);
  }
  const record = asRecord(breed);
  if (!record) {
    return null;
  }
  const name = asNullableString(record.name);
  if (!name) {
    return null;
  }
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function mapAnimalCardRow(row: unknown): AnimalListItem | null {
  const record = asRecord(row);
  if (!record) {
    return null;
  }

  const idValue = record.id;
  const id = typeof idValue === 'number' ? idValue : Number(idValue);
  if (!Number.isFinite(id)) {
    return null;
  }

  return {
    animal_type: asNullableString(record.animal_type) ?? 'other',
    breed_id: asNullableNumber(record.breed_id),
    breed_name: readBreedName(record.breed),
    city: asNullableString(record.city),
    color: asNullableString(record.color),
    district_id: asNullableNumber(record.district_id),
    event_type: record.event_type === 'found' ? 'found' : 'lost',
    gender: asNullableString(record.gender),
    id,
    last_seen: asNullableString(record.last_seen),
    name: asNullableString(record.name),
    photo_url: asNullableString(record.photo_url),
    region_id: asNullableNumber(record.region_id),
    reward: typeof record.reward === 'number' || typeof record.reward === 'string' ? record.reward : null,
    size: asNullableString(record.size),
    status: asNullableString(record.status),
  };
}

export function mapAnimalCardRows(rows: unknown): AnimalListItem[] {
  if (!Array.isArray(rows)) {
    return [];
  }
  return rows.map((row) => mapAnimalCardRow(row)).filter((item): item is AnimalListItem => item !== null);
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

export function buildFilteredQuery(
  supabase: SupabaseClient,
  eventType: 'lost' | 'found',
  filters: AnimalFilters,
  sort?: AnimalSort,
  options?: { includeColorCodes?: boolean },
) {
  const includeColorCodes = options?.includeColorCodes ?? true;
  let query = supabase.from('animal').select(ANIMAL_CARD_SELECT).eq('event_type', eventType);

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
    query = query.gte('reward', 0);
  }
  if (filters.reward === 'without') {
    query = query.is('reward', null);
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
