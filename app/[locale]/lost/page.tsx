'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { AnimalCard } from '@/components/animal-card';
import type { AnimalListItem } from '@/components/animal-card';
import { AnimalFilters as AnimalFiltersComponent } from '@/components/animal-filters';
import { ActiveFilters } from '@/components/animal-filters/active-filters';
import { useAnimalLookups } from '@/components/animal-filters/use-lookups';
import { ListingAiSearch } from '@/components/listing-ai-search';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import type { AnimalFilters } from '@/components/animal-filters/types';
import { buildFilteredQuery } from '@/components/animal-filters/supabase-query';
import type { AnimalSort } from '@/components/animal-filters/list-params';
import {
  getActiveFilterCount,
  listStateToSearchParams,
  searchParamsToListState,
  DEFAULT_SORT,
} from '@/components/animal-filters/list-params';
import { EMPTY_FILTERS } from '@/components/animal-filters/types';
import {
  clearPersistedListState,
  isDefaultListState,
  loadPersistedListState,
  persistListState,
} from '@/components/animal-filters/persistent-list-state';

type LoadingState = 'idle' | 'loading' | 'success' | 'error';

function isMissingColorCodesColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  const message = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    message.includes("Could not find the 'color_codes' column") ||
    message.includes('column color_codes does not exist')
  );
}

export default function LostPage() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [filters, setFilters] = useState<AnimalFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<AnimalSort>(DEFAULT_SORT);
  const [animals, setAnimals] = useState<AnimalListItem[]>([]);
  const [loadingState, setLoadingState] = useState<LoadingState>('idle');
  const [error, setError] = useState<string | null>(null);
  const hasCheckedPersistedStateRef = useRef(false);
  const lookups = useAnimalLookups();

  const loadAnimals = useCallback(
    async (currentFilters: AnimalFilters, currentSort: AnimalSort) => {
      setLoadingState('loading');
      setError(null);

      try {
        const supabase = createSupabaseBrowserClient();
        if (!supabase) {
          throw new Error('Supabase not configured');
        }

        let { data, error: queryError } = await buildFilteredQuery(supabase, 'lost', currentFilters, currentSort);

        if (queryError && isMissingColorCodesColumnError(queryError)) {
          ({ data, error: queryError } = await buildFilteredQuery(supabase, 'lost', currentFilters, currentSort, {
            includeColorCodes: false,
          }));
        }

        if (queryError) {
          throw queryError;
        }

        const animalsData = (data ?? []) as unknown as AnimalListItem[];
        setAnimals(animalsData);
        setLoadingState('success');
      } catch (caughtError) {
        console.error('Error loading animals:', caughtError);
        setError(t('pages.lost.loadFailed'));
        setLoadingState('error');
      }
    },
    [t],
  );

  useEffect(() => {
    const hasQueryState = searchParams.toString().length > 0;

    if (!hasCheckedPersistedStateRef.current && !hasQueryState) {
      hasCheckedPersistedStateRef.current = true;
      const persistedState = loadPersistedListState(locale, 'lost');
      if (persistedState && !isDefaultListState(persistedState)) {
        const persistedParams = listStateToSearchParams(persistedState);
        const persistedQuery = persistedParams.toString();
        if (persistedQuery) {
          router.replace(`${pathname}?${persistedQuery}`, { scroll: false });
          return;
        }
      }
    }

    if (!hasCheckedPersistedStateRef.current) {
      hasCheckedPersistedStateRef.current = true;
    }

    const parsedState = searchParamsToListState(searchParams);
    persistListState(locale, 'lost', parsedState);
    setFilters(parsedState.filters);
    setSort(parsedState.sort);
    void loadAnimals(parsedState.filters, parsedState.sort);
  }, [loadAnimals, locale, pathname, router, searchParams]);

  const pushStateToUrl = (nextFilters: AnimalFilters, nextSort: AnimalSort) => {
    const params = listStateToSearchParams({ filters: nextFilters, sort: nextSort });
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const handleFiltersChange = (newFilters: AnimalFilters) => {
    setFilters(newFilters);
    pushStateToUrl(newFilters, sort);
  };

  const handleSortChange = (newSort: AnimalSort) => {
    setSort(newSort);
    pushStateToUrl(filters, newSort);
  };

  const handleClearFilter = (key: keyof AnimalFilters) => {
    const newFilters = { ...filters, [key]: undefined };
    if (key === 'animalType') {
      newFilters.breedId = undefined;
    }
    if (key === 'regionId') {
      newFilters.districtId = undefined;
    }
    handleFiltersChange(newFilters);
  };

  const handleClearAll = () => {
    clearPersistedListState(locale, 'lost');
    handleFiltersChange(EMPTY_FILTERS);
  };

  const activeFilterCount = getActiveFilterCount(filters);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t('pages.lost.title')}</h1>

      <ListingAiSearch
        breeds={lookups.breeds}
        reportEventType="lost"
        districtId={filters.districtId}
        regionId={filters.regionId}
      />

      <AnimalFiltersComponent
        filters={filters}
        sort={sort}
        onFiltersChange={handleFiltersChange}
        onSortChange={handleSortChange}
        activeFilterCount={activeFilterCount}
        lookups={lookups}
      />

      <ActiveFilters
        filters={filters}
        referenceData={{ breeds: lookups.breeds, districts: lookups.districts, regions: lookups.regions }}
        onClearFilter={handleClearFilter}
        onClearAll={handleClearAll}
      />

      {loadingState === 'loading' && (
        <div className="flex items-center justify-center py-12">
          <div className="text-sm text-muted-foreground">{t('common.loading')}</div>
        </div>
      )}

      {loadingState === 'error' && error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">{error}</div>
      )}

      {loadingState === 'success' && (
        <>
          <p className="text-sm text-muted-foreground">{t('filters.resultsCount', { count: animals.length })}</p>
          {animals.length === 0 ? (
            <div className="rounded-md border border-muted bg-muted/50 p-12 text-center">
              <p className="mb-2 text-sm font-medium">{t('filters.noResults')}</p>
              <p className="text-sm text-muted-foreground">{t('filters.tryDifferent')}</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {animals.map((animal) => (
                <AnimalCard key={animal.id} animal={animal} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
