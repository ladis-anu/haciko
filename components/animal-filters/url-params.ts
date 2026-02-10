import type { AnimalFilters } from './types';
import { EMPTY_FILTERS as EMPTY } from './types';
import { getActiveFilterCount as getCount, listStateToSearchParams, searchParamsToListState } from './list-params';

// Backwards-compatible wrappers. New code should use `components/animal-filters/list-params.ts`.
export const EMPTY_FILTERS: AnimalFilters = EMPTY;

export function filtersToSearchParams(filters: AnimalFilters): URLSearchParams {
  return listStateToSearchParams({ filters, sort: 'created_desc' });
}

export function searchParamsToFilters(searchParams: URLSearchParams): AnimalFilters {
  return searchParamsToListState(searchParams).filters;
}

export function getActiveFilterCount(filters: AnimalFilters): number {
  return getCount(filters);
}
