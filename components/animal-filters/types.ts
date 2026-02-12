import type { AnimalType } from '#shared/types';

export interface AnimalFilters {
  animalType?: AnimalType;
  breedId?: number | null;
  gender?: 'male' | 'female' | 'unknown';
  size?: 'tiny' | 'small' | 'medium' | 'large';
  reward?: 'with' | 'without';
  color?: string;
  regionId?: number | null;
  districtId?: number | null;
  city?: string;
}

export type FilterKey = keyof AnimalFilters;

export const EMPTY_FILTERS: AnimalFilters = {
  // Intentionally empty.
};
