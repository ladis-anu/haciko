'use client';

import { Filter } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import type { AnimalBreed, AnimalType, District, Region } from '#shared/types';

import type { AnimalFilters as AnimalFiltersState } from './animal-filters/types';
import { EMPTY_FILTERS } from './animal-filters/types';
import type { AnimalSort } from './animal-filters/list-params';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { getAnimalColorSuggestions } from '@/lib/animal-colors';
import { cn } from '@/lib/utils';

type Gender = 'male' | 'female' | 'unknown';
type Size = 'tiny' | 'small' | 'medium' | 'large';
type Reward = 'with' | 'without';

const ANIMAL_TYPES: { value: AnimalType; labelKey: string }[] = [
  { labelKey: 'animal.types.dog', value: 'dog' },
  { labelKey: 'animal.types.cat', value: 'cat' },
  { labelKey: 'animal.types.bird', value: 'bird' },
  { labelKey: 'animal.types.other', value: 'other' },
];

const GENDERS: { value: Gender; labelKey: string }[] = [
  { labelKey: 'animal.genders.male', value: 'male' },
  { labelKey: 'animal.genders.female', value: 'female' },
  { labelKey: 'animal.genders.unknown', value: 'unknown' },
];

const SIZES: { value: Size; labelKey: string }[] = [
  { labelKey: 'animal.sizes.tiny', value: 'tiny' },
  { labelKey: 'animal.sizes.small', value: 'small' },
  { labelKey: 'animal.sizes.medium', value: 'medium' },
  { labelKey: 'animal.sizes.large', value: 'large' },
];

const REWARD_OPTIONS: { value: Reward; labelKey: string }[] = [
  { labelKey: 'filters.reward.with', value: 'with' },
  { labelKey: 'filters.reward.without', value: 'without' },
];
const ALL_VALUE = '__all__';
const FILTER_COLOR_DATALIST_ID = 'animal-filters-color-suggestions';

const SORT_OPTIONS: { value: AnimalSort; labelKey: string }[] = [
  { labelKey: 'filters.sort.created_desc', value: 'created_desc' },
  { labelKey: 'filters.sort.created_asc', value: 'created_asc' },
  { labelKey: 'filters.sort.last_seen_desc', value: 'last_seen_desc' },
  { labelKey: 'filters.sort.last_seen_asc', value: 'last_seen_asc' },
];

export interface AnimalFiltersProps {
  filters: AnimalFiltersState;
  sort: AnimalSort;
  onFiltersChange: (filters: AnimalFiltersState) => void;
  onSortChange: (sort: AnimalSort) => void;
  activeFilterCount: number;
  lookups: {
    regions: Region[];
    districts: District[];
    breeds: AnimalBreed[];
    isLoading: boolean;
    error: string | null;
  };
}

export function AnimalFilters({
  filters,
  sort,
  onFiltersChange,
  onSortChange,
  activeFilterCount,
  lookups,
}: AnimalFiltersProps) {
  const t = useTranslations();
  const activeBorderClassName = 'border-foreground/50';

  const visibleDistricts = useMemo(() => {
    if (!filters.regionId) {
      return [];
    }
    return lookups.districts.filter((d) => d.region_id === filters.regionId);
  }, [lookups.districts, filters.regionId]);

  const visibleBreeds = useMemo(() => {
    if (!filters.animalType) {
      return [];
    }
    return lookups.breeds.filter((b) => b.animal_type === filters.animalType);
  }, [lookups.breeds, filters.animalType]);

  const lookupsDisabled = lookups.isLoading || !!lookups.error;
  const colorSuggestions = useMemo(() => getAnimalColorSuggestions((key) => t(key as never)), [t]);

  const sortSelect = (
    <Select value={sort} onValueChange={(value) => onSortChange(value as AnimalSort)}>
      <SelectTrigger className="h-12 w-full rounded-xl" aria-label={t('filters.sort.placeholder')}>
        <SelectValue placeholder={t('filters.sort.placeholder')} />
      </SelectTrigger>
      <SelectContent>
        {SORT_OPTIONS.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {t(opt.labelKey)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const animalTypeSelect = (
    <Select
      value={filters.animalType ?? ''}
      onValueChange={(value) =>
        onFiltersChange({
          ...filters,
          animalType: value === ALL_VALUE || !value ? undefined : (value as AnimalType),
          breedId: undefined,
        })
      }>
      <SelectTrigger
        className={cn('h-12 w-full rounded-xl', filters.animalType && activeBorderClassName)}
        aria-label={t('form.report.animalType')}>
        <SelectValue placeholder={t('form.report.animalType')} />
      </SelectTrigger>
      <SelectContent>
        {filters.animalType && <SelectItem value={ALL_VALUE}>{t('filters.all')}</SelectItem>}
        {ANIMAL_TYPES.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {t(opt.labelKey)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const breedSelect = (
    <SearchableSelect
      aria-label={t('form.report.breed')}
      disabled={lookupsDisabled || !filters.animalType}
      items={visibleBreeds.map((b) => ({ label: b.name, value: b.id.toString() }))}
      value={filters.breedId ? filters.breedId.toString() : undefined}
      placeholder={t('form.report.breed')}
      searchPlaceholder={t('filters.searchPlaceholder')}
      emptyText={t('filters.emptyOptions')}
      allOptionLabel={filters.breedId ? t('filters.all') : undefined}
      onChange={(v) => onFiltersChange({ ...filters, breedId: v ? Number(v) : undefined })}
      triggerClassName={cn(filters.breedId && activeBorderClassName)}
    />
  );

  const genderSelect = (
    <Select
      value={filters.gender ?? ''}
      onValueChange={(value) =>
        onFiltersChange({ ...filters, gender: value === ALL_VALUE || !value ? undefined : (value as Gender) })
      }>
      <SelectTrigger
        className={cn('h-12 w-full rounded-xl', filters.gender && activeBorderClassName)}
        aria-label={t('form.report.gender')}>
        <SelectValue placeholder={t('form.report.gender')} />
      </SelectTrigger>
      <SelectContent>
        {filters.gender && <SelectItem value={ALL_VALUE}>{t('filters.all')}</SelectItem>}
        {GENDERS.map((g) => (
          <SelectItem key={g.value} value={g.value}>
            {t(g.labelKey)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const sizeSelect = (
    <Select
      value={filters.size ?? ''}
      onValueChange={(value) =>
        onFiltersChange({ ...filters, size: value === ALL_VALUE || !value ? undefined : (value as Size) })
      }>
      <SelectTrigger
        className={cn('h-12 w-full rounded-xl', filters.size && activeBorderClassName)}
        aria-label={t('form.report.size')}>
        <SelectValue placeholder={t('form.report.size')} />
      </SelectTrigger>
      <SelectContent>
        {filters.size && <SelectItem value={ALL_VALUE}>{t('filters.all')}</SelectItem>}
        {SIZES.map((s) => (
          <SelectItem key={s.value} value={s.value}>
            {t(s.labelKey)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const rewardSelect = (
    <Select
      value={filters.reward ?? ''}
      onValueChange={(value) =>
        onFiltersChange({ ...filters, reward: value === ALL_VALUE || !value ? undefined : (value as Reward) })
      }>
      <SelectTrigger
        className={cn('h-12 w-full rounded-xl', filters.reward && activeBorderClassName)}
        aria-label={t('form.report.rewardOffered')}>
        <SelectValue placeholder={t('form.report.rewardOffered')} />
      </SelectTrigger>
      <SelectContent>
        {filters.reward && <SelectItem value={ALL_VALUE}>{t('filters.all')}</SelectItem>}
        {REWARD_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {t(option.labelKey)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const regionSelect = (
    <Select
      value={filters.regionId ? filters.regionId.toString() : ''}
      onValueChange={(value) =>
        onFiltersChange({
          ...filters,
          districtId: undefined,
          regionId: value === ALL_VALUE || !value ? undefined : Number(value),
        })
      }
      disabled={lookupsDisabled}>
      <SelectTrigger
        className={cn('h-12 w-full rounded-xl', filters.regionId && activeBorderClassName)}
        aria-label={t('form.report.region')}>
        <SelectValue placeholder={t('form.report.region')} />
      </SelectTrigger>
      <SelectContent>
        {filters.regionId && <SelectItem value={ALL_VALUE}>{t('filters.all')}</SelectItem>}
        {lookups.regions.map((r) => (
          <SelectItem key={r.id} value={r.id.toString()}>
            {r.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const districtSelect = (
    <SearchableSelect
      aria-label={t('form.report.district')}
      disabled={lookupsDisabled || !filters.regionId}
      items={visibleDistricts.map((d) => ({ label: d.name, value: d.id.toString() }))}
      value={filters.districtId ? filters.districtId.toString() : undefined}
      placeholder={t('form.report.district')}
      searchPlaceholder={t('filters.searchPlaceholder')}
      emptyText={t('filters.emptyOptions')}
      allOptionLabel={filters.districtId ? t('filters.all') : undefined}
      onChange={(v) => onFiltersChange({ ...filters, districtId: v ? Number(v) : undefined })}
      triggerClassName={cn(filters.districtId && activeBorderClassName)}
    />
  );

  const allFiltersButtonClassName = cn(
    'flex h-12 min-w-[11rem] items-center justify-between rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 pb-1">
        <div className="hidden sm:block w-[11rem]">{sortSelect}</div>
        <div className="hidden sm:block w-[11rem]">{animalTypeSelect}</div>
        <div className="hidden lg:block w-[11rem]">{breedSelect}</div>
        <div className="hidden lg:block w-[11rem]">{genderSelect}</div>
        <div className="hidden sm:block w-[11rem]">{regionSelect}</div>
        <div className="hidden lg:block w-[11rem]">{districtSelect}</div>
        <div className="hidden lg:block w-[11rem]">{sizeSelect}</div>
        <div className="hidden lg:block w-[11rem]">{rewardSelect}</div>

        <Sheet>
          <SheetTrigger asChild>
            <button type="button" className={allFiltersButtonClassName} aria-label={t('filters.allFilters')}>
              <span className="flex items-center gap-2">
                <Filter className="h-4 w-4 opacity-70" />
                <span className="font-medium">
                  <span className="sm:hidden">{t('filters.allFilters')}</span>
                  <span className="hidden sm:inline lg:hidden">{t('filters.moreFilters')}</span>
                  <span className="hidden lg:inline">{t('filters.allFilters')}</span>
                </span>
              </span>
              {activeFilterCount > 0 ? (
                <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-foreground px-2 text-xs text-background">
                  {activeFilterCount}
                </span>
              ) : (
                <span className="text-muted-foreground">{t('filters.all')}</span>
              )}
            </button>
          </SheetTrigger>

          <SheetContent side="right" className="gap-6">
            <SheetHeader>
              <SheetTitle>{t('filters.allFilters')}</SheetTitle>
            </SheetHeader>

            <div className="grid gap-3">
              {sortSelect}
              {animalTypeSelect}
              {breedSelect}
              {genderSelect}
              {sizeSelect}
              {rewardSelect}
              {regionSelect}
              {districtSelect}

              <Input
                aria-label={t('form.report.city')}
                value={filters.city ?? ''}
                onChange={(e) => onFiltersChange({ ...filters, city: e.target.value })}
                placeholder={t('form.report.city')}
                className="h-12 rounded-xl"
              />
              <Input
                aria-label={t('form.report.color')}
                list={FILTER_COLOR_DATALIST_ID}
                value={filters.color ?? ''}
                onChange={(e) => onFiltersChange({ ...filters, color: e.target.value })}
                placeholder={t('form.report.color')}
                className="h-12 rounded-xl"
              />
              <datalist id={FILTER_COLOR_DATALIST_ID}>
                {colorSuggestions.map((suggestion) => (
                  <option key={suggestion} value={suggestion} />
                ))}
              </datalist>

              <div className="flex items-center justify-between gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => onFiltersChange(EMPTY_FILTERS)}>
                  {t('filters.clearAll')}
                </Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {!!lookups.error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
          {t('system.supabaseEnvInstructions')}
        </div>
      )}
    </div>
  );
}
