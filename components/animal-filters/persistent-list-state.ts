import type { AnimalType } from '#shared/types';

import type { AnimalListState, AnimalSort } from './list-params';
import { DEFAULT_SORT, getActiveFilterCount } from './list-params';
import type { AnimalFilters } from './types';

export type AnimalListKind = 'lost' | 'found';

const STORAGE_PREFIX = 'haciko:animal-list-state:v1';
const KNOWN_SORTS = new Set<AnimalSort>(['created_desc', 'created_asc', 'last_seen_desc', 'last_seen_asc']);
const KNOWN_ANIMAL_TYPES = new Set(['dog', 'cat', 'bird', 'other']);
const KNOWN_GENDERS = new Set(['male', 'female', 'unknown']);
const KNOWN_SIZES = new Set(['tiny', 'small', 'medium', 'large']);
const KNOWN_REWARD_FILTERS = new Set(['with', 'without']);

interface PersistedPayloadV1 {
  version: 1;
  state: AnimalListState;
}

function canUseSessionStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

function storageKey(locale: string, listKind: AnimalListKind): string {
  return `${STORAGE_PREFIX}:${locale}:${listKind}`;
}

function isKnownSort(value: unknown): value is AnimalSort {
  return typeof value === 'string' && KNOWN_SORTS.has(value as AnimalSort);
}

function asAnimalType(value: unknown): AnimalType | undefined {
  return typeof value === 'string' && KNOWN_ANIMAL_TYPES.has(value) ? (value as AnimalType) : undefined;
}

function asGender(value: unknown): AnimalFilters['gender'] {
  return typeof value === 'string' && KNOWN_GENDERS.has(value) ? (value as AnimalFilters['gender']) : undefined;
}

function asSize(value: unknown): AnimalFilters['size'] {
  return typeof value === 'string' && KNOWN_SIZES.has(value) ? (value as AnimalFilters['size']) : undefined;
}

function asRewardFilter(value: unknown): AnimalFilters['reward'] {
  return typeof value === 'string' && KNOWN_REWARD_FILTERS.has(value) ? (value as AnimalFilters['reward']) : undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function asTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function sanitizeFilters(filters: unknown): AnimalFilters {
  if (!filters || typeof filters !== 'object') {
    return {};
  }

  const candidate = filters as Record<string, unknown>;
  return {
    animalType: asAnimalType(candidate.animalType),
    breedId: asNumber(candidate.breedId),
    gender: asGender(candidate.gender),
    size: asSize(candidate.size),
    reward: asRewardFilter(candidate.reward),
    color: asTrimmedString(candidate.color),
    regionId: asNumber(candidate.regionId),
    districtId: asNumber(candidate.districtId),
    city: asTrimmedString(candidate.city),
  };
}

function sanitizeState(rawState: unknown): AnimalListState | null {
  if (!rawState || typeof rawState !== 'object') {
    return null;
  }

  const candidate = rawState as Record<string, unknown>;
  const sort = isKnownSort(candidate.sort) ? candidate.sort : DEFAULT_SORT;
  const filters = sanitizeFilters(candidate.filters);

  return { filters, sort };
}

export function persistListState(locale: string, listKind: AnimalListKind, state: AnimalListState): void {
  if (!canUseSessionStorage()) {
    return;
  }

  const payload: PersistedPayloadV1 = {
    version: 1,
    state,
  };

  try {
    window.sessionStorage.setItem(storageKey(locale, listKind), JSON.stringify(payload));
  } catch {
    // Ignore write errors (quota, blocked storage, etc.).
  }
}

export function loadPersistedListState(locale: string, listKind: AnimalListKind): AnimalListState | null {
  if (!canUseSessionStorage()) {
    return null;
  }

  try {
    const raw = window.sessionStorage.getItem(storageKey(locale, listKind));
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    const payload = parsed as Partial<PersistedPayloadV1>;
    if (payload.version !== 1) {
      return null;
    }

    return sanitizeState(payload.state);
  } catch {
    return null;
  }
}

export function clearPersistedListState(locale: string, listKind: AnimalListKind): void {
  if (!canUseSessionStorage()) {
    return;
  }

  try {
    window.sessionStorage.removeItem(storageKey(locale, listKind));
  } catch {
    // Ignore remove errors.
  }
}

export function isDefaultListState(state: AnimalListState): boolean {
  return state.sort === DEFAULT_SORT && getActiveFilterCount(state.filters) === 0;
}
