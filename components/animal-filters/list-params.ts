import type { ReadonlyURLSearchParams } from 'next/navigation';

import type { AnimalFilters } from './types';

export type AnimalSort = 'created_desc' | 'created_asc' | 'last_seen_desc' | 'last_seen_asc';

export interface AnimalListState {
  filters: AnimalFilters;
  sort: AnimalSort;
}

export const DEFAULT_SORT: AnimalSort = 'created_desc';

export function listStateToSearchParams(state: AnimalListState): URLSearchParams {
  const params = new URLSearchParams();
  const { filters, sort } = state;

  if (filters.animalType) {
    params.set('type', filters.animalType);
  }
  if (filters.breedId) {
    params.set('breed', filters.breedId.toString());
  }
  if (filters.gender) {
    params.set('gender', filters.gender);
  }
  if (filters.size) {
    params.set('size', filters.size);
  }
  if (filters.reward) {
    params.set('reward', filters.reward);
  }
  if (filters.color?.trim()) {
    params.set('color', filters.color.trim());
  }
  if (filters.regionId) {
    params.set('region', filters.regionId.toString());
  }
  if (filters.districtId) {
    params.set('district', filters.districtId.toString());
  }
  if (filters.city?.trim()) {
    params.set('city', filters.city.trim());
  }

  if (sort !== DEFAULT_SORT) {
    params.set('sort', sort);
  }

  return params;
}

export function searchParamsToListState(searchParams: URLSearchParams | ReadonlyURLSearchParams): AnimalListState {
  const sortParam = searchParams.get('sort');
  const sort = isAnimalSort(sortParam) ? sortParam : DEFAULT_SORT;

  return {
    filters: {
      animalType: (searchParams.get('type') as AnimalFilters['animalType']) || undefined,
      breedId: searchParams.get('breed') ? Number(searchParams.get('breed')) : undefined,
      gender: (searchParams.get('gender') as AnimalFilters['gender']) || undefined,
      size: (searchParams.get('size') as AnimalFilters['size']) || undefined,
      reward: (searchParams.get('reward') as AnimalFilters['reward']) || undefined,
      color: searchParams.get('color') || undefined,
      regionId: searchParams.get('region') ? Number(searchParams.get('region')) : undefined,
      districtId: searchParams.get('district') ? Number(searchParams.get('district')) : undefined,
      city: searchParams.get('city') || undefined,
    },
    sort,
  };
}

export function getActiveFilterCount(filters: AnimalFilters): number {
  let count = 0;
  if (filters.animalType) {
    count++;
  }
  if (filters.breedId) {
    count++;
  }
  if (filters.gender) {
    count++;
  }
  if (filters.size) {
    count++;
  }
  if (filters.reward) {
    count++;
  }
  if (filters.color?.trim()) {
    count++;
  }
  if (filters.regionId) {
    count++;
  }
  if (filters.districtId) {
    count++;
  }
  if (filters.city?.trim()) {
    count++;
  }
  return count;
}

function isAnimalSort(value: string | null): value is AnimalSort {
  return value === 'created_desc' || value === 'created_asc' || value === 'last_seen_desc' || value === 'last_seen_asc';
}
