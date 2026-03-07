'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { AnimalCard } from '@/components/animal-card';
import type { AnimalListItem } from '@/components/animal-card';
import { Button } from '@/components/ui/button';
import { AnimalFilters as AnimalFiltersComponent } from '@/components/animal-filters';
import { ActiveFilters } from '@/components/animal-filters/active-filters';
import { useAnimalLookups } from '@/components/animal-filters/use-lookups';
import { ListingAiSearch } from '@/components/listing-ai-search';
import { extractAnimalColorKeys } from '@/lib/animal-colors';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { buildPublicPath } from '@/lib/animal-routes';
import type { AnimalFilters } from '@/components/animal-filters/types';
import { buildFilteredQuery, mapAnimalCardRows } from '@/components/animal-filters/supabase-query';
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

export default function FoundPage() {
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
  const [watchdogSaveState, setWatchdogSaveState] = useState<'idle' | 'saving' | 'saved' | 'error' | 'auth'>('idle');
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

        let { data, error: queryError } = await buildFilteredQuery(supabase, 'found', currentFilters, currentSort);

        if (queryError && isMissingColorCodesColumnError(queryError)) {
          ({ data, error: queryError } = await buildFilteredQuery(supabase, 'found', currentFilters, currentSort, {
            includeColorCodes: false,
          }));
        }

        if (queryError) {
          throw queryError;
        }

        const animalsData = mapAnimalCardRows(data);
        setAnimals(animalsData);
        setLoadingState('success');
      } catch (caughtError) {
        console.error('Error loading animals:', caughtError);
        setError(t('pages.found.loadFailed'));
        setLoadingState('error');
      }
    },
    [t],
  );

  useEffect(() => {
    const hasQueryState = searchParams.toString().length > 0;

    if (!hasCheckedPersistedStateRef.current && !hasQueryState) {
      hasCheckedPersistedStateRef.current = true;
      const persistedState = loadPersistedListState(locale, 'found');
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
    persistListState(locale, 'found', parsedState);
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
    setWatchdogSaveState('idle');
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
    clearPersistedListState(locale, 'found');
    handleFiltersChange(EMPTY_FILTERS);
  };

  const handleSaveWatchdogFromFilters = async () => {
    if (watchdogSaveState === 'saving') {
      return;
    }

    setWatchdogSaveState('saving');

    const colorCodes = extractAnimalColorKeys(filters.color ?? '').slice(0, 5);

    const payload = {
      criteria: {
        animalType: filters.animalType ?? undefined,
        breedId: filters.breedId ?? undefined,
        colorCodes: colorCodes.length > 0 ? colorCodes : undefined,
        districtId: filters.districtId ?? undefined,
        gender: filters.gender ?? undefined,
        regionId: filters.regionId ?? undefined,
        size: filters.size ?? undefined,
      },
      isActive: true,
      minMatchScore: 75,
      name: t('filters.watchdogCta.defaultName'),
    };

    try {
      const response = await fetch('/api/watchdogs', {
        body: JSON.stringify(payload),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      });

      if (response.status === 401) {
        setWatchdogSaveState('auth');
        return;
      }

      if (!response.ok) {
        setWatchdogSaveState('error');
        return;
      }

      setWatchdogSaveState('saved');
    } catch (caughtError) {
      console.error('Failed to save watchdog from /found filters:', caughtError);
      setWatchdogSaveState('error');
    }
  };

  const activeFilterCount = getActiveFilterCount(filters);
  const showWatchdogCta = loadingState === 'success' && animals.length === 0 && activeFilterCount > 0;
  const nextAfterLogin = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t('pages.found.title')}</h1>

      <ListingAiSearch
        breeds={lookups.breeds}
        reportEventType="found"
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

              {showWatchdogCta ? (
                <div className="mx-auto mt-5 max-w-xl rounded-md border bg-background p-4 text-left">
                  <p className="text-sm font-medium">{t('filters.watchdogCta.title')}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{t('filters.watchdogCta.description')}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      onClick={() => void handleSaveWatchdogFromFilters()}
                      disabled={watchdogSaveState === 'saving' || watchdogSaveState === 'saved'}>
                      {watchdogSaveState === 'saving'
                        ? t('filters.watchdogCta.saving')
                        : watchdogSaveState === 'saved'
                          ? t('filters.watchdogCta.saved')
                          : t('filters.watchdogCta.action')}
                    </Button>
                    {watchdogSaveState === 'auth' ? (
                      <Button asChild variant="outline">
                        <Link href={`${buildPublicPath(locale, 'login')}?next=${encodeURIComponent(nextAfterLogin)}`}>
                          {t('filters.watchdogCta.signIn')}
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                  {watchdogSaveState === 'error' ? (
                    <p className="mt-2 text-xs text-rose-700">{t('filters.watchdogCta.error')}</p>
                  ) : null}
                  {watchdogSaveState === 'saved' ? (
                    <p className="mt-2 text-xs text-emerald-700">{t('filters.watchdogCta.success')}</p>
                  ) : null}
                </div>
              ) : null}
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
